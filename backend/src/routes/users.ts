import { desc, eq, sql } from 'drizzle-orm';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { db } from '../config/database';
import {
  bets,
  jackpot,
  jackpotDistributions,
  matches,
  users,
} from '../db/schema';
import { userStatsCache } from '../services/cacheService';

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
      winner: 'red' | 'blue' | null;
      betAmount: number;
      betTeam: 'red' | 'blue';
      payout: number;
      result: 'win' | 'loss' | 'pending';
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
  reply: FastifyReply,
): Promise<UserStatsResponse> {
  try {
    const { wallet } = request.params;

    const requestWallet = request.headers['x-user-wallet'] as string;
    if (!requestWallet) {
      return {
        success: false,
        data: null,
        error: 'Missing wallet header. Please connect your wallet.',
      };
    }

    if (requestWallet !== wallet) {
      return {
        success: false,
        data: null,
        error: 'Unauthorized. You can only view your own stats.',
      };
    }

    const cachedStats = userStatsCache.get(wallet);
    if (cachedStats) {
      return {
        success: true,
        data: cachedStats,
        cached: true,
      };
    }

    const userResult = await db
      .select({
        totalVolume: users.totalVolume,
        totalGain: users.totalGain,
        totalJackpot: users.totalJackpot,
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
      // Create user if doesn't exist
      console.log(`🆕 Creating new user for wallet: ${wallet}`);

      try {
        const [newUser] = await db
          .insert(users)
          .values({
            wallet: wallet,
            nbBet: 0,
            totalVolume: '0',
            totalPayout: '0',
            totalGain: '0',
            referralGain: '0',
            refCount: 0,
          })
          .returning({
            id: users.id,
            totalVolume: users.totalVolume,
            totalGain: users.totalGain,
            nbBet: users.nbBet,
            refCode: users.refCode,
            referrerId: users.referrerId,
            refCount: users.refCount,
            referralGain: users.referralGain,
          });

        // Return stats for newly created user
        const result = {
          id: newUser.id,
          wallet,
          totalVolume: 0,
          totalGain: 0,
          totalPnL: 0,
          totalJackpot: 0,
          nbBets: 0,
          winningBets: 0,
          winPercentage: 0,
          refCode: null,
          referrerId: null,
          referrerCode: null,
          refCount: 0,
          referralGain: 0,
          jackpotDistributions: [],
          recentMatches: [],
        };

        userStatsCache.set(wallet, result);

        return {
          success: true,
          data: result,
          cached: false,
        };
      } catch (error) {
        console.error('❌ Error creating new user:', error);
        return {
          success: false,
          data: null,
          error: 'Failed to create user',
        };
      }
    }

    const user = userResult[0];

    try {
      const { achievementService } = await import(
        '../services/achievementService'
      );
      const userIdResult = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.wallet, wallet))
        .limit(1);

      if (userIdResult.length > 0) {
        const userId = userIdResult[0].id;
        await achievementService.checkAndUnlockAchievements(userId);
      }
    } catch (error) {
      console.error(
        '❌ Error checking achievements during initial load:',
        error,
      );
      // Don't crash the route if achievements fail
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
        sql`${bets.userId} = (SELECT id FROM users WHERE wallet = ${wallet}) AND ${bets.payout} > ${bets.volume}`,
      );

    const winningBets = winningBetsResult[0]?.count || 0;
    const totalVolume = parseFloat(user.totalVolume?.toString() || '0');
    const totalGain = parseFloat(user.totalGain?.toString() || '0');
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
      // 🚀 REQUÊTE ULTRA-OPTIMISÉE : 1 seule requête avec CTE pour récupérer les 5 derniers matchIds distincts + tous leurs paris
      const recentMatchesData = await db.execute(sql`
        WITH recent_matches AS (
          SELECT 
            matches.id as match_id,
            matches.created_at as match_date
          FROM matches 
          INNER JOIN bets ON matches.id = bets.match_id 
          WHERE bets.user_id = ${userId[0].id}
          GROUP BY matches.id, matches.created_at
          ORDER BY matches.created_at DESC
          LIMIT 5
        )
        SELECT 
          matches.id as "matchId",
          matches.created_at as "date",
          (SELECT name FROM fighters WHERE id = matches.red_fighter_id) as "redFighter",
          (SELECT name FROM fighters WHERE id = matches.blue_fighter_id) as "blueFighter",
          matches.winner_id as "winnerId",
          matches.red_fighter_id as "redFighterId",
          matches.blue_fighter_id as "blueFighterId",
          bets.volume as "betAmount",
          bets.team as "betTeam",
          bets.payout as "payout",
          bets.tx_in as "txIn",
          bets.tx_out as "txOut",
          bets.invalid_match as "invalidMatch"
        FROM matches
        INNER JOIN bets ON matches.id = bets.match_id
        WHERE matches.id IN (SELECT match_id FROM recent_matches)
          AND bets.user_id = ${userId[0].id}
        ORDER BY matches.created_at DESC, bets.created_at DESC
      `);

      // 🔄 TRANSFORMATION : Adapter les données au format attendu
      recentMatchesData.forEach((matchData: any) => {
        const matchEntry = {
          matchId: matchData.matchId,
          date: matchData.date
            ? new Date(matchData.date).toISOString().split('T')[0]
            : '',
          redFighter: matchData.redFighter,
          blueFighter: matchData.blueFighter,
          winner: matchData.winnerId
            ? matchData.winnerId === matchData.redFighterId
              ? 'red'
              : 'blue'
            : null,
          betAmount: parseFloat(matchData.betAmount?.toString() || '0'),
          betTeam: matchData.betTeam,
          payout: parseFloat(matchData.payout?.toString() || '0'),
          result:
            matchData.payout && parseFloat(matchData.payout.toString()) > 0
              ? 'win'
              : matchData.payout &&
                  parseFloat(matchData.payout.toString()) === 0
                ? 'loss'
                : 'pending',
          txIn: matchData.txIn,
          txOut: matchData.txOut,
          invalidMatch: matchData.invalidMatch || false, // 🆕 AJOUT : Pour détecter les refunds
        };

        recentMatches.push(matchEntry);
      });
    }

    // Récupérer les distributions de jackpot pour cet utilisateur
    let jackpotDistributionsData: Array<{
      jackpotNumber: number;
      jackpotAmount: number | null;
      amount: number;
      txOut: string | null;
    }> = [];
    if (userId.length > 0) {
      const jackpotResult = await db
        .select({
          jackpotNumber: jackpotDistributions.jackpotNumber,
          jackpotAmount: jackpot.amount,
          amount: jackpotDistributions.amount,
          txOut: jackpotDistributions.txOut,
        })
        .from(jackpotDistributions)
        .innerJoin(jackpot, eq(jackpotDistributions.jackpotId, jackpot.id))
        .where(eq(jackpotDistributions.userId, userId[0].id))
        .orderBy(desc(jackpotDistributions.jackpotNumber))
        .limit(10); // Limiter aux 10 derniers jackpots

      jackpotDistributionsData = jackpotResult.map((jp) => ({
        jackpotNumber: Number(jp.jackpotNumber),
        jackpotAmount: jp.jackpotAmount
          ? parseFloat(jp.jackpotAmount.toString())
          : null,
        amount: parseFloat(jp.amount.toString()),
        txOut: jp.txOut,
      }));
    }

    const result = {
      id: userId[0].id, // Ajout de l'ID utilisateur
      wallet,
      totalVolume,
      totalGain,
      totalPnL,
      totalJackpot: parseFloat(user.totalJackpot?.toString() || '0'),
      nbBets,
      winningBets,
      winPercentage: Math.round(winPercentage * 100) / 100, // Arrondir à 2 décimales
      refCode: user.refCode,
      referrerId: user.referrerId,
      referrerCode: referrerCode, // Nouveau champ : le refCode du parrain
      refCount: user.refCount || 0,
      referralGain: parseFloat(user.referralGain?.toString() || '0'),
      jackpotDistributions: jackpotDistributionsData,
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
    console.error('❌ Error fetching user stats:', error);
    return {
      success: false,
      data: null,
      error: 'Internal server error',
    };
  }
}

// Enregistrer les routes
export async function usersRoutes(fastify: FastifyInstance) {
  // Stats personnelles de l'utilisateur
  fastify.get('/users/:wallet/stats', getUserStats);

  // 🗑️ ROUTE DEBUG SUPPRIMÉE : Trop sensible pour la production
}
