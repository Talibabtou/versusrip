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

async function withFetcherRetry<T>(
  fn: () => Promise<T>,
  retries = FETCHER_CONFIG.maxRetries,
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (retries > 0 && (e as any)?.message?.includes('429')) {
      const delay = Math.min(
        FETCHER_CONFIG.baseDelay *
          Math.pow(
            FETCHER_CONFIG.backoffMultiplier,
            FETCHER_CONFIG.maxRetries - retries,
          ),
        FETCHER_CONFIG.maxDelay,
      );

      await sleep(delay);
      return withFetcherRetry(fn, retries - 1);
    }
    throw e;
  }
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
    } catch (error) {}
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

    if (fetched[fetched.length - 1].slot < startSlot) {
      break;
    }

    await sleep(50);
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
      continue;
    }
  }

  return bets;
}
