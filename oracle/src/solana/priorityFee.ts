import 'dotenv/config';

import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

import { createConsoleLogger } from '@/utils/logger';

const logger = createConsoleLogger();

// Simple cache interface
interface PriorityFeeCache {
  timestamp: number;
  recommended: number;
  lastUpdateSlot: number;
}

// Simple fallback fees
const FALLBACK_FEES = {
  recommended: 100_000, // Default fallback for all transactions
} as const;

const CACHE_VALIDITY_MS = 300_000; // 5 minutes
const MIN_FETCH_INTERVAL_MS = 300_000; // Minimum 5 minutes between API calls
const FETCH_TIMEOUT_MS = 10_000; // 10 second timeout

// QuickNode Priority Fee API interface
interface QuickNodePriorityFees {
  context: {
    slot: number;
  };
  recommended: number;
  per_compute_unit: {
    extreme: number;
    high: number;
    medium: number;
    low: number;
  };
}

class PriorityFeeManager {
  private connection: Connection | null = null;
  private cache: PriorityFeeCache | null = null;
  private lastFetchTime = 0;
  private isFetching = false;
  private fetchPromise: Promise<void> | null = null;

  /**
   * Initialize the manager with connection
   */
  initialize(connection: Connection): void {
    this.connection = connection;
  }

  /**
   * Get priority fee - uses recommended from cache if fresh, fetches if stale (with rate limiting)
   * Returns fallback if API unavailable
   */
  async getPriorityFee(type: 'gate' | 'payout'): Promise<number> {
    // Check if cache is valid
    const now = Date.now();
    const cacheAge = this.cache ? now - this.cache.timestamp : Infinity;
    const isCacheValid = this.cache && cacheAge < CACHE_VALIDITY_MS;

    // If cache is stale, try to fetch (but respect rate limit)
    if (!isCacheValid) {
      await this.ensureFreshCache();
    }

    // Use recommended fee from cache if available
    if (this.cache) {
      return this.cache.recommended;
    }

    // Fallback to hardcoded default
    return FALLBACK_FEES.recommended;
  }

  /**
   * Ensure cache is fresh (fetch if needed, respecting rate limits)
   */
  private async ensureFreshCache(): Promise<void> {
    const now = Date.now();
    const timeSinceLastFetch = now - this.lastFetchTime;

    // Rate limit: don't fetch if less than 5 minutes since last fetch
    if (timeSinceLastFetch < MIN_FETCH_INTERVAL_MS) {
      return;
    }

    // If already fetching, wait for that promise
    if (this.isFetching && this.fetchPromise) {
      await this.fetchPromise;
      return;
    }

    // Start new fetch
    this.isFetching = true;
    this.fetchPromise = this.fetchAndUpdateCache();

    try {
      await this.fetchPromise;
    } finally {
      this.isFetching = false;
      this.fetchPromise = null;
    }
  }

  /**
   * Fetch and update cache
   */
  private async fetchAndUpdateCache(): Promise<void> {
    if (!this.connection) {
      return;
    }

    try {
      const fees = await Promise.race([
        this.fetchQuickNodePriorityFees(this.connection),
        new Promise<null>((_, reject) =>
          setTimeout(
            () => reject(new Error('Fetch timeout')),
            FETCH_TIMEOUT_MS,
          ),
        ),
      ]);

      if (fees) {
        this.cache = {
          timestamp: Date.now(),
          recommended: fees.recommended || FALLBACK_FEES.recommended,
          lastUpdateSlot: fees.context.slot,
        };
        this.lastFetchTime = Date.now();

        await logger.info(
          `🔄 [PRIORITY] Cache updated (slot: ${fees.context.slot}) - Recommended: ${this.cache.recommended}`,
        );
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      await logger.warn(`⚠️ [PRIORITY] Failed to fetch fees: ${errorMsg}`);
    }
  }

  /**
   * Fetch priority fees from QuickNode API
   */
  private async fetchQuickNodePriorityFees(
    connection: Connection,
  ): Promise<QuickNodePriorityFees | null> {
    const rpcUrl = (connection as any)._rpcEndpoint;

    if (!rpcUrl || !rpcUrl.includes('quiknode')) {
      await logger.warn('⚠️ [PRIORITY] Not using QuickNode RPC');
      return null;
    }

    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'qn_estimatePriorityFees',
        params: {
          last_n_blocks: 100,
          api_version: 2,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(`QuickNode API error: ${JSON.stringify(data.error)}`);
    }

    if (!data.result || !data.result.recommended) {
      throw new Error('Invalid response format from QuickNode');
    }

    return data.result;
  }

  /**
   * Check if cache is stale (for logging/monitoring)
   */
  isCacheStale(): boolean {
    if (!this.cache) return true;
    return Date.now() - this.cache.timestamp > CACHE_VALIDITY_MS;
  }

  /**
   * Get cache age in milliseconds
   */
  getCacheAgeMs(): number {
    if (!this.cache) return Infinity;
    return Date.now() - this.cache.timestamp;
  }
}

// Global singleton instance
export const priorityFeeManager = new PriorityFeeManager();

// Convenience function - simplified, no urgency parameter
export async function getOptimalPriorityFee(
  connection: Connection,
  type: 'gate' | 'payout',
): Promise<number> {
  return priorityFeeManager.getPriorityFee(type);
}

/**
 * Get optimal priority fee instantly using cached values (now async)
 */
export async function getInstantPriorityFee(
  connection: Connection,
  type: 'gate' | 'payout',
): Promise<number> {
  return getOptimalPriorityFee(connection, type);
}

/**
 * Log cache status for monitoring
 */
export function logPriorityFeeStatus(): void {
  const cacheAge = priorityFeeManager.getCacheAgeMs();
  const isStale = priorityFeeManager.isCacheStale();

  logger.info(
    `📊 [PRIORITY] Cache status: ${isStale ? 'STALE' : 'FRESH'} (${Math.round(cacheAge / 1000)}s old)`,
  );
}

/**
 * Estimate compute units for a transaction using simulation
 */
export async function estimateComputeUnits(
  connection: Connection,
  instructions: TransactionInstruction[],
  fallbackUnits: number = 200_000,
): Promise<number> {
  try {
    const { blockhash } = await connection.getLatestBlockhash('confirmed');

    // Create a test transaction for simulation
    const testInstructions = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: fallbackUnits }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 }),
      ...instructions,
    ];

    const message = new TransactionMessage({
      payerKey: new PublicKey('CUGCP8gmfmY9wk99JHVyY8HBusub5EhDFxib8G6qxku'),
      recentBlockhash: blockhash,
      instructions: testInstructions,
    }).compileToV0Message();

    const transaction = new VersionedTransaction(message);

    // Simulate the transaction
    const simulation = await connection.simulateTransaction(transaction, {
      replaceRecentBlockhash: true,
      sigVerify: false,
    });

    if (simulation.value.err) {
      await logger.warn(
        `⚠️ [COMPUTE] Simulation failed: ${JSON.stringify(simulation.value.err)}`,
      );
      return fallbackUnits;
    }

    const estimatedUnits = simulation.value.unitsConsumed || fallbackUnits;
    const optimalUnits = Math.ceil(estimatedUnits * 1.1); // Add 10% buffer

    await logger.info(
      `🔧 [COMPUTE] Simulated transaction: ${optimalUnits} compute units`,
    );

    return Math.min(optimalUnits, 1_400_000); // Cap at Solana limit
  } catch (error) {
    await logger.warn(`⚠️ [COMPUTE] Simulation failed: ${error}`);
    return fallbackUnits;
  }
}
