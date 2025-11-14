import { Connection, Keypair, PublicKey } from '@solana/web3.js';

import { getWalletBalance } from '@/solana/wallet';
import { sendSolToMultiple } from '@/solana/sender';
import { JackpotCheckRequest, JackpotResult } from '@/types';

export class Jackpot {
  private connection: Connection;
  private wallet: Keypair;
  private triggerChance: number;

  constructor(
    connection: Connection,
    wallet: Keypair,
    triggerChance: number = 1 / 300,
  ) {
    this.connection = connection;
    this.wallet = wallet;
    this.triggerChance = triggerChance;
  }

  /**
   * Check if jackpot should trigger (1/300 chance)
   */
  shouldTrigger(): boolean {
    const random = Math.random();
    return random < this.triggerChance;
  }

  /**
   * Get current wallet balance
   */
  async getBalance(): Promise<number> {
    return getWalletBalance(this.connection, this.wallet.publicKey);
  }

  /**
   * Calculate proportional distribution of jackpot to winners
   * @param totalAmount - Total jackpot amount to distribute
   * @param winners - Array of winners with their bet amounts
   * @returns Array of distributions with amounts
   */
  calculateDistribution(
    totalAmount: number,
    winners: Array<{ wallet: string; betAmount: number }>,
  ): Array<{ wallet: string; amount: number }> {
    // Calculate total bet amount from winners
    const totalBetAmount = winners.reduce(
      (sum, w) => sum + w.betAmount,
      0,
    );

    if (totalBetAmount === 0) {
      throw new Error('Total bet amount is zero');
    }

    // Distribute proportionally
    return winners.map((winner) => ({
      wallet: winner.wallet,
      amount: (winner.betAmount / totalBetAmount) * totalAmount,
    }));
  }

  /**
   * Process jackpot check and distribution if triggered
   */
  async processJackpot(
    request: JackpotCheckRequest,
  ): Promise<JackpotResult> {
    const { matchId, winners } = request;

    // Check if should trigger
    if (!this.shouldTrigger()) {
      return {
        triggered: false,
        matchId,
        timestamp: Date.now(),
      };
    }

    // Get current balance
    const balance = await this.getBalance();

    if (balance === 0) {
      console.warn('⚠️ Jackpot triggered but balance is 0');
      return {
        triggered: false,
        matchId,
        timestamp: Date.now(),
      };
    }

    // Calculate distributions
    const distributions = this.calculateDistribution(balance, winners);

    // Send SOL to winners
    const txSignatures = await sendSolToMultiple(
      this.connection,
      this.wallet,
      distributions,
    );

    // Format result
    const result: JackpotResult = {
      triggered: true,
      matchId,
      jackpotAmount: balance,
      distributions: distributions.map((dist, index) => ({
        wallet: dist.wallet,
        amount: dist.amount,
        txOut: txSignatures[index],
      })),
      timestamp: Date.now(),
    };

    console.log(
      `🎰 JACKPOT TRIGGERED! Distributed ${balance} SOL to ${distributions.length} winners`,
    );

    return result;
  }
}

