import { achievementService } from "./achievementService";

interface OracleEvent {
  type: string;
  invalidMatch: boolean;
  data: any;
  timestamp: number;
}

class OracleService {
  private eventHistory: OracleEvent[] = [];
  private maxHistory = 50;

  // Oracle envoie un événement via HTTP POST
  async receiveOracleEvent(
    type: string,
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    const event: OracleEvent = {
      type,
      invalidMatch,
      data,
      timestamp: Date.now(),
    };

    // Ajouter à l'historique
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistory) {
      this.eventHistory.shift();
    }

    // Traiter selon le type d'événement
    await this.handleEventType(type, invalidMatch, data);
  }

  // Gérer les différents types d'événements
  private async handleEventType(
    type: string,
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    try {
      switch (type) {
        case "refund":
          await this.handleRefundPhase(invalidMatch, data);
          break;

        case "payout":
          await this.handlePayoutPhase(invalidMatch, data);
          break;

        default:
          console.warn(`⚠️ [OracleHTTP] Type d'événement inconnu: ${type}`);
      }
    } catch (error) {
      console.error(
        `❌ [OracleHTTP] Erreur traitement événement ${type}:`,
        error
      );
    }
  }

  // Gérer la phase de refund
  private async handleRefundPhase(
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    // 🆕 NOUVEAU : Traitement des refunds
    await this.processRefundData(invalidMatch, data);
  }

  /**
   * Traite les données de refund reçues de l'oracle
   */
  private async processRefundData(
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    try {
      const { bets } = data;

      // 🆕 OPTIMISÉ : Traitement en batch avec transaction
      const isSecurityRefund = invalidMatch === false;
      await this.processRefundsBatch(invalidMatch, bets, isSecurityRefund);

      // 🆕 NOUVEAU : Envoyer événement SSE pour le frontend
      const eventType = "match_resolution"; // ← UNIFIER : toujours match_resolution
      const refundResults = await this.formatRefundResults(
        bets,
        invalidMatch === false
      );

      await this.sendSSEEvent(eventType, {
        matchId: "current_match", // ← À récupérer depuis le contexte
        refunds: refundResults, // ← FORMAT CORRECT : refunds au lieu de results
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ [OracleHTTP] Erreur traitement refund:", error);
    }
  }

  /**
   * Traite tous les refunds en une seule transaction DB
   */
  private async processRefundsBatch(
    invalidMatch: boolean,
    bets: any[],
    isSecurityRefund: boolean = false
  ): Promise<void> {
    try {
      const { db } = await import("../db/connection");
      const { users, bets: betsTable } = await import("../db/schema");
      const { eq, sql, inArray } = await import("drizzle-orm");

      // 🚀 ONE TRANSACTION for all bets
      await db.transaction(async (tx) => {
        // Group bets by user for optimized updates
        const betsByUser = new Map<
          string,
          { bets: any[]; totalPayout: number; totalReferrerRoyalty: number }
        >();

        // 1. 🚀 BATCH PROCESSING : Préparer les données
        const betIds = bets.map((bet) => bet.betId);

        // Récupérer tous les bets en une seule requête
        const existingBets = await tx
          .select({
            id: betsTable.id,
            userId: betsTable.userId,
          })
          .from(betsTable)
          .where(inArray(betsTable.id, betIds));

        // Créer un Map pour accès rapide
        const betMap = new Map(existingBets.map((bet) => [bet.id, bet.userId]));

        // 2. 🚀 BATCH UPDATE : Mettre à jour tous les bets en une fois
        const betUpdates = bets.map((bet) => ({
          id: bet.betId,
          invalidMatch: isSecurityRefund ? false : invalidMatch,
          payout: isSecurityRefund ? undefined : bet.payout.toString(),
          txOut: isSecurityRefund ? undefined : bet.txOut,
          volume: isSecurityRefund
            ? sql`${betsTable.volume} - ${bet.payout}`
            : undefined,
        }));

        // Updates en chunks parallèles
        const chunkSize = 50;
        for (let i = 0; i < betUpdates.length; i += chunkSize) {
          const chunk = betUpdates.slice(i, i + chunkSize);
          await Promise.all(
            chunk.map((update) => {
              if (isSecurityRefund) {
                // Security refund: reduce volume only
                return tx
                  .update(betsTable)
                  .set({
                    volume: update.volume,
                    invalidMatch: update.invalidMatch,
                  })
                  .where(eq(betsTable.id, update.id));
              } else {
                // Normal refund: update payout and txOut
                return tx
                  .update(betsTable)
                  .set({
                    invalidMatch: update.invalidMatch,
                    payout: update.payout,
                    txOut: update.txOut,
                  })
                  .where(eq(betsTable.id, update.id));
              }
            })
          );
        }

        //console.log(`✅ [OracleHTTP] Batch updated ${bets.length} refunds`);

        // 3. 🚀 BATCH GROUPING : Grouper par utilisateur
        for (const bet of bets) {
          const userId = betMap.get(bet.betId);

          if (userId) {
            // Group by user for batch updates
            if (!betsByUser.has(userId)) {
              betsByUser.set(userId, {
                bets: [],
                totalPayout: 0,
                totalReferrerRoyalty: 0,
              });
            }

            const userBets = betsByUser.get(userId)!;
            userBets.bets.push(bet);
            userBets.totalPayout += bet.payout;
            userBets.totalReferrerRoyalty += bet.referrerRoyalty;
          } else {
            console.warn(`⚠️ [OracleHTTP] Bet ${bet.betId} not found in DB`);
          }
        }

        // 2. Update user stats for refunds (only for non-security refunds)
        if (!isSecurityRefund) {
          for (const [userId, userBets] of betsByUser) {
            // For refunds: subtract volume and bet count, don't add payout/gain
            const totalRefundVolume = userBets.bets.reduce(
              (sum, bet) => sum + bet.payout,
              0
            );
            const betCount = userBets.bets.length;

            await tx
              .update(users)
              .set({
                totalVolume: sql`${users.totalVolume} - ${totalRefundVolume}`,
                nbBet: sql`${users.nbBet} - ${betCount}`,
                totalPayout: sql`${users.totalPayout} + ${totalRefundVolume}`, // Add to totalPayout (money received)
                // Don't add to totalGain - refunds are not gains, just money back
              })
              .where(eq(users.id, userId));

            // Handle referrer royalty if any (subtract from referrer's gain)
            if (userBets.totalReferrerRoyalty > 0) {
              const userResult = await tx
                .select({ referrerId: users.referrerId })
                .from(users)
                .where(eq(users.id, userId))
                .limit(1);

              if (userResult.length > 0 && userResult[0].referrerId) {
                await tx
                  .update(users)
                  .set({
                    referralGain: sql`${users.referralGain} - ${userBets.totalReferrerRoyalty}`,
                  })
                  .where(eq(users.id, userResult[0].referrerId));
              }
            }
          }
        }
      });
    } catch (error) {
      console.error("❌ [OracleHTTP] Error in DB transaction:", error);
      throw error;
    }
  }

  // ===== MÉTHODES UTILITAIRES =====

  /**
   * Envoie un événement SSE au frontend
   */
  private async sendSSEEvent(eventType: string, data: any): Promise<void> {
    try {
      const { sseService } = await import("./sseService");

      // Envoyer l'événement via le service SSE existant
      sseService.broadcast({
        type: eventType as any,
        data,
      });

      //console.log(`📡 [OracleHTTP] Événement SSE envoyé: ${eventType}`);
    } catch (error) {
      //console.error(`❌ [OracleHTTP] Erreur envoi SSE ${eventType}:`, error);
    }
  }

  /**
   * Formate les résultats de refund pour le SSE
   */
  private async formatRefundResults(
    bets: any[],
    isSecurityRefund: boolean = false
  ): Promise<any[]> {
    try {
      const { db } = await import("../db/connection");
      const { bets: betsTable, users } = await import("../db/schema");
      const { eq } = await import("drizzle-orm");

      const formattedResults = [];

      for (const bet of bets) {
        // Get user via bet
        const betResult = await db
          .select({
            userId: betsTable.userId,
            team: betsTable.team,
            volume: betsTable.volume,
          })
          .from(betsTable)
          .where(eq(betsTable.id, bet.betId))
          .limit(1);

        if (betResult.length > 0) {
          // Récupérer le wallet de l'utilisateur
          const userResult = await db
            .select({ wallet: users.wallet })
            .from(users)
            .where(eq(users.id, betResult[0].userId))
            .limit(1);

          if (userResult.length > 0) {
            formattedResults.push({
              betId: bet.betId,
              userId: betResult[0].userId,
              userWallet: userResult[0].wallet, // ← AJOUT : userWallet pour le frontend
              amount: parseFloat(betResult[0].volume), // ← CORRIGÉ : amount au lieu de volume
              team: betResult[0].team,
              payout: bet.payout, // ← CORRIGÉ : payout au lieu de refundAmount
              transactionHash: bet.txOut, // ← CORRIGÉ : transactionHash au lieu de transactionHash
              referrerRoyalty: bet.referrerRoyalty || 0,
            });
          }
        }
      }

      return formattedResults;
    } catch (error) {
      console.error("❌ [OracleHTTP] Error formatting refund results:", error);
      return [];
    }
  }

  /**
   * Formate les résultats de payout pour le SSE
   */
  private async formatPayoutResults(bets: any[]): Promise<any[]> {
    // Since the format is now the same for both refund and payout, just use the same method
    return this.formatRefundResults(bets);
  }

  // Gérer la phase de payout
  private async handlePayoutPhase(
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    // 🆕 NOUVEAU : Traitement des payouts
    await this.processPayoutData(invalidMatch, data);
  }

  // ===== NOUVELLES MÉTHODES DE TRAITEMENT =====

  /**
   * Traite les données de payout reçues de l'oracle
   */
  private async processPayoutData(
    invalidMatch: boolean,
    data: any
  ): Promise<void> {
    try {
      const { bets } = data;

      // 🆕 OPTIMISÉ : Traitement en batch avec transaction
      await this.processPayoutsBatch(invalidMatch, bets);

      // 🆕 NOUVEAU : Envoyer événement SSE pour le frontend
      const payoutResults = await this.formatPayoutResults(bets);

      await this.sendSSEEvent("match_resolution", {
        matchId: "current_match", // ← À récupérer depuis le contexte
        payouts: payoutResults, // ← FORMAT CORRECT : payouts au lieu de results
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ [OracleHTTP] Erreur traitement payout:", error);
    }
  }

  /**
   * Traite tous les payouts en une seule transaction DB
   */
  private async processPayoutsBatch(
    invalidMatch: boolean,
    bets: any[]
  ): Promise<void> {
    try {
      const { db } = await import("../db/connection");
      const { users, bets: betsTable } = await import("../db/schema");
      const { eq, sql, inArray } = await import("drizzle-orm");

      // 🚀 ONE TRANSACTION for all payouts
      await db.transaction(async (tx) => {
        // Group bets by user for optimized updates
        const betsByUser = new Map<
          string,
          { bets: any[]; totalPayout: number; totalReferrerRoyalty: number }
        >();

        // 1. 🚀 BATCH PROCESSING : Préparer les données
        const betIds = bets.map((bet) => bet.betId);

        // Récupérer tous les bets en une seule requête
        const existingBets = await tx
          .select({
            id: betsTable.id,
            userId: betsTable.userId,
          })
          .from(betsTable)
          .where(inArray(betsTable.id, betIds));

        // Créer un Map pour accès rapide
        const betMap = new Map(existingBets.map((bet) => [bet.id, bet.userId]));

        // 2. 🚀 BATCH UPDATE : Mettre à jour tous les bets en une fois
        const betUpdates = bets.map((bet) => ({
          id: bet.betId,
          invalidMatch: invalidMatch,
          payout: bet.payout.toString(),
          txOut: bet.txOut,
        }));

        // Note: Drizzle ne supporte pas les batch updates natifs,
        // mais on peut optimiser avec des chunks
        const chunkSize = 50;
        for (let i = 0; i < betUpdates.length; i += chunkSize) {
          const chunk = betUpdates.slice(i, i + chunkSize);
          await Promise.all(
            chunk.map((update) =>
              tx
                .update(betsTable)
                .set({
                  invalidMatch: update.invalidMatch,
                  payout: update.payout,
                  txOut: update.txOut,
                })
                .where(eq(betsTable.id, update.id))
            )
          );
        }

        //console.log(`✅ [OracleHTTP] Batch updated ${bets.length} bets`);

        // 3. 🚀 BATCH GROUPING : Grouper par utilisateur
        for (const bet of bets) {
          const userId = betMap.get(bet.betId);

          if (userId) {
            // Group by user for batch updates
            if (!betsByUser.has(userId)) {
              betsByUser.set(userId, {
                bets: [],
                totalPayout: 0,
                totalReferrerRoyalty: 0,
              });
            }

            const userBets = betsByUser.get(userId)!;
            userBets.bets.push(bet);
            userBets.totalPayout += bet.payout;
            userBets.totalReferrerRoyalty += bet.referrerRoyalty;
          } else {
            console.warn(`⚠️ [OracleHTTP] Bet ${bet.betId} not found in DB`);
          }
        }

        // 2. Update user stats and handle referrer royalties
        for (const [userId, userBets] of betsByUser) {
          // Update user's total payout and gain
          await tx
            .update(users)
            .set({
              totalPayout: sql`${users.totalPayout} + ${userBets.totalPayout}`,
              totalGain: sql`${users.totalGain} + ${userBets.totalPayout}`,
            })
            .where(eq(users.id, userId));

          // Handle referrer royalty if any
          if (userBets.totalReferrerRoyalty > 0) {
            const userResult = await tx
              .select({ referrerId: users.referrerId })
              .from(users)
              .where(eq(users.id, userId))
              .limit(1);

            if (userResult.length > 0 && userResult[0].referrerId) {
              await tx
                .update(users)
                .set({
                  referralGain: sql`${users.referralGain} + ${userBets.totalReferrerRoyalty}`,
                })
                .where(eq(users.id, userResult[0].referrerId));
            }
          }
        }

        // 🆕 Checker les achievements pour tous les utilisateurs concernés (UNIQUEMENT pour les payouts)
        const userIds = Array.from(betsByUser.keys());
        console.log(
          `🔍 [ACHIEVEMENTS] Checking achievements for ${userIds.length} users:`,
          userIds
        );
        console.log(`🔍 [ACHIEVEMENTS] invalidMatch = ${invalidMatch}`);

        const achievementResults =
          await achievementService.checkAchievementsForUsers(userIds);

        console.log(
          `🔍 [ACHIEVEMENTS] Results:`,
          Array.from(achievementResults.entries())
        );

        for (const [userId, unlockedAchievements] of achievementResults) {
          if (unlockedAchievements.length > 0) {
            console.log(
              `🏆 [ACHIEVEMENTS] User ${userId} unlocked: ${unlockedAchievements.join(
                ", "
              )}`
            );
          }
        }

        if (achievementResults.size === 0) {
          console.log(`⚠️ [ACHIEVEMENTS] No achievement results returned`);
        }
      });
    } catch (error) {
      console.error("❌ [OracleHTTP] Error in payout transaction:", error);
      throw error;
    }
  }

  // Obtenir l'historique des événements
  getEventHistory(): OracleEvent[] {
    return [...this.eventHistory];
  }

  // Obtenir le dernier événement
  getLastEvent(): OracleEvent | null {
    return this.eventHistory.length > 0
      ? this.eventHistory[this.eventHistory.length - 1]
      : null;
  }

  // Obtenir les statistiques du service
  getStats() {
    return {
      totalEvents: this.eventHistory.length,
      lastEventType: this.getLastEvent()?.type || "none",
      lastEventTime: this.getLastEvent()?.timestamp || null,
    };
  }
}

export const oracleService = new OracleService();
