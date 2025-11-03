import { Connection, PublicKey } from '@solana/web3.js';

import { OracleClient } from '@/api/oracleClient';
import { Oracle } from '@/oracle/oracle';
import { priorityFeeManager } from '@/solana/priorityFeeManager';
import { loadKeypairFromEnv } from '@/solana/wallet';
import { loadConfig } from '@/utils/config';
import { createConsoleLogger, Logger } from '@/utils/logger';
import { TwitchListener } from '@/utils/twitch';

/**
 * Match Context - Manages match lifecycle state and sequential operation queue
 */
class MatchContext {
  public syncTime = false;
  public currentPhase: string | null = null;
  public sequenceQueue: Array<() => Promise<void>> = [];
  private isProcessingQueue = false;

  /**
   * Creates match context
   * @param oracle - Oracle instance
   * @param logger - Logger instance
   */
  constructor(
    public oracle: Oracle,
    public logger: Logger,
  ) {}

  /**
   * Resets context state for new match
   */
  reset() {
    this.syncTime = false;
    this.currentPhase = null;
    this.sequenceQueue = [];
    this.isProcessingQueue = false;
  }

  /**
   * Queues an operation for sequential processing
   * @param operation - Async operation to queue
   * @param operationName - Name for error logging
   */
  async queueOperation(
    operation: () => Promise<void>,
    operationName: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.sequenceQueue.push(async () => {
        try {
          await operation();
          resolve();
        } catch (error) {
          await this.logger.error(
            `Queue operation '${operationName}' failed: ${error}`,
          );
          reject(error);
        }
      });

      this.processQueue();
    });
  }

  /**
   * Processes queued operations sequentially
   */
  public async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.sequenceQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.sequenceQueue.length > 0) {
      const operation = this.sequenceQueue.shift();
      if (operation) {
        try {
          await operation();
        } catch (error) {
          await this.logger.error(`Queue operation failed: ${error}`);
        }
      }
    }

    this.isProcessingQueue = false;
  }
}

/**
 * Main phase handler - processes Twitch messages and triggers match lifecycle phases
 */
async function handlePhase(text: string, context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  try {
    if (text.includes('Bets are OPEN')) {
      // Protection: If previous match never completed, refund bets before starting new match
      if (context.syncTime && context.currentPhase === 'Bets are locked') {
        const betCount = oracle.getCurrentBetCount();
        if (betCount > 0) {
          await logger.warn(
            `Previous match incomplete (${betCount} bets) - refunding before new match`,
          );

          try {
            await oracle.processRefunds();
            await oracle.sendResultsToBackend('refund', true);
          } catch (refundError) {
            await logger.error(
              `Failed to refund incomplete match: ${refundError}`,
            );
            // Mark bets as unresolved for retry
            const currentBets = oracle['state'].bets || [];
            for (const bet of currentBets) {
              oracle['state'].addUnresolvedBet(
                bet,
                'locked',
                'Match never completed - refund failed',
              );
            }
          }
        }
      }

      while (context.sequenceQueue.length > 0) {
        await context.processQueue();
      }

      context.syncTime = true;
      await logger.info('🟢 BETS OPEN');
      await handleBetsOpen(context);
      context.currentPhase = 'Bets are OPEN!';
    } else if (text.includes('Bets are locked') && context.syncTime) {
      if (context.currentPhase === 'Bets are locked') {
        return; // Duplicate message
      }

      await logger.info('🔒 BETS LOCKED');
      await handleBetsLocked(context);
      context.currentPhase = 'Bets are locked';
    } else if (text.includes('wins!') && context.syncTime) {
      if (context.currentPhase === 'wins!') {
        return; // Duplicate message
      }

      await logger.info('🏁 MATCH END');
      await handleMatchEnd(text, context);
      context.currentPhase = 'wins!';

      while (context.sequenceQueue.length > 0) {
        await context.processQueue();
      }

      // Clear bets after successful match completion (payouts already sent)
      if (oracle.getCurrentBetCount() > 0) {
        await oracle['state'].resetForNewMatch();
      }

      context.reset();
    }
  } catch (error) {
    await logger.error(`Phase handling failed: ${error}`);
    context.reset();
    throw error;
  }
}

/**
 * Handles bets open phase: processes unresolved bets, resets state, opens gate
 */
async function handleBetsOpen(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  try {
    const currentBetCount = oracle.getCurrentBetCount();
    const unresolvedSummary = oracle.unresolvedBetsSummary;

    // Protection: Only refund if coming from 'Bets are locked' phase (incomplete match)
    // After successful match ('wins!' phase), bets were already paid out and cleared
    // Check if bets are already processed (have valid_hash)
    const currentBets = oracle['state'].bets || [];
    const alreadyProcessed = currentBets.every(
      (bet) =>
        bet.valid_hash || (bet.payout === 0 && bet.initial_amount_bet === 0),
    );

    // Only refund if:
    // 1. Coming from 'Bets are locked' phase (incomplete match)
    // 2. Bets haven't been processed yet (no valid_hash)
    // 3. Not already in unresolved bets list
    if (
      currentBetCount > 0 &&
      context.currentPhase === 'Bets are locked' &&
      !alreadyProcessed &&
      unresolvedSummary.count === 0
    ) {
      await logger.warn(
        `Refunding ${currentBetCount} bets from incomplete match`,
      );

      for (const bet of currentBets) {
        oracle['state'].addUnresolvedBet(
          bet,
          'locked',
          'Match never completed - no winner received',
        );
      }

      await oracle.processRefunds();
    }

    // Process unresolved bets from previous matches (only those not yet resolved)
    // Filter out bets that already have valid_hash (already successfully processed)
    if (unresolvedSummary.count > 0) {
      await logger.info(
        `Processing ${unresolvedSummary.count} unresolved bets (${unresolvedSummary.volume.toFixed(3)} SOL)`,
      );
      await oracle.processUnresolvedBets();
    }

    await oracle.resetForNewMatch();
    await oracle.openGate();
  } catch (error) {
    await logger.error(`Bets open phase failed: ${error}`);
    throw error;
  }
}

/**
 * Handles bets locked phase: closes gate, fetches bets from blockchain, validates match
 */
async function handleBetsLocked(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  try {
    await oracle.closeGate();
    await new Promise((resolve) => setTimeout(resolve, 5000)); // Allow gate closure to propagate

    const betsProcessed = await oracle.processBets();

    if (betsProcessed === 0) {
      return;
    }

    await logger.info(`Processed ${betsProcessed} bets`);

    if (oracle.isInvalidMatch) {
      await logger.warn('Invalid match - refunding bets');
      await handleInvalidMatch(context);
    }
  } catch (error) {
    await logger.error(`Bets locked phase failed: ${error}`);
    throw error;
  }
}

/**
 * Handles match end phase: determines winner, processes payouts, sends results to backend
 */
async function handleMatchEnd(
  text: string,
  context: MatchContext,
): Promise<void> {
  const { oracle, logger } = context;

  try {
    if (oracle.isInvalidMatch) {
      return; // Already handled in locked phase
    }

    const winner = determineWinner(text);
    if (!winner) {
      await logger.warn('No winner determined - treating as invalid match');
      await handleInvalidMatch(context);
      return;
    }

    const betCount = oracle.getCurrentBetCount();
    if (betCount === 0) {
      return;
    }

    await logger.info(
      `Winner: ${winner.toUpperCase()} team (${betCount} bets)`,
    );

    await oracle.processPayouts(winner);
    await new Promise((resolve) => setTimeout(resolve, 3000)); // Allow transactions to finalize
    await oracle.sendResultsToBackend('payout', false);
  } catch (error) {
    await logger.error(`Match end phase failed: ${error}`);
    throw error;
  }
}

/**
 * Handles invalid match: refunds all bets and sends results to backend
 */
async function handleInvalidMatch(context: MatchContext): Promise<void> {
  const { oracle, logger } = context;

  try {
    const betCount = oracle.getCurrentBetCount();
    if (betCount === 0) {
      return;
    }

    await logger.info(`Refunding ${betCount} bets (invalid match)`);
    await oracle.processRefunds();
    await new Promise((resolve) => setTimeout(resolve, 2000)); // Allow transactions to finalize
    await oracle.sendResultsToBackend('refund', true);
  } catch (error) {
    await logger.error(`Invalid match handling failed: ${error}`);
    throw error;
  }
}

/**
 * Extracts winner team from match end message
 */
function determineWinner(text: string): 'red' | 'blue' | null {
  if (text.includes('Team Red')) return 'red';
  if (text.includes('Team Blue')) return 'blue';
  return null;
}

/**
 * Main initialization: sets up Oracle, connects to Twitch, starts listening for match phases
 */
async function main() {
  const config = loadConfig();
  const logger = createConsoleLogger();

  const connection = new Connection(config.rpcUrl, 'confirmed');
  const keypair = loadKeypairFromEnv();
  const programId = new PublicKey(config.depositGateProgramId);

  priorityFeeManager.initialize(connection, config.depositGateProgramId);

  const oracleClient = new OracleClient({
    baseUrl: config.backend.url,
    internalToken: config.backend.internalToken,
  });

  await logger.config(config);

  const oracle = new Oracle(
    connection,
    keypair,
    programId,
    config,
    logger,
    oracleClient,
  );

  const matchContext = new MatchContext(oracle, logger);

  const twitch = new TwitchListener(
    config.twitch.wsUrl,
    config.twitch.channel,
    config.twitch.targetUserId,
    config.twitch.targetRoomId,
    (text: string) => handlePhase(text, matchContext),
  );

  await twitch.start();
  await logger.info('Oracle started');

  const shutdown = async () => {
    twitch.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error('Oracle crashed:', e);
  process.exit(1);
});
