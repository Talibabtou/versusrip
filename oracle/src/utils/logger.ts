import {
  ComputedBet,
  MatchResultBet,
  OracleConfig,
  PayoutInstruction,
  PayoutValidation,
} from '@/types';

/**
 * Creates a console logger with structured logging methods
 * @returns Logger instance with all logging methods
 */
export function createConsoleLogger() {
  return {
    /**
     * Logs an info message
     * @param msg - Message to log
     */
    info: async (msg: string) => {
      console.log(`ℹ️  ${msg}`);
    },
    /**
     * Logs a warning message
     * @param msg - Message to log
     */
    warn: async (msg: string) => {
      console.warn(`⚠️  ${msg}`);
    },
    /**
     * Logs an error message
     * @param msg - Message to log
     */
    error: async (msg: string) => {
      console.error(`❌ ${msg}`);
    },

    /**
     * Logs detailed bet results
     * @param bets - Array of bets to display
     * @param title - Title for the bet results section
     */
    betResults: async (bets: ComputedBet[], title: string) => {
      console.log(` [${title}]`);
      bets.forEach((bet, index) => {
        console.log(`   ${index + 1}. User: ${bet.user_address}`);
        console.log(`      Team: ${bet.team}`);
        console.log(
          `      Amount: ${bet.amount_bet || bet.initial_amount_bet} SOL`,
        );
        console.log(`      Referrer: ${bet.referrer_address || 'none'}`);
        if (bet.payout !== undefined) {
          console.log(`      Payout: ${bet.payout} SOL`);
        }
        if (bet.referrer_royalty) {
          console.log(`      Referrer royalty: ${bet.referrer_royalty} SOL`);
        }
        if (bet.house_fee) {
          console.log(`      House fee: ${bet.house_fee} SOL`);
        }
        console.log('');
      });
    },

    /**
     * Logs payout validation results
     * @param validation - Payout validation data
     */
    payoutValidation: async (validation: PayoutValidation) => {
      console.log('📊 [COMPUTE] Final payout calculations with validation:');
      console.log(`   Match validation: ${validation.match.isValid}`);
      console.log(
        `   Referral analysis: ${validation.referrals.referralCount} users with referrers`,
      );
      console.log(
        `   Rate distribution: ${validation.rates.minRate.toFixed(
          6,
        )} - ${validation.rates.maxRate.toFixed(6)}`,
      );
      console.log(`   Total pool: ${validation.match.totalPool} SOL`);
      console.log(`   Expected winners: ${validation.match.expectedPayouts}`);
    },

    /**
     * Logs payout instructions
     * @param instructions - Array of payout instructions
     * @param type - Type of payout: 'refund' or 'payout'
     */
    payoutInstructions: async (
      instructions: PayoutInstruction[],
      type: string,
    ) => {
      console.log(`💰 [PAYOUTS] ${type} payout instructions:`);
      instructions.forEach((ins, index) => {
        console.log(`   ${index + 1}. ${ins.walletAddress}: ${ins.numSOL} SOL`);
      });
    },

    /**
     * Logs validation insights
     * @param validation - Payout validation data
     * @param betCount - Total number of bets
     */
    validationInsights: async (
      validation: PayoutValidation,
      betCount: number,
    ) => {
      console.log('🔍 [STORAGE] Storing validation insights:');
      console.log(`   Match validity: ${validation.match.isValid}`);
      console.log(
        `   Referral usage: ${validation.referrals.referralCount}/${betCount} users`,
      );
      console.log(`   Rate validation: ${validation.rates.isValid}`);
      console.log(`   Total pool size: ${validation.match.totalPool} SOL`);
    },

    /**
     * Logs oracle configuration
     * @param config - Oracle configuration object
     */
    config: async (config: OracleConfig) => {
      console.log('🔧 Oracle Configuration:');
      console.log(`   RPC URL: ${config.rpcUrl}`);
      console.log(`   Program ID: ${config.depositGateProgramId}`);
      console.log(`   House Wallet: ${config.houseWallet}`);
      console.log(`   Priority Fee: ${config.priorityFeeLamports || 'auto'}`);
      console.log('');
    },

    /**
     * Logs error with context
     * @param context - Context where error occurred
     * @param error - Error object or message
     */
    errorWithContext: async (context: string, error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`❌ [${context}] ${msg}`);
    },

    /**
     * Logs current state table with match information
     * @param state - Oracle state object
     * @param stage - Current processing stage
     */
    stateTable: async (
      state: {
        currentMatch?: { redFighter?: string; blueFighter?: string };
        currentPhase?: string | null;
        bets?: ComputedBet[] | null;
        bettingRatio?: number;
        invalid?: boolean;
        matchResult?: {
          winnerName?: string;
          totalPayouts?: number;
          totalHouseFees?: number;
        } | null;
        unresolvedBetsCount?: number;
        totalUnresolvedVolume?: number;
      },
      stage: 'begin' | 'fetch' | 'compute' | 'match_end' | 'backend',
    ) => {
      console.log(`\n📊 [${stage.toUpperCase()}] State:`);

      if (state.currentMatch?.redFighter || state.currentMatch?.blueFighter) {
        console.log(
          `   Match: ${state.currentMatch.redFighter || 'TBD'} vs ${
            state.currentMatch.blueFighter || 'TBD'
          }`,
        );
      }

      console.log(`   Phase: ${state.currentPhase || 'none'}`);

      if (state.bets && state.bets.length > 0) {
        const redBets = state.bets.filter((b) => b.team === 'red');
        const blueBets = state.bets.filter((b) => b.team === 'blue');
        const redVolume = redBets.reduce(
          (sum, b) => sum + b.initial_amount_bet,
          0,
        );
        const blueVolume = blueBets.reduce(
          (sum, b) => sum + b.initial_amount_bet,
          0,
        );

        console.log(`   Bets: ${state.bets.length} total`);
        console.log(
          `   🔴 Red: ${redBets.length} bets, ${redVolume.toFixed(4)} SOL`,
        );
        console.log(
          `   🔵 Blue: ${blueBets.length} bets, ${blueVolume.toFixed(4)} SOL`,
        );
        console.log(`   💰 Total: ${(redVolume + blueVolume).toFixed(4)} SOL`);

        if (state.bettingRatio) {
          console.log(`   Ratio: ${state.bettingRatio.toFixed(2)}`);
        }

        if (state.invalid !== undefined) {
          console.log(`   Invalid: ${state.invalid ? 'YES' : 'NO'}`);
        }
      } else {
        console.log(`   Bets: 0`);
      }

      // Match results
      if (state.matchResult) {
        if (state.matchResult.winnerName) {
          console.log(`   Winner: ${state.matchResult.winnerName}`);
        }
        if (state.matchResult.totalPayouts) {
          console.log(
            `   Payouts: ${state.matchResult.totalPayouts.toFixed(4)} SOL`,
          );
        }
        if (state.matchResult.totalHouseFees) {
          console.log(
            `   House Fees: ${state.matchResult.totalHouseFees.toFixed(4)} SOL`,
          );
        }
      }

      // Unresolved bets
      if (state.unresolvedBetsCount && state.unresolvedBetsCount > 0) {
        console.log(
          `   ⚠️  Unresolved: ${state.unresolvedBetsCount} bets (${
            state.totalUnresolvedVolume?.toFixed(4) || '0'
          } SOL)`,
        );
      }

      console.log('');
    },
  };
}

export type Logger = ReturnType<typeof createConsoleLogger>;
