import { Connection } from '@solana/web3.js';

import { createConsoleLogger } from '@/utils/logger';

const logger = createConsoleLogger();

// Priority fee cache interface
interface PriorityFeeCache {
  timestamp: number;
  fees: {
    gate: {
      low: number;
      medium: number;
      high: number;
      ultra: number;
    };
    payout: {
      low: number;
      medium: number;
      high: number;
      ultra: number;
    };
  };
  lastUpdateSlot: number;
}

// Default fallback fees for when QuickNode fails
const DEFAULT_FEES: PriorityFeeCache = {
  timestamp: Date.now(),
  fees: {
    gate: {
      low: 10_000,
      medium: 15_000,
      high: 40_000,
      ultra: 75_000,
    },
    payout: {
      low: 10_000,
      medium: 50_000,
      high: 100_000,
      ultra: 150_000,
    },
  },
  lastUpdateSlot: 0,
};

const UPDATE_INTERVAL_MS = 300_000; // Update every 5 minutes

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
    percentiles: Record<string, number>;
  };
}

class PriorityFeeManager {
  private connection: Connection | null = null;
  private cache: PriorityFeeCache = DEFAULT_FEES;
  private updateInterval: NodeJS.Timeout | null = null;
  private isUpdating = false;
  private programId: string | undefined;

  constructor() {
    // Start cache update loop
    this.startUpdateLoop();
  }

  /**
   * Initialize the manager with connection and program ID
   */
  initialize(connection: Connection, programId?: string): void {
    this.connection = connection;
    this.programId = programId;

    // Trigger immediate update
    this.updateCache().catch((error) => {
      // Silent fail on initialization
      console.warn('⚠️ [PRIORITY] Initial cache update failed:', error.message);
    });
  }

  /**
   * Get cached priority fee instantly (no network calls)
   */
  getPriorityFee(
    type: 'gate' | 'payout',
    urgency: 'low' | 'medium' | 'high' | 'ultra' = 'medium',
  ): number {
    const fee = this.cache.fees[type][urgency];

    // Log cache status only if cache is stale
    const isStale = Date.now() - this.cache.timestamp > UPDATE_INTERVAL_MS;
    if (isStale) {
      logger.warn(
        `⚠️ [PRIORITY] Using ${isStale ? 'stale' : 'fresh'} cache: ${fee} microLamports (${type}/${urgency})`,
      );
    }

    return fee;
  }

  /**
   * Get cache age in seconds
   */
  getCacheAgeMs(): number {
    return Date.now() - this.cache.timestamp;
  }

  /**
   * Check if cache is stale (> 10 minutes old)
   */
  isCacheStale(): boolean {
    return Date.now() - this.cache.timestamp > UPDATE_INTERVAL_MS;
  }

  /**
   * Start the automatic update loop
   */
  private startUpdateLoop(): void {
    this.updateInterval = setInterval(async () => {
      if (this.connection && !this.isUpdating) {
        await this.updateCache();
      }
    }, UPDATE_INTERVAL_MS);
  }

  /**
   * Update the cache with fresh priority fees
   */
  private async updateCache(): Promise<void> {
    if (!this.connection || this.isUpdating) {
      return;
    }

    this.isUpdating = true;
    const startTime = Date.now();

    try {
      const fees = await this.fetchQuickNodePriorityFees(this.connection);

      if (fees) {
        this.cache = {
          timestamp: Date.now(),
          fees: {
            gate: {
              low: fees.per_compute_unit.low,
              medium: fees.per_compute_unit.medium,
              high: fees.per_compute_unit.high,
              ultra: fees.per_compute_unit.extreme,
            },
            payout: {
              low: Math.max(fees.per_compute_unit.low, 10_000), // Higher minimum for payouts
              medium: Math.max(fees.per_compute_unit.medium, 50_000),
              high: Math.max(fees.per_compute_unit.high, 100_000),
              ultra: Math.max(fees.per_compute_unit.extreme, 150_000),
            },
          },
          lastUpdateSlot: fees.context.slot,
        };

        const updateTime = Date.now() - startTime;
        await logger.info(
          `🔄 [PRIORITY] Cache updated in ${updateTime}ms (slot: ${fees.context.slot})`,
        );
      } else {
        await logger.warn(
          '⚠️ [PRIORITY] Failed to fetch fees, keeping current cache',
        );
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);

      // Check if it's a rate limit error (429)
      if (errorMsg.includes('429') || errorMsg.includes('request limit')) {
        await logger.warn(
          `⚠️ [PRIORITY] QuickNode rate limit reached, using fallback fees until next billing cycle`,
        );
      } else {
        await logger.warn(
          `⚠️ [PRIORITY] Failed to fetch fees (${errorMsg}), using fallback values`,
        );
      }
      this.isUpdating = false;
      return;
    }
  }

  /**
   * Fetch priority fees from QuickNode API
   */
  private async fetchQuickNodePriorityFees(
    connection: Connection,
  ): Promise<QuickNodePriorityFees | null> {
    try {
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
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(`QuickNode API error: ${JSON.stringify(data.error)}`);
      }

      return data.result;
    } catch (error) {
      // Better error logging
      await logger.error(
        `❌ [PRIORITY] QuickNode fetch failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Stop the update loop
   */
  destroy(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }
}

// Global singleton instance
export const priorityFeeManager = new PriorityFeeManager();

// Convenience function for backward compatibility
export function getOptimalPriorityFee(
  connection: Connection,
  type: 'gate' | 'payout',
  urgency: 'low' | 'medium' | 'high' | 'ultra' = 'medium',
): number {
  return priorityFeeManager.getPriorityFee(type, urgency);
}

// Export types
export type { PriorityFeeCache };
