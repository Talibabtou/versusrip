import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { oracleAuth } from '../middleware/serviceAuth';
import { oracleService } from '../services/oracleService';

// Interface pour les événements Oracle
interface OracleEventRequest {
  type: string;
  invalidMatch?: boolean;
  data: any;
  timestamp?: number;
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

  // 🧪 Route de test pour vérifier le service (SÉCURISÉE)
  fastify.get(
    '/internal/oracle/status',
    {
      preHandler: oracleAuth,
    },
    testOracle,
  );
}
