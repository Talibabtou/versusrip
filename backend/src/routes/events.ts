import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sseService } from "../services/sseService";
import { GamePhase, ScraperPhaseMessage } from "../types/game";

// Import pour le refresh des stats
import { refreshStatsCache } from "./stats";
import { scraperAuth } from "../middleware/serviceAuth";

// SSE endpoint for frontend clients
export async function eventsRoutes(fastify: FastifyInstance) {
  // SSE connection endpoint
  fastify.get(
    "/events",
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Add client to SSE service
      await sseService.addClient(reply);

      // Keep connection alive
      request.raw.on("close", () => {
        // Client disconnected, cleanup handled by SSE service
      });
    }
  );

  // Internal endpoint for scraper to send phase updates (SÉCURISÉ)
  fastify.post(
    "/internal/events/phase",
    {
      preHandler: scraperAuth,
      schema: {
        body: {
          type: "object",
          required: ["phase"],
          properties: {
            phase: { type: "string" },
            redFighter: { type: "string" },
            blueFighter: { type: "string" },
            matchId: { type: "string" },
            matchType: { type: "string" },
            tier: { type: "string" },
            winnerName: { type: "string" },
            timestamp: { type: "string" },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const { phase, redFighter, blueFighter, matchId, timestamp } =
          request.body as ScraperPhaseMessage;

        // Convert scraper phase to game phase
        let gamePhase: GamePhase = "bet";
        let matchType = "";
        let tier = "";
        let winnerName = "";

        if (phase.includes("Bets are OPEN")) {
          gamePhase = "bet";
          // Extract tier and match type from different message formats:
          // Matchmaking: "Bets are OPEN for Fighter1 vs Fighter2! (S Tier) (matchmaking) www.saltybet.com"
          // Tournament: "Bets are OPEN for Fighter1 vs Fighter2! (A Tier) tournament bracket: http://..."

          // Extract tier: (X Tier)
          const tierMatch = phase.match(/\(([^)]+)\s+Tier\)/);
          if (tierMatch) tier = tierMatch[1];

          // Extract match type: check for different patterns using includes()
          if (phase.includes("tournament bracket")) {
            matchType = "tournament";
          } else if (phase.includes("(matchmaking)")) {
            matchType = "matchmaking";
          } else if (phase.includes("(exhibitions)")) {
            matchType = "exhibition";
          }
        } else if (phase.includes("Bets are locked")) {
          gamePhase = "match";
        } else if (phase.includes("wins! Payouts to Team")) {
          gamePhase = "reward";
          // Extract winner name from message like "Pon wins! Payouts to Team Blue"
          const winnerMatch = phase.match(/^([^!]+)\s+wins!/);
          if (winnerMatch) winnerName = winnerMatch[1].trim();
        }

        // Always preserve existing fighter data if not provided
        let finalRedFighter = redFighter;
        let finalBlueFighter = blueFighter;
        let finalMatchType = matchType;
        let finalTier = tier;

        // Get current state to preserve fighter names for ALL phases
        const currentState = sseService.getCurrentState();
        if (currentState.match) {
          finalRedFighter = redFighter || currentState.match.redFighter;
          finalBlueFighter = blueFighter || currentState.match.blueFighter;
          finalMatchType = matchType || currentState.match.matchType;
          finalTier = tier || currentState.match.tier;
        }

        // 🔄 UTILISER LES STATS EN CACHE OU FETCH UNE SEULE FOIS
        let globalStats = null;
        try {
          // Utiliser les stats déjà en cache dans le service SSE
          const currentState = sseService.getCurrentState();
          if (currentState.globalStats) {
            // Stats déjà disponibles, pas besoin de fetch
            globalStats = currentState.globalStats;
          } else {
            // Pas de stats en cache, fetch depuis la DB directement
            //console.log("🔄 No cached stats, fetching from DB...");
            const { db } = await import("../config/database");
            const { matches, users } = await import("../db/schema");
            const { sql, count } = await import("drizzle-orm");

            const statsData = await db
              .select({
                totalMatches: count(matches.id),
                totalUsers: count(users.id),
                totalVolume: sql<number>`COALESCE(SUM(${matches.volRed} + ${matches.volBlue}), 0)`,
              })
              .from(matches)
              .leftJoin(users, sql`true`);

            if (statsData.length > 0) {
              globalStats = {
                totalMatches: statsData[0].totalMatches || 0,
                totalUsers: statsData[0].totalUsers || 0,
                totalVolume: statsData[0].totalVolume || 0,
              };
            }
          }
        } catch (error) {
          console.error("❌ Error with global stats:", error);
          // Ne pas bloquer le SSE si le fetch des stats échoue
        }

        // 🔄 NOUVEAU : Récupérer les volumes du match en cours
        let currentVolumes = { volRed: 0, volBlue: 0, nbBet: 0 };
        try {
          if (matchId) {
            const { db } = await import("../config/database");
            const { matches } = await import("../db/schema");
            const { eq } = await import("drizzle-orm");

            const matchVolumes = await db
              .select({
                volRed: matches.volRed,
                volBlue: matches.volBlue,
                nbBet: matches.nbBet,
              })
              .from(matches)
              .where(eq(matches.id, matchId))
              .limit(1);

            if (matchVolumes.length > 0) {
              currentVolumes = {
                volRed: parseFloat(matchVolumes[0].volRed?.toString() || "0"),
                volBlue: parseFloat(matchVolumes[0].volBlue?.toString() || "0"),
                nbBet: matchVolumes[0].nbBet || 0,
              };
            }
          }
        } catch (error) {
          console.error("❌ Error getting match volumes:", error);
          // Continuer même si on ne peut pas récupérer les volumes
        }

        // Create SSE event with global stats AND volumes included
        const sseEvent = {
          type: "phase_update" as const,
          data: {
            phase: gamePhase,
            matchId,
            redFighter: finalRedFighter,
            blueFighter: finalBlueFighter,
            matchType: finalMatchType,
            tier: finalTier,
            winnerName,
            timestamp: timestamp || new Date().toISOString(),
            // Stats globales incluses
            globalStats,
            // 🔄 NOUVEAU : Volumes du match inclus
            volRed: currentVolumes.volRed,
            volBlue: currentVolumes.volBlue,
            nbBet: currentVolumes.nbBet,
          },
        };

        // Broadcast to all connected clients
        sseService.broadcast(sseEvent);

        // Log the event
        //console.log(`[SSE] Phase update broadcasted:`, sseEvent);

        // 🔄 REFRESH AUTOMATIQUE DES STATS SELON LES PHASES
        try {
          if (gamePhase === "bet") {
            // 🆕 NOUVEAU MATCH : Refresh TOUT (Volume, PnL ET Match History)
            /*console.log(
              "🔄 Refreshing ALL stats for new match (Volume, PnL, Match History)..."
            );*/
            await refreshStatsCache();

            // 🔄 NOUVEAU : Envoyer les nouvelles stats au frontend !
            // Récupérer les stats directement depuis la DB
            const { db } = await import("../config/database");
            const { matches, users } = await import("../db/schema");
            const { sql, count } = await import("drizzle-orm");

            const freshStatsData = await db
              .select({
                totalMatches: count(matches.id),
                totalUsers: count(users.id),
                totalVolume: sql<number>`COALESCE(SUM(${matches.volRed} + ${matches.volBlue}), 0)`,
              })
              .from(matches)
              .leftJoin(users, sql`true`);

            if (freshStatsData.length > 0) {
              const statsData = {
                totalMatches: freshStatsData[0].totalMatches || 0,
                totalUsers: freshStatsData[0].totalUsers || 0,
                totalVolume: freshStatsData[0].totalVolume || 0,
              };
              sseService.updateGlobalStats(statsData);

              // Envoyer les nouvelles stats
              const updatedSseEvent = {
                type: "phase_update" as const,
                data: {
                  phase: gamePhase,
                  matchId,
                  redFighter: finalRedFighter,
                  blueFighter: finalBlueFighter,
                  matchType: finalMatchType,
                  tier: finalTier,
                  winnerName,
                  timestamp: timestamp || new Date().toISOString(),
                  // 🔄 NOUVEAU : Stats fraîches !
                  globalStats: statsData,
                },
              };

              // Envoyer les nouvelles stats
              sseService.broadcast(updatedSseEvent);
              /*console.log(
                "✅ Stats refreshed for new match, SSE cache updated AND sent to frontend"
              );*/
            }
          } else if (gamePhase === "match") {
            // 🔒 BETS LOCKED : Refresh des stats pour avoir le volume final et leaderboard à jour
            /*console.log(
              "🔒 Bets locked, refreshing stats for final volume and updated leaderboard..."
            );*/
            await refreshStatsCache();

            // 🔄 NOUVEAU : Envoyer les nouvelles stats au frontend !
            // Récupérer les stats directement depuis la DB
            const { db } = await import("../config/database");
            const { matches, users } = await import("../db/schema");
            const { sql, count } = await import("drizzle-orm");

            const freshStatsData = await db
              .select({
                totalMatches: count(matches.id),
                totalUsers: count(users.id),
                totalVolume: sql<number>`COALESCE(SUM(${matches.volRed} + ${matches.volBlue}), 0)`,
              })
              .from(matches)
              .leftJoin(users, sql`true`);

            if (freshStatsData.length > 0) {
              const statsData = {
                totalMatches: freshStatsData[0].totalMatches || 0,
                totalUsers: freshStatsData[0].totalUsers || 0,
                totalVolume: freshStatsData[0].totalVolume || 0,
              };
              sseService.updateGlobalStats(statsData);

              // Envoyer les nouvelles stats
              const updatedSseEvent = {
                type: "phase_update" as const,
                data: {
                  phase: gamePhase,
                  matchId,
                  redFighter: finalRedFighter,
                  blueFighter: finalBlueFighter,
                  matchType: finalMatchType,
                  tier: finalTier,
                  winnerName,
                  timestamp: timestamp || new Date().toISOString(),
                  // 🔄 NOUVEAU : Stats fraîches !
                  globalStats: statsData,
                },
              };

              // Envoyer les nouvelles stats
              sseService.broadcast(updatedSseEvent);
              /*console.log(
                "✅ Stats refreshed for locked bets, SSE cache updated AND sent to frontend"
              );*/
            }
          } else if (gamePhase === "reward") {
            // 🏁 FIN DU MATCH : Refresh des stats pour avoir le winner dans l'historique
            /*console.log(
              "🏁 Match ended, refreshing stats to include winner..."
            );*/
            await refreshStatsCache();

            // Mettre à jour le cache SSE avec les nouvelles stats
            // Récupérer les stats directement depuis la DB
            const { db } = await import("../config/database");
            const { matches, users } = await import("../db/schema");
            const { sql, count } = await import("drizzle-orm");

            const freshStatsData = await db
              .select({
                totalMatches: count(matches.id),
                totalUsers: count(users.id),
                totalVolume: sql<number>`COALESCE(SUM(${matches.volRed} + ${matches.volBlue}), 0)`,
              })
              .from(matches)
              .leftJoin(users, sql`true`);

            if (freshStatsData.length > 0) {
              const statsData = {
                totalMatches: freshStatsData[0].totalMatches || 0,
                totalUsers: freshStatsData[0].totalUsers || 0,
                totalVolume: freshStatsData[0].totalVolume || 0,
              };
              sseService.updateGlobalStats(statsData);

              // 🔄 NOUVEAU : Envoyer les nouvelles stats au frontend !
              const updatedSseEvent = {
                type: "phase_update" as const,
                data: {
                  phase: gamePhase,
                  matchId,
                  redFighter: finalRedFighter,
                  blueFighter: finalBlueFighter,
                  matchType: finalMatchType,
                  tier: finalTier,
                  winnerName,
                  timestamp: timestamp || new Date().toISOString(),
                  // 🔄 NOUVEAU : Stats fraîches !
                  globalStats: statsData,
                },
              };

              // Envoyer les nouvelles stats
              sseService.broadcast(updatedSseEvent);
              /*console.log(
                "✅ Stats refreshed after match end, SSE cache updated AND sent to frontend"
              );*/
            }
          }
        } catch (error) {
          console.error("❌ Error refreshing stats:", error);
          // Ne pas bloquer le SSE si le refresh des stats échoue
        }

        // TODO: Save to database when DB is implemented

        return {
          success: true,
          message: "Phase update broadcasted",
          clientCount: sseService.getClientCount(),
        };
      } catch (error) {
        console.error("Error processing phase update:", error);
        return reply.status(500).send({ error: "Internal server error" });
      }
    }
  );

  // Get current game state
  fastify.get(
    "/state",
    async (request: FastifyRequest, reply: FastifyReply) => {
      return sseService.getCurrentState();
    }
  );

  // Health check endpoint
  fastify.get(
    "/health",
    async (request: FastifyRequest, reply: FastifyReply) => {
      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        sseClients: sseService.getClientCount(),
      };
    }
  );
}
