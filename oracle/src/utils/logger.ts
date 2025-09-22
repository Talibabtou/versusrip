export function createConsoleLogger() {
  return {
    info: async (msg: string) => {
      console.log(`ℹ️  ${msg}`);
    },
    warn: async (msg: string) => {
      console.warn(`⚠️  ${msg}`);
    },
    error: async (msg: string) => {
      console.error(`❌ ${msg}`);
    },

    betResults: async (bets: any[], title: string) => {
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

    payoutValidation: async (validation: any) => {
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

    payoutInstructions: async (instructions: any[], type: string) => {
      console.log(`💰 [PAYOUTS] ${type} payout instructions:`);
      instructions.forEach((ins, index) => {
        console.log(`   ${index + 1}. ${ins.walletAddress}: ${ins.numSOL} SOL`);
      });
    },

    validationInsights: async (validation: any, betCount: number) => {
      console.log('🔍 [STORAGE] Storing validation insights:');
      console.log(`   Match validity: ${validation.match.isValid}`);
      console.log(
        `   Referral usage: ${validation.referrals.referralCount}/${betCount} users`,
      );
      console.log(`   Rate validation: ${validation.rates.isValid}`);
      console.log(`   Total pool size: ${validation.match.totalPool} SOL`);
    },

    config: async (config: any) => {
      console.log('🔧 Oracle Configuration:');
      console.log(`   RPC URL: ${config.rpcUrl}`);
      console.log(`   Program ID: ${config.depositGateProgramId}`);
      console.log(`   House Wallet: ${config.houseWallet}`);
      console.log(`   Priority Fee: ${config.priorityFeeLamports || 'auto'}`);
      console.log('');
    },

    errorWithContext: async (context: string, error: any) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`❌ [${context}] ${msg}`);
    },

    stateTable: async (
      state: any,
      stage: 'begin' | 'fetch' | 'compute' | 'match_end' | 'backend',
    ) => {
      console.log(`\n📊 [${stage.toUpperCase()}] State:`);

      // Match info
      if (state.currentMatch?.redFighter || state.currentMatch?.blueFighter) {
        console.log(
          `   Match: ${state.currentMatch.redFighter || 'TBD'} vs ${
            state.currentMatch.blueFighter || 'TBD'
          }`,
        );
      }

      // Phase
      console.log(`   Phase: ${state.currentPhase || 'none'}`);

      // Betting stats
      if (state.bets && state.bets.length > 0) {
        const redBets = state.bets.filter((b: any) => b.team === 'red');
        const blueBets = state.bets.filter((b: any) => b.team === 'blue');
        const redVolume = redBets.reduce(
          (sum: number, b: any) => sum + b.initial_amount_bet,
          0,
        );
        const blueVolume = blueBets.reduce(
          (sum: number, b: any) => sum + b.initial_amount_bet,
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
          console.log(`   Ratio: ${state.bettingRatio.toFixed(2)}:1`);
        }

        if (state.invalid !== undefined) {
          console.log(`   Invalid: ${state.invalid ? 'YES' : 'NO'}`);
        }

        // Show individual bets (detailed view)
        if (state.bets.length <= 15) {
          console.log(`   Details:`);
          for (const bet of state.bets) {
            console.log(
              `      ${bet.user_address.slice(0, 8)}... → ${
                bet.team
              }: ${bet.initial_amount_bet.toFixed(4)} SOL`,
            );
          }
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
      if (state.unresolvedBetsCount > 0) {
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
