import { achievementService } from './achievementService';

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
    data: any,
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
    data: any,
  ): Promise<void> {
    try {
      switch (type) {
        case 'refund':
          await this.handleRefundPhase(invalidMatch, data);
          break;

        case 'payout':
          await this.handlePayoutPhase(invalidMatch, data);
          break;

        default:
          console.warn(`⚠️ [OracleHTTP] Type d'événement inconnu: ${type}`);
      }
    } catch (error) {
      console.error(
        `❌ [OracleHTTP] Erreur traitement événement ${type}:`,
        error,
      );
    }
  }

  // Gérer la phase de refund
  private async handleRefundPhase(
    invalidMatch: boolean,
    data: any,
  ): Promise<void> {
    // 🆕 NOUVEAU : Traitement des refunds
    await this.processRefundData(invalidMatch, data);
  }

  /**
   * Traite les données de refund reçues de l'oracle
   */
  private async processRefundData(
    invalidMatch: boolean,
    data: any,
  ): Promise<void> {
    try {
      const { bets } = data;

      // 🆕 OPTIMISÉ : Traitement en batch avec transaction
      const isSecurityRefund = invalidMatch === false;
      await this.processRefundsBatch(invalidMatch, bets, isSecurityRefund);

      // 🆕 NOUVEAU : Envoyer événement SSE pour le frontend
      const eventType = 'match_resolution'; // ← UNIFIER : toujours match_resolution
      const refundResults = await this.formatRefundResults(
        bets,
        invalidMatch === false,
      );

      await this.sendSSEEvent(eventType, {
        matchId: 'current_match', // ← À récupérer depuis le contexte
        refunds: refundResults, // ← FORMAT CORRECT : refunds au lieu de results
        timestamp: new Date().toISOString(),
      });

      // 💰 Log general oracle event (not per user)
      console.log(`💰 [ORACLE] REFUND - ${data.length} users affected`);
    } catch (error) {
      console.error('❌ [OracleHTTP] Erreur traitement refund:', error);
    }
  }

  /**
   * Traite tous les refunds en une seule transaction DB
   */
  private async processRefundsBatch(
    invalidMatch: boolean,
    bets: any[],
    isSecurityRefund: boolean = false,
  ): Promise<void> {
    try {
      const { db } = await import('../config/database');
      const { users, bets: betsTable } = await import('../db/schema');
      const { eq, sql, inArray } = await import('drizzle-orm');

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
            }),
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
              0,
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
      console.error('❌ [OracleHTTP] Error in DB transaction:', error);
      throw error;
    }
  }

  // ===== MÉTHODES UTILITAIRES =====

  /**
   * Envoie un événement SSE au frontend
   */
  private async sendSSEEvent(eventType: string, data: any): Promise<void> {
    try {
      const { sseService } = await import('./sseService');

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
    isSecurityRefund: boolean = false,
  ): Promise<any[]> {
    try {
      const { db } = await import('../config/database');
      const { bets: betsTable, users } = await import('../db/schema');
      const { eq } = await import('drizzle-orm');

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
      console.error('❌ [OracleHTTP] Error formatting refund results:', error);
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
    data: any,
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
    data: any,
  ): Promise<void> {
    try {
      const { bets } = data;

      // 🆕 OPTIMISÉ : Traitement en batch avec transaction
      await this.processPayoutsBatch(invalidMatch, bets);

      // 🆕 NOUVEAU : Envoyer événement SSE pour le frontend
      const payoutResults = await this.formatPayoutResults(bets);

      await this.sendSSEEvent('match_resolution', {
        matchId: 'current_match', // ← À récupérer depuis le contexte
        payouts: payoutResults, // ← FORMAT CORRECT : payouts au lieu de results
        timestamp: new Date().toISOString(),
      });

      // 🎰 JACKPOT : Notification au worker jackpot (fire-and-forget)
      this.notifyJackpotWorkerIfNeeded(invalidMatch, bets).catch((err) => {
        console.warn('⚠️ [Jackpot] Notification failed (non-critical):', err);
      });

      // 🎰 Mise à jour immédiate de la balance jackpot (après +1% des payouts)
      const { sseService } = await import('./sseService');
      await sseService.forceRefreshJackpotBalance();
    } catch (error) {
      console.error('❌ [OracleHTTP] Erreur traitement payout:', error);
    }
  }

  /**
   * Traite tous les payouts en une seule transaction DB
   */
  private async processPayoutsBatch(
    invalidMatch: boolean,
    bets: any[],
  ): Promise<void> {
    try {
      const { db } = await import('../config/database');
      const { users, bets: betsTable } = await import('../db/schema');
      const { eq, sql, inArray } = await import('drizzle-orm');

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
                .where(eq(betsTable.id, update.id)),
            ),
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

        const achievementResults =
          await achievementService.checkAchievementsForUsers(userIds);

        for (const [userId, unlockedAchievements] of achievementResults) {
          if (unlockedAchievements.length > 0) {
            console.log(
              `🏆 [ACHIEVEMENTS] User ${userId} unlocked: ${unlockedAchievements.join(
                ', ',
              )}`,
            );
          }
        }

        if (achievementResults.size === 0) {
          console.log(`⚠️ [ACHIEVEMENTS] No achievement results returned`);
        }

        // 💰 Log general oracle event (not per user)
        console.log(`💰 [ORACLE] PAYOUT - ${userIds.length} users affected`);
      });
    } catch (error) {
      console.error('❌ [OracleHTTP] Error in payout transaction:', error);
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

  // ===== JACKPOT METHODS =====

  /**
   * Traite les résultats du jackpot reçus du worker
   */
  async processJackpotResult(result: {
    triggered: boolean;
    matchId: string;
    jackpotAmount?: number;
    distributions?: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>;
    timestamp: number;
  }): Promise<void> {
    try {
      const { triggered, matchId, jackpotAmount, distributions } = result;

      if (!triggered) {
        console.log(`🎰 [Jackpot] No jackpot for match ${matchId}`);
        return;
      }

      if (!jackpotAmount || !distributions || distributions.length === 0) {
        console.warn(
          `⚠️ [Jackpot] Invalid jackpot result for match ${matchId}`,
        );
        return;
      }

      console.log(
        `🎰 [Jackpot] Processing jackpot for match ${matchId}: ${jackpotAmount} SOL to ${distributions.length} winners`,
      );

      // Sauvegarder les données jackpot en DB
      await this.saveJackpotToDatabase(result);

      // Mettre à jour les stats utilisateurs (total_jackpot)
      await this.updateUserJackpotStats(distributions);

      // Envoyer une notification SSE au frontend
      await this.sendJackpotSSEEvent(result);

      // 🎰 Forcer une mise à jour de la balance jackpot après distribution
      // Attendre 8 secondes que la transaction Solana soit confirmée
      console.log('⏳ [Jackpot] Waiting 8 seconds for Solana confirmation...');
      await new Promise((resolve) => setTimeout(resolve, 8000));

      const { sseService } = await import('./sseService');
      const oldBalance = sseService.getJackpotBalance();

      await sseService.forceRefreshJackpotBalance();

      const newBalance = sseService.getJackpotBalance();
      console.log(
        `💰 [Jackpot] Balance check: ${oldBalance} SOL → ${newBalance} SOL`,
      );

      // Si la balance n'a pas changé, attendre encore et refaire un check
      if (Math.abs(newBalance - oldBalance) < 0.001) {
        console.log(
          '⚠️ [Jackpot] Balance unchanged, waiting 5 more seconds...',
        );
        await new Promise((resolve) => setTimeout(resolve, 5000));
        await sseService.forceRefreshJackpotBalance();

        const finalBalance = sseService.getJackpotBalance();
        console.log(`💰 [Jackpot] Final balance: ${finalBalance} SOL`);
      }
    } catch (error) {
      console.error('❌ [Jackpot] Error processing jackpot result:', error);
    }
  }

  /**
   * Sauvegarde les données jackpot dans la base de données
   */
  private async saveJackpotToDatabase(result: {
    triggered: boolean;
    matchId: string;
    jackpotAmount?: number;
    distributions?: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>;
    timestamp: number;
  }): Promise<void> {
    try {
      const { db } = await import('../config/database');
      const { jackpot, jackpotDistributions, matches, users } = await import(
        '../db/schema'
      );
      const { eq, desc, inArray } = await import('drizzle-orm');

      // Générer le numéro de jackpot (auto-incrément)
      const lastJackpot = await db
        .select({ jackpotNumber: jackpot.jackpotNumber })
        .from(jackpot)
        .orderBy(desc(jackpot.jackpotNumber))
        .limit(1);

      const nextJackpotNumber = (lastJackpot[0]?.jackpotNumber || 0) + 1;

      // Insérer le jackpot
      const jackpotResult = await db
        .insert(jackpot)
        .values({
          jackpotNumber: nextJackpotNumber,
          matchId: result.matchId,
          amount: result.jackpotAmount!.toString(),
          nbUsers: result.distributions!.length,
        })
        .returning({ id: jackpot.id });

      const jackpotId = jackpotResult[0].id; // ← ID dynamique retourné par l'INSERT

      // Mettre à jour le match avec l'ID jackpot
      await db
        .update(matches)
        .set({ jackpotId })
        .where(eq(matches.id, result.matchId));

      // Insérer les distributions
      // D'abord récupérer les userId depuis les wallets
      const wallets = result.distributions!.map((d) => d.wallet);
      const userResults = await db
        .select({ id: users.id, wallet: users.wallet })
        .from(users)
        .where(inArray(users.wallet, wallets));

      const walletToUserId = new Map(userResults.map((u) => [u.wallet, u.id]));

      const distributionInserts = result.distributions!.map((dist) => ({
        jackpotId,
        jackpotNumber: nextJackpotNumber,
        userId: walletToUserId.get(dist.wallet) || '', // Trouver userId depuis wallet
        wallet: dist.wallet,
        amount: dist.amount.toString(),
        txOut: dist.txOut,
      }));

      await db.insert(jackpotDistributions).values(distributionInserts);

      console.log(
        `✅ [Jackpot] Saved jackpot #${nextJackpotNumber} to database`,
      );
    } catch (error) {
      console.error('❌ [Jackpot] Error saving to database:', error);
      throw error;
    }
  }

  /**
   * Met à jour les statistiques jackpot des utilisateurs
   */
  private async updateUserJackpotStats(
    distributions: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>,
  ): Promise<void> {
    try {
      const { db } = await import('../config/database');
      const { users } = await import('../db/schema');
      const { eq, sql } = await import('drizzle-orm');

      for (const dist of distributions) {
        // Mettre à jour total_jackpot pour chaque utilisateur
        await db
          .update(users)
          .set({
            totalJackpot: sql`${users.totalJackpot} + ${dist.amount}`,
          })
          .where(eq(users.wallet, dist.wallet));
      }

      console.log(
        `✅ [Jackpot] Updated jackpot stats for ${distributions.length} users`,
      );
    } catch (error) {
      console.error('❌ [Jackpot] Error updating user stats:', error);
      throw error;
    }
  }

  /**
   * Envoie un événement SSE pour notifier le jackpot au frontend
   */
  private async sendJackpotSSEEvent(result: {
    triggered: boolean;
    matchId: string;
    jackpotAmount?: number;
    distributions?: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>;
    timestamp: number;
  }): Promise<void> {
    try {
      const { sseService } = await import('./sseService');

      // Récupérer le dernier numéro de jackpot pour l'événement
      const { db } = await import('./../db/connection');
      const { jackpot } = await import('./../db/schema');
      const { desc } = await import('drizzle-orm');

      const lastJackpot = await db
        .select({ jackpotNumber: jackpot.jackpotNumber })
        .from(jackpot)
        .orderBy(desc(jackpot.jackpotNumber))
        .limit(1);

      const jackpotNumber = Number(lastJackpot[0]?.jackpotNumber) || 1;

      const eventData = {
        type: 'jackpot_won' as const,
        data: {
          matchId: result.matchId,
          jackpotNumber: jackpotNumber,
          jackpotAmount: result.jackpotAmount || 0,
          winnerCount: result.distributions?.length || 0,
          winners:
            result.distributions?.map((d) => ({
              wallet: d.wallet,
              amount: d.amount,
              txOut: d.txOut,
            })) || [],
          timestamp: new Date(result.timestamp).toISOString(),
        },
      };

      console.log('🎰 [Jackpot] Sending SSE event:', eventData);

      // Envoyer l'événement SSE complet
      sseService.broadcast(eventData);

      console.log(`📡 [Jackpot] SSE event sent for jackpot ${result.matchId}`);
    } catch (error) {
      console.warn('⚠️ [Jackpot] Failed to send SSE event:', error);
    }
  }

  /**
   * Notifie le worker jackpot si les conditions sont remplies
   * Fire-and-forget : ne bloque pas le traitement des payouts
   */
  private async notifyJackpotWorkerIfNeeded(
    invalidMatch: boolean,
    bets: any[],
  ): Promise<void> {
    try {
      // 🛑 1. Ne trigger QUE sur les payouts valides (pas les refunds)
      if (invalidMatch) {
        return;
      }

      // 🛑 2. Vérifier qu'il y a des bets
      if (!bets || bets.length === 0) {
        return;
      }

      // 📊 3. Récupérer les données des bets depuis la DB
      const betsData = await this.getBetsDataForJackpot(bets);
      if (!betsData) {
        return;
      }

      const { matchId, winner, winners } = betsData;

      // 📤 4. Envoyer au worker jackpot
      await this.sendToJackpotWorker({
        matchId,
        winner,
        winners,
      });
    } catch (error) {
      // ⚠️ Erreur non-critique : log et continue
      console.warn('⚠️ [Jackpot] Error in jackpot notification:', error);
    }
  }

  /**
   * Récupère les données nécessaires pour le jackpot depuis la DB
   */
  private async getBetsDataForJackpot(bets: any[]): Promise<{
    matchId: string;
    winner: 'red' | 'blue';
    winners: Array<{ wallet: string; betId: string; betAmount: number }>;
  } | null> {
    try {
      const { db } = await import('../config/database');
      const { bets: betsTable, matches, users } = await import('../db/schema');
      const { eq, inArray } = await import('drizzle-orm');

      const betIds = bets.map((b) => b.betId);

      // Récupérer tous les bets avec leurs infos complètes
      const betsWithInfo = await db
        .select({
          betId: betsTable.id,
          matchId: betsTable.matchId,
          userId: betsTable.userId,
          team: betsTable.team,
          volume: betsTable.volume,
          wallet: users.wallet,
        })
        .from(betsTable)
        .innerJoin(users, eq(betsTable.userId, users.id))
        .where(inArray(betsTable.id, betIds));

      if (betsWithInfo.length === 0) {
        return null;
      }

      // Vérifier que tous les bets appartiennent au même match
      const matchIds = [...new Set(betsWithInfo.map((b) => b.matchId))];
      if (matchIds.length !== 1) {
        console.warn('⚠️ [Jackpot] Bets from multiple matches, skipping');
        return null;
      }

      const matchId = matchIds[0];

      // Récupérer le winner du match
      const matchInfo = await db
        .select({
          winnerId: matches.winnerId,
          redFighterId: matches.redFighterId,
        })
        .from(matches)
        .where(eq(matches.id, matchId))
        .limit(1);

      if (!matchInfo[0] || !matchInfo[0].winnerId) {
        return null;
      }

      const winner =
        matchInfo[0].winnerId === matchInfo[0].redFighterId ? 'red' : 'blue';

      // Vérifier qu'il y a des paris des deux côtés
      const redBets = betsWithInfo.filter((b) => b.team === 'red');
      const blueBets = betsWithInfo.filter((b) => b.team === 'blue');

      if (redBets.length === 0 || blueBets.length === 0) {
        return null; // Pas de paris équilibrés
      }

      // Filtrer uniquement les gagnants
      const winners = betsWithInfo
        .filter((b) => b.team === winner)
        .map((b) => ({
          wallet: b.wallet,
          betId: b.betId,
          betAmount: Number(b.volume),
        }));

      if (winners.length === 0) {
        return null;
      }

      return {
        matchId,
        winner,
        winners,
      };
    } catch (error) {
      console.error('❌ [Jackpot] Error getting bets data:', error);
      return null;
    }
  }

  /**
   * Envoie les données au worker jackpot via HTTP
   */
  private async sendToJackpotWorker(data: {
    matchId: string;
    winner: 'red' | 'blue';
    winners: Array<{ wallet: string; betId: string; betAmount: number }>;
  }): Promise<void> {
    const jackpotUrl = process.env.JACKPOT_WORKER_URL;
    const jackpotToken = process.env.JACKPOT_TOKEN;

    if (!jackpotUrl) {
      console.warn('⚠️ [Jackpot] JACKPOT_WORKER_URL not configured');
      return;
    }
    if (!jackpotToken) {
      console.warn('⚠️ [Jackpot] JACKPOT_TOKEN not configured');
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000); // 15s timeout

      const response = await fetch(`${jackpotUrl}/api/check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jackpotToken}`,
        },
        body: JSON.stringify({
          ...data,
          timestamp: Date.now(),
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      console.log('✅ [Jackpot] Notification sent successfully');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Request timeout');
      }
      throw error;
    }
  }

  // Obtenir les statistiques du service
  getStats() {
    return {
      totalEvents: this.eventHistory.length,
      lastEventType: this.getLastEvent()?.type || 'none',
      lastEventTime: this.getLastEvent()?.timestamp || null,
    };
  }
}

export const oracleService = new OracleService();
