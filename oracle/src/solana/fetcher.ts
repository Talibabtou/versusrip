import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransactionResponse,
} from '@solana/web3.js';

import { RawBet } from '@/types';

const FETCHER_CONFIG = {
  maxConcurrentBatches: 5,
  batchSize: 25,
  batchDelay: 50,
  signatureLimit: 100,
  maxRetries: 3,
  baseDelay: 200,
};

class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(
    private capacity: number,
    private refillRate: number,
  ) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  async take(count: number = 1): Promise<void> {
    while (true) {
      this.refill();

      if (this.tokens >= count) {
        this.tokens -= count;
        return;
      }

      // Wait for tokens to refill
      const tokensNeeded = count - this.tokens;
      const waitTime = (tokensNeeded / this.refillRate) * 1000;
      await sleep(Math.min(waitTime, 100));
    }
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    const tokensToAdd = elapsed * this.refillRate;

    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }

  backoff(factor: number = 2): void {
    this.tokens = Math.max(0, this.tokens - this.capacity / factor);
  }
}

class PerformanceTracker {
  private responseTimes: number[] = [];
  private errorCount = 0;
  private successCount = 0;
  private last429Time: number | null = null;

  recordSuccess(responseTime: number): void {
    this.responseTimes.push(responseTime);
    this.successCount++;

    if (this.responseTimes.length > 50) {
      this.responseTimes.shift();
    }
  }

  recordError(is429: boolean = false): void {
    this.errorCount++;
    if (is429) {
      this.last429Time = Date.now();
    }
  }

  shouldBackoff(): boolean {
    if (this.last429Time && Date.now() - this.last429Time < 5000) {
      return true;
    }

    // Back off if error rate > 20%
    const total = this.errorCount + this.successCount;
    if (total > 10 && this.errorCount / total > 0.2) {
      return true;
    }

    return false;
  }

  getRecommendedBatchSize(): number {
    const avgResponseTime = this.getAverageResponseTime();
    const baseBatchSize = FETCHER_CONFIG.batchSize;

    if (avgResponseTime < 50) {
      return Math.min(baseBatchSize * 2, 50);
    } else if (avgResponseTime > 200) {
      return Math.max(Math.floor(baseBatchSize / 2), 10);
    }

    return baseBatchSize;
  }

  private getAverageResponseTime(): number {
    if (this.responseTimes.length === 0) return 100;
    return (
      this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length
    );
  }

  reset(): void {
    this.errorCount = 0;
    this.successCount = 0;
  }
}

const rateLimiter = new TokenBucket(
  FETCHER_CONFIG.maxConcurrentBatches * 2,
  FETCHER_CONFIG.maxConcurrentBatches,
);
const performanceTracker = new PerformanceTracker();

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

  // Transaction not found
  if (
    errorMsg.includes('not found') ||
    errorMsg.includes('Transaction not found')
  ) {
    return true;
  }

  // JSON parsing errors
  if (
    errorMsg.includes('JSON') ||
    errorMsg.includes('parse') ||
    errorMsg.includes('Unexpected token')
  ) {
    return true;
  }

  return false;
}

function is429Error(error: any): boolean {
  const errorMsg = (error as any)?.message || String(error);
  return (
    errorMsg.includes('429') ||
    errorMsg.includes('Too Many Requests') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('Rate limit')
  );
}

async function withFetcherRetry<T>(
  fn: () => Promise<T>,
  retries = FETCHER_CONFIG.maxRetries,
): Promise<T> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const startTime = Date.now();
      const result = await fn();
      performanceTracker.recordSuccess(Date.now() - startTime);
      return result;
    } catch (e) {
      const errorMsg = (e as any)?.message || String(e);
      const is429 = is429Error(e);

      performanceTracker.recordError(is429);

      if (is429) {
        console.warn(`🚨 [FETCHER] Rate limit hit! Backing off...`);
        rateLimiter.backoff(3);
      }

      // If it's the last attempt or not a retryable error, throw
      if (attempt === retries - 1 || !isRetryableError(e)) {
        throw e;
      }

      // Calculate delay with exponential backoff
      const baseDelay = is429
        ? FETCHER_CONFIG.baseDelay * 3
        : FETCHER_CONFIG.baseDelay;
      const delay = Math.min(
        baseDelay * Math.pow(2, attempt),
        is429 ? 5000 : 2000,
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

async function batchProcessTransactionsParallel(
  connection: Connection,
  signatures: { signature: string; slot: number }[],
): Promise<(VersionedTransactionResponse | null)[]> {
  const results: (VersionedTransactionResponse | null)[] = new Array(
    signatures.length,
  );
  const batchSize = performanceTracker.getRecommendedBatchSize();

  console.log(
    `📦 [FETCHER] Processing ${signatures.length} transactions in batches of ${batchSize}`,
  );

  // Create batches
  const batches: Array<{ signature: string; slot: number; index: number }[]> =
    [];
  for (let i = 0; i < signatures.length; i += batchSize) {
    const batch = signatures.slice(i, i + batchSize).map((sig, idx) => ({
      ...sig,
      index: i + idx,
    }));
    batches.push(batch);
  }

  // Process batches with controlled concurrency
  const concurrency = performanceTracker.shouldBackoff()
    ? Math.max(1, Math.floor(FETCHER_CONFIG.maxConcurrentBatches / 2))
    : FETCHER_CONFIG.maxConcurrentBatches;

  console.log(`🔄 [FETCHER] Using concurrency: ${concurrency}`);

  for (let i = 0; i < batches.length; i += concurrency) {
    const batchGroup = batches.slice(i, i + concurrency);

    // Wait for rate limiter tokens
    await rateLimiter.take(batchGroup.length);

    // Process batches in parallel
    const batchPromises = batchGroup.map(async (batch) => {
      try {
        const batchResults = await Promise.allSettled(
          batch.map(async (sig) => {
            return await withFetcherRetry(async () => {
              return await connection.getTransaction(sig.signature, {
                maxSupportedTransactionVersion: 0,
                commitment: 'confirmed',
              });
            });
          }),
        );

        // Assign results to correct indices
        batchResults.forEach((result, idx) => {
          if (result.status === 'fulfilled') {
            results[batch[idx].index] = result.value;
          } else {
            results[batch[idx].index] = null;
            const error = result.reason;
            console.error(
              `❌ [FETCHER] Transaction failed: ${(error as any)?.message || String(error)}`,
            );
          }
        });
      } catch (error) {
        console.error(
          `❌ [FETCHER] Batch processing failed: ${(error as any)?.message || String(error)}`,
        );
        // Fill with nulls for failed batch
        batch.forEach((sig) => {
          results[sig.index] = null;
        });
      }
    });

    await Promise.allSettled(batchPromises);

    // Adaptive delay between batch groups
    if (i + concurrency < batches.length) {
      const delay = performanceTracker.shouldBackoff()
        ? FETCHER_CONFIG.batchDelay * 3
        : FETCHER_CONFIG.batchDelay;
      await sleep(delay);
    }
  }

  const successCount = results.filter((r) => r !== null).length;
  console.log(
    `✅ [FETCHER] Retrieved ${successCount}/${signatures.length} transactions`,
  );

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
  const limit = FETCHER_CONFIG.signatureLimit;

  let batchCount = 0;
  const maxBatches = 20;

  console.log(
    `🔍 [FETCHER] Fetching signatures from slot ${startSlot} to ${endSlot}`,
  );

  while (batchCount < maxBatches) {
    batchCount++;

    try {
      // Rate limit signature fetching
      await rateLimiter.take(1);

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
      if (fetched[fetched.length - 1].slot < startSlot - 10) {
        break;
      }

      // Adaptive delay based on performance
      const delay = performanceTracker.shouldBackoff() ? 150 : 25;
      await sleep(delay);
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

  console.log(
    `📝 [FETCHER] Found ${relevantSignatures.length} signatures in target slot range`,
  );

  if (relevantSignatures.length === 0) {
    return [];
  }

  const txs = await batchProcessTransactionsParallel(
    connection,
    relevantSignatures,
  );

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

  console.log(
    `🎯 [FETCHER] Extracted ${bets.length} valid bets from ${filtered.length} transactions`,
  );

  return bets;
}
