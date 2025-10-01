import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransactionResponse,
} from '@solana/web3.js';

import { RawBet } from '@/types';

const FETCHER_CONFIG = {
  maxRetries: 3,
  baseDelay: 100,
  maxDelay: 1000,
  backoffMultiplier: 2,
  batchSize: 15,
  batchDelay: 50,
};

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function isRetryableError(error: any): boolean {
  const errorMsg = (error as any)?.message || String(error);

  // Rate limiting errors
  if (
    errorMsg.includes('429') ||
    errorMsg.includes('Too Many Requests') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('Rate limit')
  ) {
    return true;
  }

  // Network/connection errors
  if (
    errorMsg.includes('ECONNRESET') ||
    errorMsg.includes('ENOTFOUND') ||
    errorMsg.includes('ETIMEDOUT') ||
    errorMsg.includes('ECONNREFUSED') ||
    errorMsg.includes('network') ||
    errorMsg.includes('timeout') ||
    errorMsg.includes('connection')
  ) {
    return true;
  }

  // Solana RPC errors
  if (
    errorMsg.includes('RPC') ||
    errorMsg.includes('Internal error') ||
    errorMsg.includes('Service unavailable') ||
    errorMsg.includes('Bad Gateway') ||
    errorMsg.includes('Gateway Timeout') ||
    errorMsg.includes('502') ||
    errorMsg.includes('503') ||
    errorMsg.includes('504')
  ) {
    return true;
  }

  // Transaction not found (might be temporary)
  if (
    errorMsg.includes('not found') ||
    errorMsg.includes('Transaction not found')
  ) {
    return true;
  }

  // JSON parsing errors (might be corrupted response)
  if (
    errorMsg.includes('JSON') ||
    errorMsg.includes('parse') ||
    errorMsg.includes('Unexpected token')
  ) {
    return true;
  }

  return false;
}

async function withFetcherRetry<T>(
  fn: () => Promise<T>,
  retries = FETCHER_CONFIG.maxRetries,
): Promise<T> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const errorMsg = (e as any)?.message || String(e);

      // If it's the last attempt or not a retryable error, throw
      if (attempt === retries - 1 || !isRetryableError(e)) {
        throw e;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        FETCHER_CONFIG.baseDelay *
          Math.pow(FETCHER_CONFIG.backoffMultiplier, attempt),
        FETCHER_CONFIG.maxDelay,
      );

      console.log(
        `⚠️  [FETCHER] Retryable error (attempt ${attempt + 1}/${retries}): ${errorMsg.slice(0, 100)}...`,
      );
      console.log(`⏳ [FETCHER] Waiting ${delay}ms before retry...`);

      await sleep(delay);
    }
  }

  throw new Error(`Operation failed after ${retries} retries`);
}

async function batchProcessTransactions(
  connection: Connection,
  signatures: { signature: string; slot: number }[],
): Promise<(VersionedTransactionResponse | null)[]> {
  const results: (VersionedTransactionResponse | null)[] = [];
  const batchSize = FETCHER_CONFIG.batchSize;

  for (let i = 0; i < signatures.length; i += batchSize) {
    const batch = signatures.slice(i, i + batchSize);

    try {
      const batchResults = await Promise.allSettled(
        batch.map(async (sig) => {
          return await withFetcherRetry(async () => {
            return await connection.getTransaction(sig.signature, {
              maxSupportedTransactionVersion: 0,
            });
          });
        }),
      );

      const processedResults = batchResults.map((result, index) => {
        if (result.status === 'fulfilled') {
          return result.value;
        } else {
          const error = result.reason;
          console.error(
            `❌ [FETCHER] Transaction failed: ${(error as any)?.message || String(error)}`,
          );
          return null;
        }
      });

      results.push(...processedResults);

      if (i + batchSize < signatures.length) {
        const adaptiveDelay = Math.min(
          FETCHER_CONFIG.batchDelay,
          batch.length * 5,
        );
        await sleep(adaptiveDelay);
      }
    } catch (error) {
      console.error(
        `❌ [FETCHER] Batch processing failed: ${(error as any)?.message || String(error)}`,
      );
      // Add nulls for the failed batch
      results.push(...new Array(batch.length).fill(null));
    }
  }

  return results;
}

export async function fetchTransactionsWithinBlocks(
  connection: Connection,
  oracleKeypair: Keypair,
  startSlot: number,
  endSlot: number,
  depositGateProgramId: PublicKey,
): Promise<RawBet[]> {
  const oracleWallet = oracleKeypair.publicKey;
  let signatures: { signature: string; slot: number }[] = [];
  let before: string | undefined = undefined;
  const limit = 50;

  let batchCount = 0;
  const maxBatches = 10;

  while (batchCount < maxBatches) {
    batchCount++;

    try {
      const fetched = await withFetcherRetry(async () => {
        return await connection.getSignaturesForAddress(oracleWallet, {
          before,
          limit,
        });
      });

      if (fetched.length === 0) {
        break;
      }

      signatures = signatures.concat(
        fetched.map((s) => ({ signature: s.signature, slot: s.slot })),
      );

      before = fetched[fetched.length - 1].signature;

      // ✅ Add buffer to ensure we don't miss boundary signatures
      if (fetched[fetched.length - 1].slot < startSlot - 5) {
        break;
      }

      await sleep(50);
    } catch (error) {
      console.error(
        `❌ [FETCHER] Failed to fetch signatures batch ${batchCount}: ${(error as any)?.message || String(error)}`,
      );
      // Continue with what we have so far
      break;
    }
  }

  const relevantSignatures = signatures.filter(
    (s) => s.slot >= startSlot && s.slot <= endSlot,
  );

  if (relevantSignatures.length === 0) {
    return [];
  }

  const txs = await batchProcessTransactions(connection, relevantSignatures);

  const filtered = txs
    .filter((tx): tx is VersionedTransactionResponse => Boolean(tx))
    .filter((tx) => tx.transaction && tx.meta);

  const bets: RawBet[] = [];

  for (const tx of filtered) {
    try {
      const message = tx.transaction.message;
      const accountKeys =
        'getAccountKeys' in message
          ? message.getAccountKeys().staticAccountKeys
          : [];
      const meta = tx.meta!;

      const hasDepositGateCall = meta.logMessages?.some((log: string) =>
        log.includes(`Program ${depositGateProgramId.toBase58()} invoke`),
      );
      if (!hasDepositGateCall) continue;

      const hasCheckGate = meta.logMessages?.some((log: string) =>
        log.includes('Instruction: CheckGate'),
      );
      if (!hasCheckGate) continue;

      const oracleIndex = accountKeys.findIndex((k: PublicKey) =>
        k.equals(oracleWallet),
      );
      if (oracleIndex === -1) continue;

      const balanceIncreased =
        meta.postBalances![oracleIndex] > meta.preBalances![oracleIndex];
      if (!balanceIncreased) continue;

      const memoLog = meta.logMessages?.find((l: string) =>
        l.includes('Memo (len'),
      );

      if (!memoLog) continue;

      const memoMatch = memoLog.match(/Memo \(len \d+\): "(.*)"/);
      if (!memoMatch || !memoMatch[1]) continue;

      let memoData: any = null;
      try {
        const unescaped = memoMatch[1].replace(/\\"/g, '"');
        memoData = JSON.parse(unescaped);
      } catch {
        continue;
      }

      if (!memoData?.color || !memoData?.b_id) continue;

      bets.push({
        bet_id: memoData.b_id,
        user_address: accountKeys[0].toBase58(),
        initial_amount_bet:
          (meta.postBalances![oracleIndex] - meta.preBalances![oracleIndex]) /
          1e9,
        team: memoData.color,
        referrer_address: memoData.referrerWallet ?? null,
      });
    } catch (error) {
      console.error(
        `❌ [FETCHER] Error processing transaction: ${(error as any)?.message || String(error)}`,
      );
      continue;
    }
  }

  return bets;
}
