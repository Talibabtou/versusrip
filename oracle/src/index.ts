import { Connection, PublicKey } from '@solana/web3.js';

import { OracleClient } from '@/api/oracleClient';
import { Oracle } from '@/oracle/oracle';
import { priorityFeeManager } from '@/solana/priorityFeeManager';
import { loadKeypairFromEnv } from '@/solana/wallet';
import { loadConfig } from '@/utils/config';
import { createConsoleLogger } from '@/utils/logger';
import { TwitchListener } from '@/utils/twitch';

/**
 * Match Context - Enhanced state management
 */
class MatchContext {
  public syncTime = false;
  public currentPhase: string | null = null;
  public sequenceQueue: Array<() => Promise<void>> = [];
  private isProcessingQueue = false;

  constructor(
    public oracle: Oracle,
    public logger: any,
  ) {}

  reset() {
    this.syncTime = false;
    this.currentPhase = null;
    this.sequenceQueue = [];
    this.isProcessingQueue = false;
  }

  // Add operation to queue for sequential processing
  async queueOperation(
    operation: () => Promise<void>,
    operationName: string,
  ): Promise<void> {
    await this.logger.info(
      `📋 [QUEUE] Adding ${operationName} to processing queue`,
    );

    return new Promise((resolve, reject) => {
      this.sequenceQueue.push(async () => {
        try {
          await this.logger.info(`🔄 [QUEUE] Processing ${operationName}`);
          await operation();
          await this.logger.info(`✅ [QUEUE] Completed ${operationName}`);
          resolve();
        } catch (error) {
          await this.logger.error(
            `❌ [QUEUE] Failed ${operationName}: ${error}`,
          );
          reject(error);
        }
      });

      this.processQueue(); // Trigger queue processing
    });
  }

  public async processQueue(): Promise<void> {
    // Make public
    if (this.isProcessingQueue || this.sequenceQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;
    await this.logger.info(
      `📊 [QUEUE] Starting queue processing (${this.sequenceQueue.length} items)`,
    );

    while (this.sequenceQueue.length > 0) {
      const operation = this.sequenceQueue.shift();
      if (operation) {
        try {
          await operation();
        } catch (error) {
          await this.logger.error(
            `❌ [QUEUE] Queue operation failed: ${error}`,
          );
          // Continue with next operation
        }
      }
    }

    this.isProcessingQueue = false;
    await this.logger.info(`📊 [QUEUE] Queue processing completed`);
  }
}

/**
 * MAIN PHASE HANDLER - Enhanced with proper sequencing
 */
async function handlePhase(text: string, context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  // 🔍 Enhanced text logging
  await logger.info(
    `📝 [RAW] Received Twitch message: "${text.replace(/\r?\n/g, ' ').slice(0, 100)}${text.length > 100 ? '...' : ''}"`,
  );
  await logger.info(
    `📍 [STATE] syncTime: ${context.syncTime}, currentPhase: ${context.currentPhase}`,
  );

  try {
    // 🟢 BETS OPEN PHASE
    if (text.includes('Bets are OPEN')) {
      // Ensure we complete any pending operations first
      while (context.sequenceQueue.length > 0) {
        await logger.info(
          `⏳ [PENDING] Waiting for ${context.sequenceQueue.length} pending operations...`,
        );
        await context.processQueue();
      }

      context.syncTime = true;
      await logger.info('🟢 === BETS OPEN PHASE ===');
      await logger.info(`⏰ [TIMING] System time: ${new Date().toISOString()}`);

      await handleBetsOpen(context);
      context.currentPhase = 'Bets are OPEN!';

      await logger.info('✅ Bets open phase completed');
    }

    // 🔒 BETS LOCKED PHASE
    else if (text.includes('Bets are locked') && context.syncTime) {
      await logger.info('🔒 === BETS LOCKED PHASE ===');
      await logger.info(`⏰ [TIMING] System time: ${new Date().toISOString()}`);

      await handleBetsLocked(context);
      context.currentPhase = 'Bets are locked';

      await logger.info('✅ Bets locked phase completed');
    }

    // 🏁 MATCH END PHASE
    else if (text.includes('wins!') && context.syncTime) {
      await logger.info('🏁 === MATCH END PHASE ===');
      await logger.info(`⏰ [TIMING] System time: ${new Date().toISOString()}`);

      await handleMatchEnd(text, context);
      context.currentPhase = 'wins!';

      await logger.info('✅ Match end phase completed');

      // Reset for next match only after all queued operations complete
      await logger.info(
        '🔄 [RESET] Waiting for all operations to complete before reset...',
      );
      while (context.sequenceQueue.length > 0) {
        await logger.info(
          `⏳ [RESET] Waiting for ${context.sequenceQueue.length} operations to complete...`,
        );
        await context.processQueue();
      }

      await logger.info('🔄 [RESET] Resetting context for next match');
      context.reset();
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    await logger.error(`❌ Phase handling failed: ${msg}`);
    await logger.error(
      `📊 [ERROR] Error stack: ${error instanceof Error ? error.stack : 'N/A'}`,
    );

    // Critical error - reset context to prevent stuck state
    await logger.warn('🚨 [RECOVERY] Resetting context due to critical error');
    context.reset();
    throw error;
  }
}

/**
 * BETS OPEN HANDLER - Enhanced with proper sequencing
 */
async function handleBetsOpen(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  await logger.info(`🚀 [BETS_OPEN] Starting bets open handler`);
  await logger.info(
    `🔍 [BETS_OPEN] Oracle state before reset: phase=${oracle['state'].currentPhase}`,
  );

  try {
    // Handle unresolved bets from previous match
    const unresolvedSummary = oracle.unresolvedBetsSummary;
    if (unresolvedSummary.count > 0) {
      await logger.warn(
        `🔄 Processing ${unresolvedSummary.count} unresolved bets from previous match (${unresolvedSummary.volume.toFixed(3)} SOL)`,
      );
      await oracle.processUnresolvedBets();
      await logger.info('✅ Unresolved bets processed successfully');
    }

    // ✅ Reset for new match and wait for completion
    await logger.info('🔄 [RESET] Calling oracle.resetForNewMatch()');
    await oracle.resetForNewMatch();
    await logger.info('✅ [RESET] oracle.resetForNewMatch() completed');

    // Open gate for new bets - ensure this completes before moving on
    await logger.info('🚪 [GATE] About to open gate');
    await oracle.openGate();
    await logger.info('🚪 Gate opened - ready for new bets');
  } catch (error) {
    await logger.error(`❌ [BETS_OPEN] Failed in bets open phase: ${error}`);
    await logger.error(
      `📊 [BETS_OPEN] Error details: ${error instanceof Error ? error.stack : 'N/A'}`,
    );
    throw error;
  }
}

/**
 * BETS LOCKED HANDLER - Enhanced with proper sequencing
 */
async function handleBetsLocked(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  await logger.info('🚀 [BETS_LOCKED] Starting bets locked handler');

  try {
    // Close gate - ensure this completes before processing bets
    await logger.info('🚪 [GATE] About to close gate');
    await oracle.closeGate();
    await logger.info('🚪 Gate closed - no more bets accepted');

    // Wait a bit for gate closure to propagate
    await new Promise((resolve) => setTimeout(resolve, 2500));

    // Process bets from blockchain
    await logger.info('🔍 [FETCH] About to process bets from blockchain');
    const betsProcessed = await oracle.processBets();

    if (betsProcessed === 0) {
      await logger.info('📭 No bets found in time window');
      return;
    }

    await logger.info(`📊 Processed ${betsProcessed} bets`);

    // Check if match is invalid
    if (oracle.isInvalidMatch) {
      await logger.warn('❌ Invalid match detected - proceeding with refunds');
      await handleInvalidMatch(context);
    } else {
      await logger.info('✅ Valid match - waiting for winner');
    }
  } catch (error) {
    await logger.error(
      `❌ [BETS_LOCKED] Failed in bets locked phase: ${error}`,
    );
    await logger.error(
      `📊 [BETS_LOCKED] Error details: ${error instanceof Error ? error.stack : 'N/A'}`,
    );
    throw error;
  }
}

/**
 * MATCH END HANDLER - Enhanced with proper sequencing
 */
async function handleMatchEnd(
  text: string,
  context: MatchContext,
): Promise<void> {
  const { oracle, logger } = context;

  await logger.info('🚀 [MATCH_END] Starting match end handler');
  await logger.info(`🔍 [MATCH_END] Winner text: "${text}"`);

  try {
    // Check if match was already marked as invalid
    if (oracle.isInvalidMatch) {
      await logger.warn(
        '❌ Match was already marked as invalid - skipping payout processing',
      );
      return;
    }

    // Determine winner
    const winner = determineWinner(text);
    if (!winner) {
      await logger.warn('❌ No winner determined - treating as invalid match');
      await handleInvalidMatch(context);
      return;
    }

    await logger.info(`🏆 Winner determined: ${winner.toUpperCase()} team`);

    // Check if we have bets to process
    const betCount = oracle.getCurrentBetCount();
    if (betCount === 0) {
      await logger.info('📭 No bets to process for payouts');
      return;
    }

    // Sequence payout operations properly
    await logger.info(
      '💰 [SEQUENCE] Starting payout sequence - waiting for completion',
    );

    // Process payouts for valid match - ensure this completes fully
    await logger.info('💰 About to process payouts');
    await oracle.processPayouts(winner);
    await logger.info(`💰 Processed payouts for ${betCount} bets`);

    // Wait for payout transactions to complete
    await logger.info(
      '⏳ [WAIT] Waiting for payout transactions to finalize...',
    );
    await new Promise((resolve) => setTimeout(resolve, 3000)); // Allow time for blockchain finalization

    // Send results to backend - ensure this completes
    await logger.info('📡 About to send results to backend');
    await oracle.sendResultsToBackend('payout', false);
    await logger.info('📡 Payout data sent to backend');

    await logger.info(
      '✅ [MATCH_END] Match end handler completed successfully',
    );
  } catch (error) {
    await logger.error(`❌ [MATCH_END] Failed in match end phase: ${error}`);
    await logger.error(
      `📊 [MATCH_END] Error details: ${error instanceof Error ? error.stack : 'N/A'}`,
    );
    throw error;
  }
}

/**
 * INVALID MATCH HANDLER - Enhanced with proper sequencing
 */
async function handleInvalidMatch(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  await logger.info('🚀 [INVALID_MATCH] Starting invalid match handler');

  try {
    await logger.info('🚫 === INVALID MATCH - REFUND MODE ===');

    const betCount = oracle.getCurrentBetCount();
    if (betCount === 0) {
      await logger.info('📭 No bets to refund');
      return;
    }

    // Sequence refund operations properly
    await logger.info(
      '💸 [SEQUENCE] Starting refund sequence - waiting for completion',
    );

    // Process refunds - ensure this completes fully
    await logger.info('💰 About to process refunds');
    await oracle.processRefunds();
    await logger.info(`💸 Processed refunds for ${betCount} bets`);

    // Wait for refund transactions to complete
    await logger.info(
      '⏳ [WAIT] Waiting for refund transactions to finalize...',
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Send refund data to backend - ensure this completes
    await logger.info('📡 About to send refund data to backend');
    await oracle.sendResultsToBackend('refund', true);
    await logger.info('📡 Refund data sent to backend');

    await logger.info('✅ [INVALID_MATCH] Invalid match handled successfully');
  } catch (error) {
    await logger.error(
      `❌ [INVALID_MATCH] Failed in invalid match handling: ${error}`,
    );
    await logger.error(
      `📊 [INVALID_MATCH] Error details: ${error instanceof Error ? error.stack : 'N/A'}`,
    );
    throw error;
  }
}

/**
 * WINNER DETERMINATION - Extract winner from match end text
 */
function determineWinner(text: string): 'red' | 'blue' | null {
  if (text.includes('Team Red')) return 'red';
  if (text.includes('Team Blue')) return 'blue';
  return null;
}

/**
 * MAIN FUNCTION - Simplified initialization
 */
async function main() {
  const config = loadConfig();
  const logger = createConsoleLogger();

  const connection = new Connection(config.rpcUrl, 'confirmed');
  const keypair = loadKeypairFromEnv();
  const programId = new PublicKey(config.depositGateProgramId);

  // Initialize priority fee manager
  priorityFeeManager.initialize(connection, config.depositGateProgramId);

  const oracleClient = new OracleClient({
    baseUrl: config.backend.url,
    internalToken: config.backend.internalToken,
  });

  await logger.config(config);

  // Initialize Oracle
  const oracle = new Oracle(
    connection,
    keypair,
    programId,
    config,
    logger,
    oracleClient,
  );

  // Create match context
  const matchContext = new MatchContext(oracle, logger);

  // Connect to Twitch and listen for phase changes
  const twitch = new TwitchListener(
    config.twitch.wsUrl,
    config.twitch.channel,
    config.twitch.targetUserId,
    config.twitch.targetRoomId,
    (text: string) => handlePhase(text, matchContext),
  );

  await twitch.start();
  await logger.info('🚀 Oracle started and listening for Twitch messages');

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\n🛑 Shutting down Oracle...');
    twitch.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Start the Oracle
main().catch((e) => {
  console.error('💥 Oracle crashed:', e);
  process.exit(1);
});
