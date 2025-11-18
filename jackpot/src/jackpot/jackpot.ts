import { Connection, Keypair } from '@solana/web3.js';

import { sendSolToMultiple } from '@/solana/sender';
import { getWalletBalance } from '@/solana/wallet';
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
    const totalBetAmount = winners.reduce((sum, w) => sum + w.betAmount, 0);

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
  async processJackpot(request: JackpotCheckRequest): Promise<JackpotResult> {
    const { matchId, winners } = request;

    // Check if should trigger
    if (!this.shouldTrigger()) {
      console.log(
        `🎰 [Jackpot] Checked for match ${matchId} - No trigger (${Math.round(this.triggerChance * 10000) / 100}% chance)`,
      );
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

    // 🛡️ PLAFOND DE SÉCURITÉ : Garder minimum 0.01 SOL dans le wallet
    const securityFloor = 0.01; // 0.01 SOL minimum toujours dans le wallet
    const availableAmount = Math.max(0, balance - securityFloor);

    if (availableAmount <= 0) {
      console.warn(
        `⚠️ Jackpot balance too low (security floor): ${balance} SOL (need > ${securityFloor})`,
      );
      return {
        triggered: false,
        matchId,
        timestamp: Date.now(),
      };
    }

    // 🔧 FIX : Soustraire les frais de transaction estimés (plus conservateur pour bulk)
    const estimatedFees = 0.00005; // 50,000 lamports (10x plus pour bulk transactions)
    const amountAfterFees = Math.max(0, availableAmount - estimatedFees);

    if (amountAfterFees <= 0) {
      console.warn(
        `⚠️ Jackpot balance too low after fees: ${availableAmount} SOL`,
      );
      return {
        triggered: false,
        matchId,
        timestamp: Date.now(),
      };
    }

    // 🏦 Garder 1% comme réserve additionnelle (sur le montant restant après plafond)
    let reserveAmount = amountAfterFees * 0.01; // 1% du solde disponible après plafond
    let distributableAmount = Math.max(0, amountAfterFees - reserveAmount);

    // Si après réserve il reste très peu (< 0.005 SOL), réduire la réserve
    if (distributableAmount < 0.005) {
      const originalReserve = reserveAmount;
      reserveAmount = Math.max(0, amountAfterFees - 0.005); // Garder minimum 0.005 SOL distribuables
      distributableAmount = Math.max(0, amountAfterFees - reserveAmount);
      console.log(
        `⚠️ Low balance: Reduced reserve from ${originalReserve} to ${reserveAmount} SOL`,
      );
    }

    if (distributableAmount <= 0) {
      console.warn(
        `⚠️ Jackpot amount too low after reserve: ${availableAmount} SOL`,
      );
      return {
        triggered: false,
        matchId,
        timestamp: Date.now(),
      };
    }

    // 🏠 Prélever 5% pour la house (avant répartition aux gagnants)
    const houseFee = distributableAmount * 0.05; // 5% des fonds distribuables
    const houseWallet = 'BNqToVas8sJDyHXY7ehyMQNK9pPpdbFq7yrzAj58BEPc';
    const jackpotAmount = distributableAmount - houseFee; // 94% restant pour les joueurs

    console.log(`🎰 [Jackpot] Total balance: ${balance} SOL`);
    console.log(`🛡️ Security floor: ${securityFloor} SOL`);
    console.log(`💸 Estimated fees: ${estimatedFees} SOL`);
    console.log(`🏦 Reserve (1%): ${reserveAmount} SOL`);
    console.log(`🏠 House fee (5%): ${houseFee} SOL`);
    console.log(`🎯 Jackpot pool (94%): ${jackpotAmount} SOL`);
    console.log(
      `💰 Wallet remaining: ${balance - (jackpotAmount + houseFee + reserveAmount + securityFloor)} SOL`,
    );

    // Calculate distributions pour les gagnants uniquement
    const playerDistributions = this.calculateDistribution(
      jackpotAmount,
      winners,
    );

    // Ajouter la distribution house (mais ne sera pas dans le JSON de retour)
    const allDistributions = [
      { wallet: houseWallet, amount: houseFee },
      ...playerDistributions,
    ];

    // Send SOL to winners (incluant house fee) in a single bulk transaction
    const bulkTxSignature = await sendSolToMultiple(
      this.connection,
      this.wallet,
      allDistributions,
    );

    // Create an array with the same signature for all distributions (since it's one bulk TX)
    const txSignatures = Array(allDistributions.length).fill(bulkTxSignature);

    // Format result (seulement les distributions aux gagnants)
    const result: JackpotResult = {
      triggered: true,
      matchId,
      jackpotAmount: jackpotAmount, // Montant réel distribué aux joueurs (94%)
      distributions: playerDistributions.map((dist, index) => ({
        wallet: dist.wallet,
        amount: dist.amount,
        txOut: txSignatures[index + 1], // +1 car la première transaction est pour la house
      })),
      timestamp: Date.now(),
    };

    console.log(
      `🎰 JACKPOT TRIGGERED! Total: ${balance} SOL | Reserve: ${reserveAmount} SOL | House: ${houseFee} SOL | Players: ${jackpotAmount} SOL to ${playerDistributions.length} winners`,
    );

    return result;
  }
}
