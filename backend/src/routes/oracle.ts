import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { oracleAuth, jackpotAuth } from '../middleware/serviceAuth';
import { oracleService } from '../services/oracleService';

// Interface pour les événements Oracle
interface OracleEventRequest {
  type: string;
  invalidMatch?: boolean;
  data: any;
  timestamp?: number;
}

// Interface pour les résultats jackpot
interface JackpotResultRequest {
  triggered: boolean;
  matchId: string;
  jackpotAmount?: number;
  distributions?: Array<{
    wallet: string;
    amount: number;
    txOut: string;
  }>;
  timestamp: number;
}

// Route pour recevoir les événements JSON de l'oracle
async function receiveOracleEvent(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const { type, invalidMatch, data, timestamp } =
      request.body as OracleEventRequest;

    /*console.log(`📡 [OracleHTTP] Événement reçu de l'oracle:`);
    console.log(`   Type: ${type}`);
    console.log(`   InvalidMatch: ${invalidMatch}`);
    console.log(`   Données:`, JSON.stringify(data, null, 2));*/

    if (!type || data === undefined) {
      return reply.status(400).send({
        success: false,
        error: 'Type et données requis',
      });
    }

    // Traiter l'événement via le service HTTP avec invalidMatch
    await oracleService.receiveOracleEvent(type, invalidMatch || false, data);

    // Répondre avec succès
    return {
      success: true,
      message: `Événement ${type} traité avec succès (invalidMatch: ${invalidMatch})`,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('❌ [OracleHTTP] Erreur traitement événement:', error);
    return reply.status(500).send({
      success: false,
      error: 'Erreur interne du serveur',
    });
  }
}

// Route pour recevoir les résultats jackpot du worker
async function receiveJackpotResult(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const result = request.body as JackpotResultRequest;

    console.log(`🎰 [Jackpot] Result received:`, {
      triggered: result.triggered,
      matchId: result.matchId,
      jackpotAmount: result.jackpotAmount,
      distributionsCount: result.distributions?.length || 0,
    });

    // Traiter le résultat jackpot
    await oracleService.processJackpotResult(result);

    return {
      success: true,
      message: `Jackpot result processed: ${result.triggered ? 'TRIGGERED' : 'NOT_TRIGGERED'}`,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('❌ [Jackpot] Erreur traitement résultat:', error);
    return reply.status(500).send({
      success: false,
      error: 'Erreur traitement résultat jackpot',
    });
  }
}

// Route de test pour vérifier que le service fonctionne
async function testOracle(request: FastifyRequest, reply: FastifyReply) {
  try {
    const stats = oracleService.getStats();
    const history = oracleService.getEventHistory();

    return {
      success: true,
      message: 'OracleHTTP Service Status',
      stats,
      lastEvents: history.slice(-5), // 5 derniers événements
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('❌ [OracleHTTP] Erreur test:', error);
    return reply.status(500).send({
      success: false,
      error: 'Erreur test service',
    });
  }
}

// Enregistrer les routes
export async function oracleRoutes(fastify: FastifyInstance) {
  // 🔒 Route principale pour recevoir les événements Oracle (SÉCURISÉE)
  fastify.post(
    '/internal/oracle/events',
    {
      preHandler: oracleAuth,
    },
    receiveOracleEvent,
  );

  // 🎰 Route pour recevoir les résultats jackpot (SÉCURISÉE)
  fastify.post(
    '/api/internal/jackpot/result',
    {
      preHandler: jackpotAuth, // Auth spécifique au jackpot
    },
    receiveJackpotResult,
  );

  // 🧪 Route de test pour vérifier le service (SÉCURISÉE)
  fastify.get(
    '/internal/oracle/status',
    {
      preHandler: oracleAuth,
    },
    testOracle,
  );
}
