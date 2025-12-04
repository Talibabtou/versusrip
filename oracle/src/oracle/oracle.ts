import { Connection, Keypair, PublicKey } from '@solana/web3.js';

import { OracleClient } from '@/api/oracleClient';
import { getCurrentSlot } from '@/solana/blocks';
import { fetchTransactionsWithinBlocks } from '@/solana/fetcher';
import { setGateState } from '@/solana/gate';
import { parsePayouts, parseRefunds, processTransfers } from '@/solana/sender';
import { ComputedBet, OracleConfig, RawBet } from '@/types';
import { Logger } from '@/utils/logger';

import { computeBets, computePayoutsWithValidation } from './compute';
import { OracleState } from './state';

/**
 * Oracle - Core betting operations and blockchain interactions
 * Manages match lifecycle: gate control, bet processing, payouts/refunds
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
    this.isDevelopmentMode =
      process.env.DEV_MODE === 'true' || process.env.DRY_RUN === 'true';

    if (this.isDevelopmentMode) {
      this.logger.info('Development mode - no real transactions');
    }
  }

  // ===== STATE MANAGEMENT =====

  /**
   * Resets Oracle state for a new match while preserving unresolved bets
   */
  async resetForNewMatch(): Promise<void> {
    this.state.resetForNewMatch();
    this.state.setCurrentPhase('open');

    const openSlot = await getCurrentSlot(this.connection);
    if (openSlot) {
      this.state.setBlockSlot(0, openSlot);
    }
  }

  /**
   * Checks if current match is invalid (only one team has bets)
   */
  get isInvalidMatch(): boolean {
    return this.state.invalid;
  }

  /**
   * Gets count of bets in current match
   */
  getCurrentBetCount(): number {
    return this.state.bets?.length || 0;
  }

  /**
   * Gets summary of unresolved bets from previous matches
   */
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

  /**
   * Opens betting gate on Solana to allow new bets
   */
  async openGate(): Promise<void> {
    if (this.isDevelopmentMode) {
      return;
    }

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
      await this.logger.info(`Gate opened: ${txHash}`);
    } catch (error) {
      await this.handleCriticalError('gate_open', error);
      await this.logger.error(`Failed to open gate: ${error}`);
    }
  }

  /**
   * Closes betting gate on Solana to stop accepting bets
   */
  async closeGate(): Promise<void> {
    if (this.isDevelopmentMode) {
      return;
    }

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
      await this.logger.info(`Gate closed: ${txHash}`);
    } catch (error) {
      await this.handleCriticalError('gate_close', error);
      await this.logger.error(`Failed to close gate: ${error}`);
    }
  }

  /**
   * Handles gate operation failures with emergency recovery
   * @param operation - Type of gate operation that failed
   * @param error - Error that occurred
   */
  private async handleGateFailure(
    operation: 'open' | 'close',
    error: unknown,
  ): Promise<void> {
    await this.logger.error(`Critical: Failed to ${operation} gate: ${error}`);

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

      await this.logger.info(`Emergency gate ${operation}: ${txHash}`);
      this.state.setTransactionHash(
        operation === 'open' ? 'gateOpen' : 'gateClose',
        txHash,
      );
    } catch (recoveryError) {
      await this.logger.error(`Emergency recovery failed: ${recoveryError}`);
      throw recoveryError;
    }
  }

  // ===== BET PROCESSING =====

  /**
   * Fetches and processes bets from blockchain between open and close slots
   * @returns Number of bets processed
   */
  async processBets(): Promise<number> {
    const openSlot = this.state.blockSlots[0];
    const closeSlot = ((await getCurrentSlot(this.connection)) || 0) + 50;
    this.state.setBlockSlot(1, closeSlot);

    if (!openSlot || !closeSlot) {
      await this.logger.error(
        `Missing block slots: open=${openSlot}, close=${closeSlot}`,
      );
      return 0;
    }

    try {
      const raw = await fetchTransactionsWithinBlocks(
        this.connection,
        this.keypair,
        openSlot,
        closeSlot,
        this.programId,
      );

      if (raw.length === 0) {
        this.state.setBets([]);
        this.state.setInvalid(false);
        return 0;
      }

      // Log raw bets by team for debugging
      const rawRed = raw.filter((b) => b.team === 'red');
      const rawBlue = raw.filter((b) => b.team === 'blue');
      await this.logger.info(
        `📝 Found ${raw.length} raw transactions (🔴 ${rawRed.length} red, 🔵 ${rawBlue.length} blue)`,
      );

      // Deduplicate bets by transaction signature (each transaction is unique)
      const uniqueBets = new Map<string, RawBet>();
      for (const bet of raw) {
        const key = bet.tx_signature;
        if (!uniqueBets.has(key)) {
          uniqueBets.set(key, bet);
        } else {
          await this.logger.warn(
            `Duplicate transaction detected: ${key} (user: ${bet.user_address}, team: ${bet.team})`,
          );
        }
      }

      const deduplicatedRaw = Array.from(uniqueBets.values());
      const deduplicatedRed = deduplicatedRaw.filter((b) => b.team === 'red');
      const deduplicatedBlue = deduplicatedRaw.filter((b) => b.team === 'blue');

      if (deduplicatedRaw.length !== raw.length) {
        await this.logger.warn(
          `Deduplicated ${raw.length} → ${deduplicatedRaw.length} bets (🔴 ${rawRed.length}→${deduplicatedRed.length} red, 🔵 ${rawBlue.length}→${deduplicatedBlue.length} blue)`,
        );
      }

      const computed = deduplicatedRaw.map((r) => ({
        ...r,
        amount_bet: r.initial_amount_bet,
      }));

      // Check if only auto-bettor has bets (refund case, no fees)
      const autoBettorWallet = this.config.autoBettorWallet;
      const isOnlyAutoBettor =
        autoBettorWallet &&
        deduplicatedRaw.length > 0 &&
        deduplicatedRaw.every((bet) => bet.user_address === autoBettorWallet);

      // Compute bets (handles both teams check)
      const [processed, isInvalidFromCompute] = computeBets(computed);

      // Override invalid flag if only auto-bettor bets exist
      const isInvalid = isOnlyAutoBettor || isInvalidFromCompute;

      if (isOnlyAutoBettor) {
        await this.logger.info(
          `🤖 Only auto-bettor bets detected - treating as refund case (no fees)`,
        );
      }

      // Validation: ensure no bets were lost during computation
      if (processed.length !== deduplicatedRaw.length) {
        await this.logger.error(
          `❌ Bet count mismatch: ${deduplicatedRaw.length} raw → ${processed.length} processed`,
        );
        const redCount = processed.filter((b) => b.team === 'red').length;
        const blueCount = processed.filter((b) => b.team === 'blue').length;
        await this.logger.error(
          `Processed: ${redCount} red, ${blueCount} blue (Expected: ${deduplicatedRed.length} red, ${deduplicatedBlue.length} blue)`,
        );
      }

      this.state.setBets(processed);
      this.state.setInvalid(isInvalid);

      await this.logger.stateTable(this.state, 'fetch');

      return processed.length;
    } catch (error) {
      await this.logger.error(`Failed to process bets: ${error}`);
      throw error;
    }
  }

  // ===== PAYOUT PROCESSING =====

  /**
   * Processes payouts for winning team bets
   * @param winner - Team that won the match
   */
  async processPayouts(winner: 'red' | 'blue'): Promise<void> {
    if (!this.state.bets) {
      throw new Error('No bets to process for payouts');
    }

    try {
      const { bets: finalized, validation: payoutValidation } =
        computePayoutsWithValidation(
          this.state.bets,
          winner,
          this.state.invalid,
        );

      this.state.setPayoutValidation(payoutValidation);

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

      const txResults = await this.executePayouts(finalized);

      // Track transaction hashes and mark failed payouts as unresolved
      for (const bet of finalized) {
        if (bet.payout && bet.payout > 0 && txResults[bet.user_address]) {
          bet.valid_hash = txResults[bet.user_address];
          this.state.setTransactionHash(
            'payouts',
            txResults[bet.user_address],
            bet.user_address,
          );
          // Clear any unresolved bets for this user (already resolved)
          this.state.markBetResolved(bet.bet_id || bet.tx_signature, {
            betId: bet.bet_id || bet.tx_signature,
            userAddress: bet.user_address,
            resolutionType: 'payout',
            amount: bet.payout,
            transactionHash: txResults[bet.user_address],
            success: true,
          });
        } else if (bet.payout && bet.payout > 0) {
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

  /**
   * Processes refunds for all bets (invalid match scenario)
   */
  async processRefunds(): Promise<void> {
    if (!this.state.bets) {
      throw new Error('No bets to refund');
    }

    try {
      const refundBets = this.state.bets.map((bet) => ({
        ...bet,
        payout: bet.initial_amount_bet,
        house_fee: 0,
      }));

      const txResults = await this.executeRefunds(refundBets);

      // Track transaction hashes and mark failed refunds as unresolved
      for (const bet of refundBets) {
        if (txResults[bet.user_address]) {
          bet.valid_hash = txResults[bet.user_address];
          this.state.setTransactionHash(
            'refunds',
            txResults[bet.user_address],
            bet.user_address,
          );
          // Clear any unresolved bets for this user (already resolved)
          this.state.markBetResolved(bet.bet_id || bet.tx_signature, {
            betId: bet.bet_id || bet.tx_signature,
            userAddress: bet.user_address,
            resolutionType: 'refund',
            amount: bet.initial_amount_bet,
            transactionHash: txResults[bet.user_address],
            success: true,
          });
        } else {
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

  /**
   * Executes payout transactions on Solana
   * @param bets - Bets to payout
   * @returns Map of user address to transaction signature
   */
  private async executePayouts(
    bets: ComputedBet[],
  ): Promise<Record<string, string>> {
    if (this.isDevelopmentMode) {
      const mockResults: Record<string, string> = {};
      bets.forEach((bet, index) => {
        mockResults[bet.user_address] = `mock_payout_tx_${Date.now()}_${index}`;
      });
      return mockResults;
    }

    const payoutIns = parsePayouts(
      bets,
      this.config.houseWallet,
      this.config.jackpotWallet,
      this.config.priorityFeeLamports,
    );
    return await processTransfers(
      this.connection,
      this.keypair,
      payoutIns,
      'payout',
    );
  }

  /**
   * Executes refund transactions on Solana
   * @param bets - Bets to refund
   * @returns Map of user address to transaction signature
   */
  private async executeRefunds(
    bets: ComputedBet[],
  ): Promise<Record<string, string>> {
    if (this.isDevelopmentMode) {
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

  /**
   * Processes unresolved bets from previous matches by priority
   * Batches all unresolved bets together in single transaction
   * Skips bets that were already successfully resolved in current match
   */
  async processUnresolvedBets(): Promise<void> {
    if (!this.state.hasUnresolvedBets()) return;

    // Get all bet resolutions from current match to avoid reprocessing
    // Check both current bets (if match not reset yet) and bet resolutions
    const resolvedUserAddresses = new Set<string>();
    const currentBets = this.state.bets || [];
    for (const bet of currentBets) {
      if (bet.valid_hash) {
        resolvedUserAddresses.add(bet.user_address);
      }
    }
    // Also check bet resolutions (after resetForNewMatch, currentBets is cleared)
    const recentResolutions = this.state.betResolutions.filter(
      (r) => r.success && Date.now() - r.timestamp.getTime() < 60000, // Within last minute
    );
    for (const resolution of recentResolutions) {
      resolvedUserAddresses.add(resolution.userAddress);
    }

    // Process by priority: wins > locked > open
    const winsBets = this.state.getUnresolvedBetsForPhase('wins');
    const lockedBets = this.state.getUnresolvedBetsForPhase('locked');
    const openBets = this.state.getUnresolvedBetsForPhase('open');

    // Filter out bets that were already resolved in current match
    // Track original phase for each bet
    const winsToProcess = winsBets
      .filter((ub) => !resolvedUserAddresses.has(ub.bet.user_address))
      .map((ub) => ({ bet: ub.bet, phase: 'wins' as const }));
    const lockedToProcess = lockedBets
      .filter((ub) => !resolvedUserAddresses.has(ub.bet.user_address))
      .map((ub) => ({ bet: ub.bet, phase: 'locked' as const }));
    const openToProcess = openBets
      .filter((ub) => !resolvedUserAddresses.has(ub.bet.user_address))
      .map((ub) => ({ bet: ub.bet, phase: 'locked' as const })); // Open bets treated as locked

    const totalToProcess =
      winsToProcess.length + lockedToProcess.length + openToProcess.length;
    const skipped =
      winsBets.length + lockedBets.length + openBets.length - totalToProcess;

    if (skipped > 0) {
      await this.logger.info(
        `Skipped ${skipped} unresolved bets (already resolved in current match)`,
      );
    }

    if (totalToProcess === 0) {
      return;
    }

    // Batch process all unresolved bets together
    // All bets: refund (wins = failed payouts fallback, locked/open = invalid/incomplete)
    const allRefundBetsWithPhase = [
      ...winsToProcess,
      ...lockedToProcess,
      ...openToProcess,
    ];

    try {
      const allRefundBets = allRefundBetsWithPhase.map(({ bet }) => ({
        ...bet,
        payout: bet.initial_amount_bet,
        house_fee: 0,
      }));

      if (this.isDevelopmentMode) {
        // Mark all as resolved in dev mode
        for (const { bet } of allRefundBetsWithPhase) {
          this.state.markBetResolved(bet.bet_id || bet.tx_signature, {
            betId: bet.bet_id || bet.tx_signature,
            userAddress: bet.user_address,
            resolutionType: 'refund',
            amount: bet.initial_amount_bet,
            transactionHash: `mock_unresolved_batch_${Date.now()}`,
            success: true,
          });
        }
        return;
      }

      // Batch all refunds in single transaction
      const refundIns = parseRefunds(allRefundBets);
      const txResults = await processTransfers(
        this.connection,
        this.keypair,
        refundIns,
        'refund',
      );

      // Mark resolved bets and track failures
      let successCount = 0;
      for (let i = 0; i < allRefundBets.length; i++) {
        const bet = allRefundBets[i];
        const { phase } = allRefundBetsWithPhase[i];

        if (txResults[bet.user_address]) {
          this.state.markBetResolved(bet.bet_id || bet.tx_signature, {
            betId: bet.bet_id || bet.tx_signature,
            userAddress: bet.user_address,
            resolutionType: 'refund',
            amount: bet.initial_amount_bet,
            transactionHash: txResults[bet.user_address],
            success: true,
          });
          successCount++;
        } else {
          // Keep as unresolved for retry with original phase
          this.state.addUnresolvedBet(
            bet,
            phase,
            'Unresolved batch refund failed',
          );
        }
      }

      if (successCount < totalToProcess) {
        await this.logger.warn(
          `Processed ${successCount}/${totalToProcess} unresolved bets in batch`,
        );
      } else {
        await this.logger.info(
          `Successfully processed ${successCount} unresolved bets in batch`,
        );
      }
    } catch (error) {
      await this.logger.error(
        `Failed to process unresolved bets batch: ${error}`,
      );
      // Re-add all bets as unresolved for retry with original phase
      for (const { bet, phase } of allRefundBetsWithPhase) {
        this.state.addUnresolvedBet(
          bet,
          phase,
          `Batch processing failed: ${error}`,
        );
      }
    }
  }

  // ===== BACKEND COMMUNICATION =====

  /**
   * Sends match results to backend API
   * @param type - Type of result: 'refund' or 'payout'
   * @param invalidMatch - Whether the match was invalid
   */
  async sendResultsToBackend(
    type: 'refund' | 'payout',
    invalidMatch: boolean,
  ): Promise<void> {
    try {
      if (!this.state.bets || this.state.bets.length === 0) {
        return;
      }

      const bets = this.state.bets.map((bet) => ({
        betId: bet.bet_id || 'unknown',
        payout: bet.payout || 0,
        txOut: bet.valid_hash || null,
        referrerRoyalty: bet.referrer_royalty || 0,
      }));

      await this.oracleClient.sendMatchResults(type, invalidMatch, bets);
    } catch (error) {
      await this.logger.error(`Failed to send ${type} to backend: ${error}`);
    }
  }

  // ===== MAINTENANCE =====

  /**
   * Performs maintenance tasks (cleanup old data)
   */
  async performMaintenance(): Promise<void> {
    this.state.cleanupOldData();
  }

  // ===== ERROR RECOVERY =====

  /**
   * Handles critical errors and logs them to state
   * @param operation - Operation that failed
   * @param error - Error that occurred
   * @param context - Optional context data
   */
  private async handleCriticalError(
    operation: string,
    error: unknown,
    context?: unknown,
  ): Promise<void> {
    await this.logger.error(`Critical error in ${operation}: ${error}`);
    this.state.addError(operation, String(error), context);
  }

  // ===== HEALTH MONITORING =====

  /**
   * Performs health check: connection, gate account, backend
   * @returns true if all checks pass
   */
  async performHealthCheck(): Promise<boolean> {
    try {
      await this.connection.getSlot();

      const [gatePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('deposit_gate')],
        this.programId,
      );
      const gateAccount = await this.connection.getAccountInfo(gatePDA);

      if (!gateAccount) {
        await this.logger.warn('Gate account not found');
        return false;
      }

      const backendTest = await this.oracleClient.testConnection();
      if (!backendTest.success) {
        await this.logger.warn('Backend connection failed');
        return false;
      }

      return true;
    } catch (error) {
      await this.logger.error(`Health check failed: ${error}`);
      return false;
    }
  }
}
