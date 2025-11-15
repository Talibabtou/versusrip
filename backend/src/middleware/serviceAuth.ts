import { FastifyReply, FastifyRequest } from 'fastify';

/**
 * 🔐 MIDDLEWARE DE SÉCURITÉ POUR SERVICES INTERNES
 *
 * Vérifie que les services (Oracle, Scraper) utilisent les bons tokens
 * pour accéder aux routes internes.
 */

// Configuration des tokens par service
const SERVICE_TOKENS = {
  ORACLE: process.env.ORACLE_API_KEY || 'oracle_dev_default_token',
  SCRAPER: process.env.SCRAPER_API_KEY || 'scraper_dev_default_token',
  JACKPOT: process.env.JACKPOT_TOKEN || 'jackpot_dev_default_token',
} as const;

type ServiceType = keyof typeof SERVICE_TOKENS;

/**
 * Middleware d'authentification pour les services
 */
export function createServiceAuth(serviceName: ServiceType) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      // 1. Récupérer le token depuis les headers
      const authHeader = request.headers.authorization;

      if (!authHeader) {
        console.warn(
          `🚨 [Security] ${serviceName}: Missing authorization header`,
        );
        return reply.status(401).send({
          success: false,
          error: 'Missing authorization header',
          service: serviceName,
        });
      }

      // 2. Vérifier le format Bearer Token
      if (!authHeader.startsWith('Bearer ')) {
        console.warn(`🚨 [Security] ${serviceName}: Invalid auth format`);
        return reply.status(401).send({
          success: false,
          error: "Invalid authorization format. Use 'Bearer <token>'",
          service: serviceName,
        });
      }

      const token = authHeader.substring(7); // Remove "Bearer "

      // 3. Vérifier que c'est le bon token pour ce service
      const expectedToken = SERVICE_TOKENS[serviceName];

      if (token !== expectedToken) {
        console.warn(`🚨 [Security] ${serviceName}: Invalid token `);
        return reply.status(401).send({
          success: false,
          error: 'Invalid token for this service',
          service: serviceName,
        });
      }

      // 4. ✅ Authentification réussie
      //console.log(`✅ [Security] ${serviceName}: Authenticated`);

      // 5. Ajouter des métadonnées à la requête
      (request as any).authenticatedService = {
        name: serviceName,
        authenticatedAt: new Date().toISOString(),
        ip: request.ip,
      };
    } catch (error) {
      //console.error(`❌ [Security] ${serviceName}: Auth error:`, error);
      return reply.status(500).send({
        success: false,
        error: 'Authentication error',
        service: serviceName,
      });
    }
  };
}

/**
 * Middleware pré-configuré pour l'Oracle
 */
export const oracleAuth = createServiceAuth('ORACLE');

/**
 * Middleware pré-configuré pour le Scraper
 */
export const scraperAuth = createServiceAuth('SCRAPER');

/**
 * Middleware pré-configuré pour le Jackpot
 */
export const jackpotAuth = createServiceAuth('JACKPOT');

/**
 * Fonction utilitaire pour vérifier qu'un service est authentifié
 */
export function getAuthenticatedService(
  request: FastifyRequest,
): ServiceType | null {
  return (request as any).authenticatedService?.name || null;
}

/**
 * Fonction pour logger les accès
 */
export function logServiceAccess(request: FastifyRequest, action: string) {
  const service = getAuthenticatedService(request);
  if (service) {
    //console.log(`📝 [Audit] ${service}: ${action} from ${request.ip}`);
  }
}
