import { eq, sql } from "drizzle-orm";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { db } from "../config/database";
import { bets, matches, users } from "../db/schema";
import { userStatsCache } from "../services/cacheService";

// Types pour les stats utilisateur
interface UserStatsResponse {
  success: boolean;
  data: {
    id: string; // ID unique de l'utilisateur (UUID)
    wallet: string;
    totalVolume: number;
    totalGain: number;
    totalPnL: number;
    nbBets: number;
    winningBets: number;
    winPercentage: number;
    refCode: string | null;
    referrerId: string | null;
    referrerCode: string | null;
    refCount: number;
    referralGain: number;
    recentMatches: Array<{
      matchId: string;
      date: string;
      redFighter: string;
      blueFighter: string;
      winner: "red" | "blue" | null;
      betAmount: number;
      betTeam: "red" | "blue";
      payout: number;
      result: "win" | "loss" | "pending";
      txIn: string | null;
      txOut: string | null;
    }>;
  } | null;
  error?: string;
  cached?: boolean;
}

// Route pour récupérer les stats d'un utilisateur
async function getUserStats(
  request: FastifyRequest<{ Params: { wallet: string } }>,
  reply: FastifyReply
): Promise<UserStatsResponse> {
  try {
    const { wallet } = request.params;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const requestWallet = request.headers["x-user-wallet"] as string;
    if (!requestWallet) {
      return {
        success: false,
        data: null,
        error: "Missing wallet header. Please connect your wallet.",
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que l'utilisateur demande ses propres stats
    if (requestWallet !== wallet) {
      return {
        success: false,
        data: null,
        error: "Unauthorized. You can only view your own stats.",
      };
    }

    // 1. Vérifier le cache
    const cachedStats = userStatsCache.get(wallet);
    if (cachedStats) {
      return {
        success: true,
        data: cachedStats,
        cached: true,
      };
    }

    // Récupérer les stats de base de l'utilisateur
    const userResult = await db
      .select({
        totalVolume: users.totalVolume,
        totalGain: users.totalGain,
        nbBet: users.nbBet,
        refCode: users.refCode,
        referrerId: users.referrerId,
        refCount: users.refCount,
        referralGain: users.referralGain,
      })
      .from(users)
      .where(eq(users.wallet, wallet))
      .limit(1);

    if (userResult.length === 0) {
      return {
        success: false,
        data: null,
        error: "User not found",
      };
    }

    const user = userResult[0];

    // 🆕 VÉRIFICATION DES ACHIEVEMENTS lors du chargement de page (avec cache 5min)
    try {
      const { achievementService } = await import(
        "../services/achievementService"
      );
      const userIdResult = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.wallet, wallet))
        .limit(1);

      if (userIdResult.length > 0) {
        const userId = userIdResult[0].id;
        console.log(
          `🏆 [INITIAL_LOAD] Checking achievements for user ${userId} (${wallet})`
        );
        await achievementService.checkAndUnlockAchievements(userId);
      }
    } catch (error) {
      console.error(
        "❌ Error checking achievements during initial load:",
        error
      );
      // Ne pas faire planter la route si les achievements échouent
    }

    // Récupérer le refCode du parrain si il existe
    let referrerCode: string | null = null;
    if (user.referrerId) {
      const referrerResult = await db
        .select({ refCode: users.refCode })
        .from(users)
        .where(eq(users.id, user.referrerId))
        .limit(1);

      referrerCode = referrerResult[0]?.refCode || null;
    }

    // Récupérer le nombre de bets gagnants (payout > volume pour exclure les refunds)
    const winningBetsResult = await db
      .select({
        count: sql<number>`COUNT(*)`,
      })
      .from(bets)
      .where(
        sql`${bets.userId} = (SELECT id FROM users WHERE wallet = ${wallet}) AND ${bets.payout} > ${bets.volume}`
      );

    const winningBets = winningBetsResult[0]?.count || 0;
    const totalVolume = parseFloat(user.totalVolume?.toString() || "0");
    const totalGain = parseFloat(user.totalGain?.toString() || "0");
    const nbBets = user.nbBet || 0;
    const winPercentage = nbBets > 0 ? (winningBets / nbBets) * 100 : 0;
    const totalPnL = totalGain - totalVolume;

    // 🚀 OPTIMISÉ : Une seule requête SQL avec JOINs pour récupérer tout
    const userId = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.wallet, wallet))
      .limit(1);

    let recentMatches: any[] = [];
    if (userId.length > 0) {
      // 🚀 REQUÊTE UNIQUE OPTIMISÉE : Récupérer matches + bets + fighters en une fois
      // ✅ AVANT : 6 requêtes (1 + 5 dans la boucle) - APRÈS : 1 seule requête
      const recentMatchesData = await db
        .select({
          matchId: matches.id,
          date: matches.createdAt,
          redFighter: sql<string>`(SELECT name FROM fighters WHERE id = ${matches.redFighterId})`,
          blueFighter: sql<string>`(SELECT name FROM fighters WHERE id = ${matches.blueFighterId})`,
          winnerId: matches.winnerId,
          redFighterId: matches.redFighterId,
          blueFighterId: matches.blueFighterId,
          betAmount: bets.volume,
          betTeam: bets.team,
          payout: bets.payout,
          txIn: bets.txIn,
          txOut: bets.txOut,
          invalidMatch: bets.invalidMatch, // 🆕 AJOUT : Pour détecter les refunds
        })
        .from(matches)
        .innerJoin(bets, eq(matches.id, bets.matchId))
        .where(eq(bets.userId, userId[0].id))
        .orderBy(sql`${matches.createdAt} DESC`)
        .limit(5);

      // 🔄 TRANSFORMATION : Adapter les données au format attendu
      recentMatchesData.forEach((matchData) => {
        const matchEntry = {
          matchId: matchData.matchId,
          date: matchData.date?.toISOString().split("T")[0] || "",
          redFighter: matchData.redFighter,
          blueFighter: matchData.blueFighter,
          winner: matchData.winnerId
            ? matchData.winnerId === matchData.redFighterId
              ? "red"
              : "blue"
            : null,
          betAmount: parseFloat(matchData.betAmount?.toString() || "0"),
          betTeam: matchData.betTeam,
          payout: parseFloat(matchData.payout?.toString() || "0"),
          result:
            matchData.payout && parseFloat(matchData.payout.toString()) > 0
              ? "win"
              : matchData.payout &&
                parseFloat(matchData.payout.toString()) === 0
              ? "loss"
              : "pending",
          txIn: matchData.txIn,
          txOut: matchData.txOut,
          invalidMatch: matchData.invalidMatch || false, // 🆕 AJOUT : Pour détecter les refunds
        };

        recentMatches.push(matchEntry);
      });
    }

    const result = {
      id: userId[0].id, // Ajout de l'ID utilisateur
      wallet,
      totalVolume,
      totalGain,
      totalPnL,
      nbBets,
      winningBets,
      winPercentage: Math.round(winPercentage * 100) / 100, // Arrondir à 2 décimales
      refCode: user.refCode,
      referrerId: user.referrerId,
      referrerCode: referrerCode, // Nouveau champ : le refCode du parrain
      refCount: user.refCount || 0,
      referralGain: parseFloat(user.referralGain?.toString() || "0"),
      recentMatches,
    };

    // 2. Mettre en cache pour la prochaine fois
    userStatsCache.set(wallet, result);

    return {
      success: true,
      data: result,
      cached: false,
    };
  } catch (error) {
    console.error("❌ Error fetching user stats:", error);
    return {
      success: false,
      data: null,
      error: "Internal server error",
    };
  }
}

// Enregistrer les routes
export async function usersRoutes(fastify: FastifyInstance) {
  // Stats personnelles de l'utilisateur
  fastify.get("/users/:wallet/stats", getUserStats);

  // 🗑️ ROUTE DEBUG SUPPRIMÉE : Trop sensible pour la production
}
