import dotenv from 'dotenv';
import { Connection } from '@solana/web3.js';
import Fastify, { FastifyRequest, FastifyReply } from 'fastify';

import { BackendClient } from '@/api/backendClient';
import { Jackpot } from '@/jackpot/jackpot';
import { loadKeypairFromEnv } from '@/solana/wallet';
import { loadConfig } from '@/utils/config';
import { JackpotCheckRequest } from '@/types';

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
  const jackpot = new Jackpot(
    connection,
    wallet,
    config.jackpot.triggerChance,
  );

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
      // Verify auth token
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.substring(7);
      if (token !== config.backend.token) {
        return reply.status(401).send({ error: 'Invalid token' });
      }

      // Parse request body
      const body = request.body as JackpotCheckRequest;
      if (!body.matchId || !body.winner || !body.winners) {
        return reply.status(400).send({ error: 'Invalid request body' });
      }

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
        logger.error(`Jackpot processing failed: ${error}`);
        return reply.status(500).send({
          error: 'Internal server error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    },
  );

  // Start server
  try {
    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    logger.info(
      `🎰 Jackpot worker started on port ${config.port}`,
    );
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

