import { Connection } from '@solana/web3.js';
import dotenv from 'dotenv';
import Fastify, { FastifyReply, FastifyRequest } from 'fastify';

import { BackendClient } from '@/api/backendClient';
import { Jackpot } from '@/jackpot/jackpot';
import { loadKeypairFromEnv } from '@/solana/wallet';
import { JackpotCheckRequest } from '@/types';
import { loadConfig } from '@/utils/config';

// Load environment variables
dotenv.config();

async function main() {
  const config = loadConfig();
  const logger = {
    info: (msg: string) => console.log(`[INFO] ${msg}`),
    error: (msg: string) => console.error(`[ERROR] ${msg}`),
    warn: (msg: string) => console.warn(`[WARN] ${msg}`),
  };

  // Initialize Solana connection
  const connection = new Connection(config.solana.rpcUrl, 'confirmed');
  const wallet = loadKeypairFromEnv();

  // Initialize jackpot
  const jackpot = new Jackpot(connection, wallet, config.jackpot.triggerChance);

  // Initialize backend client
  const backendClient = new BackendClient(config.backend);

  // Initialize Fastify
  const fastify = Fastify({
    logger: false,
  });

  // Health check endpoint
  fastify.get('/health', async () => {
    const balance = await jackpot.getBalance();
    return {
      status: 'ok',
      balance: balance,
      wallet: wallet.publicKey.toBase58(),
    };
  });

  // Main jackpot check endpoint
  fastify.post(
    '/api/check',
    async (request: FastifyRequest, reply: FastifyReply) => {
      console.log(`🎰 [Jackpot API] Received jackpot check request`);

      // Verify auth token
      const authHeader = request.headers.authorization;
      console.log(`🔐 [Jackpot API] Auth header present: ${!!authHeader}`);

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.log(`❌ [Jackpot API] Invalid auth header: ${authHeader}`);
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.substring(7);
      console.log(
        `🔑 [Jackpot API] Token received: ${token.substring(0, 10)}...`,
      );

      if (token !== config.backend.token) {
        console.log(`❌ [Jackpot API] Token mismatch`);
        return reply.status(401).send({ error: 'Invalid token' });
      }

      console.log(`✅ [Jackpot API] Auth successful`);

      // Parse request body
      const body = request.body as JackpotCheckRequest;
      console.log(`📦 [Jackpot API] Request body:`, {
        matchId: body.matchId,
        winner: body.winner,
        winnersCount: body.winners?.length || 0,
      });

      if (!body.matchId || !body.winner || !body.winners) {
        console.log(`❌ [Jackpot API] Invalid request body validation`);
        return reply.status(400).send({ error: 'Invalid request body' });
      }

      console.log(
        `✅ [Jackpot API] Request validation passed, calling processJackpot`,
      );

      try {
        // Process jackpot
        const result = await jackpot.processJackpot(body);

        // Send result to backend (fire-and-forget if not triggered)
        if (result.triggered) {
          backendClient.sendJackpotResult(result).catch((err) => {
            logger.error(`Failed to send result to backend: ${err}`);
          });
        }

        return reply.send(result);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.log(`❌ [Jackpot API] processJackpot failed: ${errorMessage}`);
        logger.error(`Jackpot processing failed: ${error}`);

        // 🔧 FIX : Ne pas renvoyer 500 si c'est juste un problème de solde insuffisant
        if (
          errorMessage.includes('insufficient lamports') ||
          errorMessage.includes('balance too low') ||
          errorMessage.includes('balance is 0') ||
          errorMessage.includes('insufficient funds for rent')
        ) {
          console.log(
            `🎰 [Jackpot API] Skipped due to insufficient balance: ${errorMessage}`,
          );
          logger.warn(
            `🎰 Jackpot skipped due to insufficient balance: ${errorMessage}`,
          );
          return reply.send({
            triggered: false,
            matchId: body.matchId,
            timestamp: Date.now(),
            reason: 'insufficient_balance',
          });
        }

        console.log(`💥 [Jackpot API] Returning 500 error: ${errorMessage}`);
        return reply.status(500).send({
          error: 'Internal server error',
          message: errorMessage,
        });
      }
    },
  );

  // Start server
  try {
    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    logger.info(`🎰 Jackpot worker started on port ${config.port}`);
    logger.info(`Wallet: ${wallet.publicKey.toBase58()}`);
    const balance = await jackpot.getBalance();
    logger.info(`Balance: ${balance} SOL`);
  } catch (error) {
    logger.error(`Failed to start server: ${error}`);
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down gracefully...');
    await fastify.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
