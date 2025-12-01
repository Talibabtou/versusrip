import 'dotenv/config';

import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';

import { checkDatabaseConnection } from './config/database';
import achievementsRoutes from './routes/achievements';
import { betsRoutes } from './routes/bets';
import { chatRoutes } from './routes/chat';
import { eventsRoutes } from './routes/events';
import { fightersRoutes } from './routes/fighters';
import { matchesRoutes } from './routes/matches';
import { oracleRoutes } from './routes/oracle';
import referralRoutes from './routes/referral';
import { statsRoutes } from './routes/stats';
import { usersRoutes } from './routes/users';

// Create Fastify instance
const fastify = Fastify({
  logger: {
    level: 'warn', // Seulement les logs warn, error et fatal
    serializers: {
      req: (req) => ({
        method: req.method,
        url: req.url,
        // Pas de remoteAddress pour la sécurité
      }),
    },
  },
});

// Setup and start server
const start = async () => {
  try {
    // Test database connection first
    console.log('🔍 Testing database connection...');
    const dbConnected = await checkDatabaseConnection();
    if (!dbConnected) {
      throw new Error('Failed to connect to database');
    }

    // Register CORS
    await fastify.register(cors, {
      origin: [
        process.env.CORS_ORIGIN || 'http://localhost:3000',
        process.env.FRONTEND_URL || 'http://localhost:3000',
        'http://localhost:3000', // Next.js frontend
        'http://127.0.0.1:3000', // Alternative localhost
        'https://versus.rip', // Production domain
      ],
      credentials: true,
    });

    // 🛡️ SECURITY HEADERS : Protection contre XSS, clickjacking, etc.
    fastify.addHook('onSend', async (request, reply, payload) => {
      // ⚠️ IMPORTANT : Ne pas appliquer les headers de sécurité aux routes SSE et Oracle
      if (
        request.url.startsWith('/api/events') ||
        request.url.startsWith('/internal/oracle')
      ) {
        return payload;
      }

      // Headers de sécurité essentiels
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('X-Frame-Options', 'DENY');
      reply.header('X-XSS-Protection', '1; mode=block');
      reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
      reply.header(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()',
      );

      // HSTS pour HTTPS (en production)
      if (process.env.NODE_ENV === 'production') {
        reply.header(
          'Strict-Transport-Security',
          'max-age=31536000; includeSubDomains; preload',
        );
      }

      return payload;
    });

    // 🛡️ RATE LIMITING : Protection contre DDoS
    // Hook pour exclure les routes SSE et Oracle du rate limiting
    fastify.addHook('onRequest', async (request, reply) => {
      // Exclure les routes SSE et Oracle du rate limiting
      if (
        request.url.startsWith('/api/events') ||
        request.url.startsWith('/internal/oracle')
      ) {
        return; // Skip rate limiting pour SSE et Oracle
      }
    });

    await fastify.register(rateLimit, {
      max: 300, // 300 requêtes par fenêtre (augmenté pour éviter les 429)
      timeWindow: '1 minute', // Fenêtre de 1 minute
      errorResponseBuilder: (request: any, context: any) => ({
        statusCode: 429,
        error: 'Too Many Requests',
        message: `Rate limit exceeded, retry in ${Math.round(
          context.after / 1000,
        )} seconds`,
        retryAfter: Math.round(context.after / 1000),
      }),
      // Identifier par IP
      keyGenerator: (request: any) => {
        return request.ip;
      },
    });

    // Register routes
    await fastify.register(eventsRoutes, { prefix: '/api' });
    await fastify.register(fightersRoutes, { prefix: '/api' });
    await fastify.register(matchesRoutes, { prefix: '/api' });
    await fastify.register(statsRoutes, { prefix: '/api' });
    await fastify.register(usersRoutes, { prefix: '/api' });
    await fastify.register(betsRoutes, { prefix: '/api' });
    await fastify.register(achievementsRoutes, { prefix: '/api' });
    await fastify.register(oracleRoutes, { prefix: '/api' });
    await fastify.register(referralRoutes, { prefix: '/api/referral' });
    await fastify.register(chatRoutes, { prefix: '/api' });

    // Root endpoint
    fastify.get('/', async (request, reply) => {
      return {
        message: 'Versus Backend API',
        version: '1.0.0',
        endpoints: {
          sse: '/api/events',
          stats: '/api/stats',
          health: '/api/health',
          internal: '/api/internal/events/phase',
          oracleHTTP: '/api/internal/oracle/events',
          referral: {
            createCode: '/api/referral/create-code',
            setReferrer: '/api/referral/set-referrer',
            checkCode: '/api/referral/check-code/:code',
          },
        },
      };
    });

    // Start server
    const port = process.env.PORT || 3001;
    const host = process.env.HOST || '0.0.0.0';

    await fastify.listen({ port: Number(port), host });

    //console.log(`🚀 Versus Backend running on http://${host}:${port}`);
    //console.log(`📡 SSE endpoint: http://${host}:${port}/api/events`);
    //console.log(`🔧 Health check: http://${host}:${port}/api/health`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await fastify.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await fastify.close();
  process.exit(0);
});

start();
