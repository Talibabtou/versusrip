import { Connection, Keypair, PublicKey } from '@solana/web3.js';

import { OracleClient } from '@/api/oracleClient';
import { getCurrentSlot } from '@/solana/blocks';
import { fetchTransactionsWithinBlocks } from '@/solana/fetcher';
import { setGateState } from '@/solana/gate';
import { parsePayouts, parseRefunds, processTransfers } from '@/solana/sender';
import { ComputedBet, OracleConfig } from '@/types';
import { Logger } from '@/utils/logger';

import { computeBets, computePayoutsWithValidation } from './compute';
import { OracleState } from './state';

/**
 * Oracle - Core betting operations and blockchain interactions
 * This is the core library of functions, not the facade
 */
export class Oracle {
  private state: OracleState;
  private isDevelopmentMode: boolean;

  constructor(
    private connection: Connection,
    private keypair: Keypair,
    private programId: PublicKey,
    private config: OracleConfig,
    private logger: Logger,
    private oracleClient: OracleClient,
  ) {
    this.state = new OracleState();
    // Check if we're in development mode
    this.isDevelopmentMode =
      process.env.DEV_MODE === 'true' || process.env.DRY_RUN === 'true';

    if (this.isDevelopmentMode) {
      this.logger.info(
        '🧪 Oracle running in DEVELOPMENT MODE - no real transactions will be executed',
      );
    }
  }

  // ===== STATE MANAGEMENT =====

  async resetForNewMatch(): Promise<void> {
    this.state.resetForNewMatch();
    this.state.setCurrentPhase('open');

    // ✅ Wait for slot to be set
    const openSlot = await getCurrentSlot(this.connection);
    if (openSlot) {
      this.state.setBlockSlot(0, openSlot);
    }
  }

  get isInvalidMatch(): boolean {
    return this.state.invalid;
  }

  getCurrentBetCount(): number {
    return this.state.bets?.length || 0;
  }

  get unresolvedBetsSummary() {
    return {
      count: this.state.unresolvedBetsCount,
      volume: this.state.totalUnresolvedVolume,
      byPhase: {
        open: this.state.getUnresolvedBetsForPhase('open').length,
        locked: this.state.getUnresolvedBetsForPhase('locked').length,
        wins: this.state.getUnresolvedBetsForPhase('wins').length,
      },
    };
  }

  // ===== GATE OPERATIONS =====

  async openGate(): Promise<void> {
    // Add safety check
    if (
      this.state.currentPhase === 'locked' ||
      this.state.currentPhase === 'wins'
    ) {
      await this.logger.warn(
        `🚪 [GATE_SAFETY] Preventing gate open - current phase is ${this.state.currentPhase}`,
      );
      return;
    }

    if (this.isDevelopmentMode) {
      await this.logger.info('🧪 [MOCK] Would open betting gate on Solana');
      return;
    }

    await this.logger.info(
      `🚀 [GATE_OPEN] Starting gate open operation - current phase: ${this.state.currentPhase}`,
    );

    try {
      const txHash = await setGateState(
        this.connection,
        this.programId,
        this.keypair.publicKey,
        [this.keypair],
        true,
        this.config.priorityFeeLamports,
      );
      this.state.setTransactionHash('gateOpen', txHash);
      await this.logger.info(`🚪 Gate opened: ${txHash}`);
      await this.logger.info(
        `✅ [GATE_OPEN] Gate open operation completed successfully`,
      );
    } catch (error) {
      await this.handleCriticalError('gate_open', error);
      await this.logger.error(`❌ [GATE_OPEN] Failed to open gate: ${error}`);
    }
  }

  async closeGate(): Promise<void> {
    if (this.isDevelopmentMode) {
      await this.logger.info('🧪 [MOCK] Would close betting gate on Solana');
      return;
    }

    await this.logger.info(
      `🚀 [GATE_CLOSE] Starting gate close operation - current phase: ${this.state.currentPhase}`,
    );

    try {
      const txHash = await setGateState(
        this.connection,
        this.programId,
        this.keypair.publicKey,
        [this.keypair],
        false,
        this.config.priorityFeeLamports,
      );
      this.state.setTransactionHash('gateClose', txHash);
      await this.logger.info(`🚪 Gate closed: ${txHash}`);
      await this.logger.info(
        `✅ [GATE_CLOSE] Gate close operation completed successfully`,
      );
    } catch (error) {
      await this.handleCriticalError('gate_close', error);
      // Don't throw - let the system continue
      await this.logger.error(`❌ [GATE_CLOSE] Failed to close gate: ${error}`);
    }
  }

  private async handleGateFailure(
    operation: 'open' | 'close',
    error: any,
  ): Promise<void> {
    await this.logger.error(
      `🚨 Critical: Failed to ${operation} gate: ${error}`,
    );

    try {
      // Emergency recovery with higher priority fee
      const emergencyPriorityFee = 50000;
      const txHash = await setGateState(
        this.connection,
        this.programId,
        this.keypair.publicKey,
        [this.keypair],
        operation === 'open',
        emergencyPriorityFee,
      );

      await this.logger.info(
        `🚑 Emergency gate ${operation} successful: ${txHash}`,
      );
      this.state.setTransactionHash(
        operation === 'open' ? 'gateOpen' : 'gateClose',
        txHash,
      );
    } catch (recoveryError) {
      await this.logger.error(
        `❌ Emergency gate recovery failed: ${recoveryError}`,
      );
      throw recoveryError;
    }
  }

  // ===== BET PROCESSING =====

  async processBets(): Promise<number> {
    const openSlot = this.state.blockSlots[0];
    const closeSlot = ((await getCurrentSlot(this.connection)) || 0) + 20;
    this.state.setBlockSlot(1, closeSlot);

    if (!openSlot || !closeSlot) {
      await this.logger.error(
        `Missing block slots: open=${openSlot}, close=${closeSlot}`,
      );
      return 0;
    }

    await this.logger.info(
      `🔍 Fetching bets from slot ${openSlot} to ${closeSlot}`,
    );

    try {
      // Fetch transactions from blockchain
      const raw = await fetchTransactionsWithinBlocks(
        this.connection,
        this.keypair,
        openSlot,
        closeSlot,
        this.programId,
      );

      await this.logger.info(`📝 Found ${raw.length} raw transactions`);

      if (raw.length === 0) {
        this.state.setBets([]);
        this.state.setInvalid(false);
        return 0;
      }

      // Compute bets (math in compute.ts)
      const computed = raw.map((r) => ({
        ...r,
        amount_bet: r.initial_amount_bet,
      }));

      const [processed, isInvalid] = computeBets(computed);

      this.state.setBets(processed);
      this.state.setInvalid(isInvalid);

      await this.logger.stateTable(this.state, 'fetch');

      // Check for bet protection (security odds) - partial refunds needed
      // DISABLED: Commented out to avoid interference with base logic
      /*
      if (!isInvalid && this.hasBetProtection()) {
        await this.logger.warn(
          '⚖️ Security odds detected - processing partial refunds',
        )
        await this.processSecurityRefunds()
      }
      */

      return processed.length;
    } catch (error) {
      await this.logger.error(`Failed to process bets: ${error}`);
      throw error;
    }
  }

  // ===== PAYOUT PROCESSING =====

  async processPayouts(winner: 'red' | 'blue'): Promise<void> {
    if (!this.state.bets) {
      throw new Error('No bets to process for payouts');
    }

    try {
      // Compute payouts (math in compute.ts)
      const {
        bets: finalized,
        validation: payoutValidation,
        // protection: betProtection, // DISABLED: No more protection logic
      } = computePayoutsWithValidation(
        this.state.bets,
        winner,
        this.state.invalid,
      );

      // this.state.setBetProtection(betProtection || null) // DISABLED: No more protection logic
      this.state.setPayoutValidation(payoutValidation);

      // Calculate totals
      const totalPayouts = finalized.reduce(
        (sum, bet) => sum + (bet.payout || 0),
        0,
      );
      const totalHouseFees = finalized.reduce(
        (sum, bet) => sum + (bet.house_fee || 0),
        0,
      );
      const totalReferralRoyalties = finalized.reduce(
        (sum, bet) => sum + (bet.referrer_royalty || 0),
        0,
      );

      this.state.setMatchResult({
        winner,
        totalPayouts,
        totalHouseFees,
        totalReferralRoyalties,
      });

      // Execute payout transactions
      const txResults = await this.executePayouts(finalized);

      // Update bet results with transaction hashes
      for (const bet of finalized) {
        if (bet.payout && bet.payout > 0 && txResults[bet.user_address]) {
          bet.valid_hash = txResults[bet.user_address];
          this.state.setTransactionHash(
            'payouts',
            txResults[bet.user_address],
            bet.user_address,
          );
        } else if (bet.payout && bet.payout > 0) {
          // Add to unresolved if payout failed
          this.state.addUnresolvedBet(bet, 'wins', 'Payout transaction failed');
        }
      }

      this.state.setBets(finalized);
      await this.logger.stateTable(this.state, 'match_end');
    } catch (error) {
      await this.logger.error(`Failed to process payouts: ${error}`);
      throw error;
    }
  }

  // ===== REFUND PROCESSING =====

  async processRefunds(): Promise<void> {
    if (!this.state.bets) {
      throw new Error('No bets to refund');
    }

    try {
      // Set all payouts to initial bet amounts (refunds)
      const refundBets = this.state.bets.map((bet) => ({
        ...bet,
        payout: bet.initial_amount_bet,
        house_fee: 0,
      }));

      // Execute refund transactions
      const txResults = await this.executeRefunds(refundBets);

      // Update bet results with transaction hashes
      for (const bet of refundBets) {
        if (txResults[bet.user_address]) {
          bet.valid_hash = txResults[bet.user_address];
          this.state.setTransactionHash(
            'refunds',
            txResults[bet.user_address],
            bet.user_address,
          );
        } else {
          // Add to unresolved if refund failed
          this.state.addUnresolvedBet(
            bet,
            'locked',
            'Refund transaction failed',
          );
        }
      }

      this.state.setBets(refundBets);
    } catch (error) {
      await this.logger.error(`Failed to process refunds: ${error}`);
      throw error;
    }
  }

  // ===== TRANSACTION EXECUTION =====

  private async executePayouts(
    bets: ComputedBet[],
  ): Promise<Record<string, string>> {
    if (this.isDevelopmentMode) {
      const totalPayout = bets.reduce((sum, bet) => sum + (bet.payout || 0), 0);
      await this.logger.info(
        `🧪 [MOCK] Would execute ${bets.length} payouts totaling ${totalPayout.toFixed(4)} SOL`,
      );

      // Return mock transaction hashes
      const mockResults: Record<string, string> = {};
      bets.forEach((bet, index) => {
        mockResults[bet.user_address] = `mock_payout_tx_${Date.now()}_${index}`;
      });
      return mockResults;
    }

    const payoutIns = parsePayouts(
      bets,
      this.config.houseWallet,
      this.config.priorityFeeLamports,
    );
    return await processTransfers(
      this.connection,
      this.keypair,
      payoutIns,
      'payout',
    );
  }

  private async executeRefunds(
    bets: ComputedBet[],
  ): Promise<Record<string, string>> {
    if (this.isDevelopmentMode) {
      const totalRefund = bets.reduce(
        (sum, bet) => sum + (bet.payout || bet.initial_amount_bet),
        0,
      );
      await this.logger.info(
        `🧪 [MOCK] Would execute ${bets.length} refunds totaling ${totalRefund.toFixed(4)} SOL`,
      );

      // Return mock transaction hashes
      const mockResults: Record<string, string> = {};
      bets.forEach((bet, index) => {
        mockResults[bet.user_address] = `mock_refund_tx_${Date.now()}_${index}`;
      });
      return mockResults;
    }

    const refundIns = parseRefunds(bets);
    return await processTransfers(
      this.connection,
      this.keypair,
      refundIns,
      'refund',
    );
  }

  // ===== UNRESOLVED BET PROCESSING =====

  async processUnresolvedBets(): Promise<void> {
    if (!this.state.hasUnresolvedBets()) return;

    // Process by priority: wins > locked > open
    const winsBets = this.state.getUnresolvedBetsForPhase('wins');
    const lockedBets = this.state.getUnresolvedBetsForPhase('locked');
    const openBets = this.state.getUnresolvedBetsForPhase('open');

    let successCount = 0;

    // Process wins bets (attempt refunds for safety)
    for (const unresolvedBet of winsBets) {
      try {
        await this.processUnresolvedPayout(unresolvedBet.bet);
        successCount++;
      } catch (error) {
        await this.logger.error(
          `Failed to process unresolved payout: ${error}`,
        );
      }
    }

    // Process locked/open bets (refunds)
    for (const unresolvedBet of [...lockedBets, ...openBets]) {
      try {
        await this.processUnresolvedRefund(unresolvedBet.bet);
        successCount++;
      } catch (error) {
        await this.logger.error(
          `Failed to process unresolved refund: ${error}`,
        );
      }
    }

    const totalUnresolved =
      winsBets.length + lockedBets.length + openBets.length;
    await this.logger.info(
      `Processed ${successCount}/${totalUnresolved} unresolved bets`,
    );
  }

  private async processUnresolvedPayout(bet: ComputedBet): Promise<void> {
    try {
      if (this.isDevelopmentMode) {
        await this.logger.info(
          `🧪 [MOCK] Would process unresolved payout for ${bet.user_address}: ${bet.initial_amount_bet.toFixed(4)} SOL`,
        );

        // Mock successful resolution
        this.state.markBetResolved(bet.bet_id || 'unknown', {
          betId: bet.bet_id || 'unknown',
          userAddress: bet.user_address,
          resolutionType: 'refund',
          amount: bet.initial_amount_bet,
          transactionHash: `mock_unresolved_payout_${Date.now()}`,
          success: true,
        });
        return;
      }

      // Original implementation for production
      const refundBet = {
        ...bet,
        payout: bet.initial_amount_bet,
        house_fee: 0,
      };
      const payoutIns = parsePayouts([refundBet], this.config.houseWallet, 0);

      const txResults = await processTransfers(
        this.connection,
        this.keypair,
        payoutIns,
        'refund',
      );

      if (txResults[bet.user_address]) {
        this.state.markBetResolved(bet.bet_id || 'unknown', {
          betId: bet.bet_id || 'unknown',
          userAddress: bet.user_address,
          resolutionType: 'refund',
          amount: bet.initial_amount_bet,
          transactionHash: txResults[bet.user_address],
          success: true,
        });
      } else {
        throw new Error('Transaction failed');
      }
    } catch (error) {
      this.state.addUnresolvedBet(
        bet,
        'wins',
        `Unresolved payout failed: ${error}`,
      );
      throw error;
    }
  }

  private async processUnresolvedRefund(bet: ComputedBet): Promise<void> {
    try {
      if (this.isDevelopmentMode) {
        await this.logger.info(
          `🧪 [MOCK] Would process unresolved refund for ${bet.user_address}: ${bet.initial_amount_bet.toFixed(4)} SOL`,
        );

        // Mock successful resolution
        this.state.markBetResolved(bet.bet_id || 'unknown', {
          betId: bet.bet_id || 'unknown',
          userAddress: bet.user_address,
          resolutionType: 'refund',
          amount: bet.initial_amount_bet,
          transactionHash: `mock_unresolved_refund_${Date.now()}`,
          success: true,
        });
        return;
      }

      // Original implementation for production
      const refundBet = {
        ...bet,
        payout: bet.initial_amount_bet,
        house_fee: 0,
      };
      const refundIns = parseRefunds([refundBet]);

      const txResults = await processTransfers(
        this.connection,
        this.keypair,
        refundIns,
        'refund',
      );

      if (txResults[bet.user_address]) {
        this.state.markBetResolved(bet.bet_id || 'unknown', {
          betId: bet.bet_id || 'unknown',
          userAddress: bet.user_address,
          resolutionType: 'refund',
          amount: bet.initial_amount_bet,
          transactionHash: txResults[bet.user_address],
          success: true,
        });
      } else {
        throw new Error('Transaction failed');
      }
    } catch (error) {
      this.state.addUnresolvedBet(
        bet,
        'locked',
        `Unresolved refund failed: ${error}`,
      );
      throw error;
    }
  }

  // ===== BACKEND COMMUNICATION =====

  async sendResultsToBackend(
    type: 'refund' | 'payout',
    invalidMatch: boolean,
  ): Promise<void> {
    try {
      if (!this.state.bets || this.state.bets.length === 0) {
        await this.logger.warn(`No bets to send for ${type}`);
        return;
      }

      const bets = this.state.bets.map((bet) => ({
        betId: bet.bet_id || 'unknown',
        payout: bet.payout || 0, // Keep in SOL for backend
        txOut: bet.valid_hash || null,
        referrerRoyalty: bet.referrer_royalty || 0, // Keep in SOL for backend
      }));

      await this.oracleClient.sendMatchResults(type, invalidMatch, bets);
      await this.logger.info(
        `✅ ${
          type.charAt(0).toUpperCase() + type.slice(1)
        } data sent to backend (invalidMatch: ${invalidMatch})`,
      );
    } catch (error) {
      await this.logger.error(`Failed to send ${type} to backend: ${error}`);
    }
  }

  // ===== MAINTENANCE =====

  async performMaintenance(): Promise<void> {
    this.state.cleanupOldData();
  }

  // DISABLED: No more protection logic
  /*
  private hasBetProtection(): boolean {
    // Check if any bets were reduced due to security odds
    return (
      this.state.bets?.some(
        (bet) => bet.initial_amount_bet !== bet.amount_bet,
      ) || false
    )
  }

  private async processSecurityRefunds(): Promise<void> {
    if (!this.state.bets) return

    try {
      // Calculate refunds for users who had bets reduced
      const refundBets = this.state.bets
        .filter((bet) => bet.initial_amount_bet > bet.amount_bet)
        .map((bet) => ({
          ...bet,
          payout: bet.initial_amount_bet - bet.amount_bet, // Refund the difference
          house_fee: 0,
          referrer_royalty: 0,
        }))

      if (refundBets.length === 0) return

      // Execute partial refund transactions
      const txResults = await this.executeRefunds(refundBets)

      // Track refund transactions
      for (const bet of refundBets) {
        if (txResults[bet.user_address]) {
          await this.logger.info(
            `💸 Security refund: ${bet.user_address} → ${bet.payout?.toFixed(
              6,
            )} SOL`,
          )
        }
      }

      // Send partial refunds to backend (refund=true, invalidMatch=false)
      // Create temporary state with only refund bets for backend
      const originalBets = this.state.bets
      this.state.setBets(refundBets)
      await this.sendResultsToBackend('refund', false)
      this.state.setBets(originalBets) // Restore original bets

      await this.logger.info(
        '✅ Security odds refunds processed - match continues normally',
      )
    } catch (error) {
      await this.logger.error(`Failed to process security refunds: ${error}`)
      throw error
    }
  }
  */

  // ===== ERROR RECOVERY =====

  private async handleCriticalError(
    operation: string,
    error: any,
    context?: any,
  ): Promise<void> {
    await this.logger.error(`🚨 Critical error in ${operation}: ${error}`);

    this.state.addError(operation, String(error), context);
  }

  // ===== HEALTH MONITORING =====

  async performHealthCheck(): Promise<boolean> {
    try {
      // Check connection
      await this.connection.getSlot();

      // Check gate state
      const [gatePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('deposit_gate')],
        this.programId,
      );
      const gateAccount = await this.connection.getAccountInfo(gatePDA);

      if (!gateAccount) {
        await this.logger.warn('⚠️ Gate account not found');
        return false;
      }

      // Check backend connection
      const backendTest = await this.oracleClient.testConnection();
      if (!backendTest.success) {
        await this.logger.warn('⚠️ Backend connection failed');
        return false;
      }

      return true;
    } catch (error) {
      await this.logger.error(`❌ Health check failed: ${error}`);
      return false;
    }
  }
}
