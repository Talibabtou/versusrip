import { and, eq, sql } from 'drizzle-orm';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { db } from '../config/database';
import { bets, matches, users } from '../db/schema';

// Types pour les bets
interface PlaceBetRequest {
  userId: string;
  matchId: string;
  team: 'red' | 'blue';
  volume: number;
}

interface ConfirmBetRequest {
  betId: string;
  txIn: string;
  volume: number;
}

interface PlaceBetResponse {
  success: boolean;
  data: {
    betId: string;
    userId: string;
    matchId: string;
    team: 'red' | 'blue';
    volume: number;
    createdAt: string;
    referrerWallet: string | null; // ← Nouveau champ pour la wallet du referrer
  } | null;
  error?: string;
}

interface ConfirmBetResponse {
  success: boolean;
  data: {
    betId: string;
    txIn: string;
    volume: number;
    updatedAt: string;
  } | null;
  error?: string;
}

interface CancelBetResponse {
  success: boolean;
  data: {
    betId: string;
    message: string;
  } | null;
  error?: string;
}

// Route pour placer un bet
async function placeBet(
  request: FastifyRequest<{ Body: PlaceBetRequest }>,
  reply: FastifyReply,
): Promise<PlaceBetResponse> {
  try {
    const { userId, matchId, team, volume } = request.body;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const wallet = request.headers['x-user-wallet'] as string;
    if (!wallet) {
      return {
        success: false,
        data: null,
        error: 'Missing wallet header. Please connect your wallet.',
      };
    }

    // Validation des données
    if (!userId || !matchId || !team || !volume) {
      return {
        success: false,
        data: null,
        error: 'Missing required fields: userId, matchId, team, volume',
      };
    }

    if (volume < 0.01 || volume > 100) {
      return {
        success: false,
        data: null,
        error: 'Bet amount must be between 0.01 and 100 SOL',
      };
    }

    if (team !== 'red' && team !== 'blue') {
      return {
        success: false,
        data: null,
        error: 'Team must be either "red" or "blue"',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que l'utilisateur existe ET que le wallet correspond
    const userWithReferrer = await db
      .select({
        id: users.id,
        wallet: users.wallet,
        referrerId: users.referrerId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (userWithReferrer.length === 0) {
      return {
        success: false,
        data: null,
        error: 'User not found',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le wallet correspond à l'userId
    if (userWithReferrer[0].wallet !== wallet) {
      return {
        success: false,
        data: null,
        error: 'Wallet mismatch. You can only bet with your own wallet.',
      };
    }

    const user = userWithReferrer[0];

    // Récupérer la wallet du referrer si l'user en a un
    let referrerWallet: string | null = null;
    if (user.referrerId) {
      try {
        const referrerData = await db
          .select({ wallet: users.wallet })
          .from(users)
          .where(eq(users.id, user.referrerId))
          .limit(1);

        if (referrerData.length > 0) {
          referrerWallet = referrerData[0].wallet;
        }
      } catch (error) {
        //console.error("⚠️ Error getting referrer wallet:", error);
        // On continue même si on ne peut pas récupérer le referrer
      }
    }

    // Vérifier que le match existe et est en phase de paris
    const matchExists = await db
      .select({
        id: matches.id,
        winnerId: matches.winnerId,
      })
      .from(matches)
      .where(eq(matches.id, matchId))
      .limit(1);

    if (matchExists.length === 0) {
      return {
        success: false,
        data: null,
        error: 'Match not found',
      };
    }

    if (matchExists[0].winnerId) {
      return {
        success: false,
        data: null,
        error: 'Match already finished, betting closed',
      };
    }

    // Déterminer le fighterId basé sur l'équipe
    const match = await db
      .select({
        redFighterId: matches.redFighterId,
        blueFighterId: matches.blueFighterId,
      })
      .from(matches)
      .where(eq(matches.id, matchId))
      .limit(1);

    if (match.length === 0) {
      return {
        success: false,
        data: null,
        error: 'Match fighters not found',
      };
    }

    const fighterId =
      team === 'red' ? match[0].redFighterId : match[0].blueFighterId;

    // Créer le bet en base
    const [newBet] = await db
      .insert(bets)
      .values({
        userId: userId,
        matchId: matchId,
        fighterId: fighterId,
        team: team,
        volume: volume.toString(), // Convertir en string pour numeric
        payout: '0', // Pas encore de payout
        txIn: '', // Pas encore de transaction
        txOut: null,
        invalidMatch: false,
      })
      .returning({
        id: bets.id,
        userId: bets.userId,
        matchId: bets.matchId,
        team: bets.team,
        volume: bets.volume,
        createdAt: bets.createdAt,
      });

    // Mettre à jour les stats de l'utilisateur
    await db
      .update(users)
      .set({
        nbBet: sql`${users.nbBet} + 1`,
        totalVolume: sql`${users.totalVolume} + ${volume}`,
      })
      .where(eq(users.id, userId));

    // Note: Les stats du match ne sont plus mises à jour ici
    // Elles seront ajoutées lors de confirm_bet (après confirmation Solana)
    // ou soustraites lors de cancel_bet (en cas d'échec)

    return {
      success: true,
      data: {
        betId: newBet.id,
        userId: newBet.userId,
        matchId: newBet.matchId,
        team: newBet.team as 'red' | 'blue',
        volume: parseFloat(newBet.volume.toString()),
        createdAt: newBet.createdAt?.toISOString() || new Date().toISOString(),
        referrerWallet: referrerWallet, // ← Ajout de la wallet du referrer
      },
    };
  } catch (error) {
    //console.error("❌ Error placing bet:", error);
    return {
      success: false,
      data: null,
      error: 'Internal server error',
    };
  }
}

// Route pour confirmer un bet (après confirmation de la transaction)
async function confirmBet(
  request: FastifyRequest<{ Body: ConfirmBetRequest }>,
  reply: FastifyReply,
): Promise<ConfirmBetResponse> {
  try {
    const { betId, txIn, volume } = request.body;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const wallet = request.headers['x-user-wallet'] as string;
    if (!wallet) {
      return {
        success: false,
        data: null,
        error: 'Missing wallet header. Please connect your wallet.',
      };
    }

    // Validation des données
    if (!betId || !txIn || !volume) {
      return {
        success: false,
        data: null,
        error: 'Missing required fields: betId, txIn, volume',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le bet existe ET appartient à l'utilisateur
    const betExists = await db
      .select({
        id: bets.id,
        userId: bets.userId,
      })
      .from(bets)
      .where(eq(bets.id, betId))
      .limit(1);

    if (betExists.length === 0) {
      return {
        success: false,
        data: null,
        error: 'Bet not found',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le bet appartient à l'utilisateur connecté
    const betUser = await db
      .select({ wallet: users.wallet })
      .from(users)
      .where(eq(users.id, betExists[0].userId))
      .limit(1);

    if (betUser.length === 0 || betUser[0].wallet !== wallet) {
      return {
        success: false,
        data: null,
        error: 'Unauthorized. You can only confirm your own bets.',
      };
    }

    // Récupérer les infos du bet pour mettre à jour les stats du match
    const betInfo = await db
      .select({
        matchId: bets.matchId,
        team: bets.team,
        volume: bets.volume,
      })
      .from(bets)
      .where(eq(bets.id, betId))
      .limit(1);

    if (betInfo.length === 0) {
      return {
        success: false,
        data: null,
        error: 'Bet not found',
      };
    }

    const bet = betInfo[0];

    // 🔒 SOLUTION RACE CONDITION : Transaction avec row locking
    const updatedBet = await db.transaction(async (tx) => {
      // 1. Mettre à jour le bet avec la signature de la transaction
      const [updatedBet] = await tx
        .update(bets)
        .set({
          txIn: txIn,
          volume: volume.toString(),
        })
        .where(eq(bets.id, betId))
        .returning({
          id: bets.id,
          txIn: bets.txIn,
          volume: bets.volume,
          createdAt: bets.createdAt,
        });

      // 2. LOCK le match pour éviter les race conditions sur les volumes
      const lockedMatch = await tx
        .select({
          id: matches.id,
          volRed: matches.volRed,
          volBlue: matches.volBlue,
          nbBet: matches.nbBet,
        })
        .from(matches)
        .where(eq(matches.id, bet.matchId))
        .for('update'); // 🔒 POSTGRESQL ROW LOCK

      if (lockedMatch.length === 0) {
        throw new Error('Match not found during volume update');
      }

      // 3. Mettre à jour les volumes du match de façon atomique
      if (bet.team === 'red') {
        await tx
          .update(matches)
          .set({
            volRed: sql`${matches.volRed} + ${parseFloat(bet.volume.toString())}`,
            nbBet: sql`${matches.nbBet} + 1`,
          })
          .where(eq(matches.id, bet.matchId));
      } else {
        await tx
          .update(matches)
          .set({
            volBlue: sql`${matches.volBlue} + ${parseFloat(
              bet.volume.toString(),
            )}`,
            nbBet: sql`${matches.nbBet} + 1`,
          })
          .where(eq(matches.id, bet.matchId));
      }

      return updatedBet;
    });

    return {
      success: true,
      data: {
        betId: updatedBet.id,
        txIn: updatedBet.txIn,
        volume: parseFloat(updatedBet.volume.toString()),
        updatedAt:
          updatedBet.createdAt?.toISOString() || new Date().toISOString(),
      },
    };
  } catch (error) {
    //console.error("❌ Error confirming bet:", error);
    return {
      success: false,
      data: null,
      error: 'Internal server error',
    };
  }
}

// Route pour annuler un bet (en cas d'échec de la transaction)
async function cancelBet(
  request: FastifyRequest<{ Params: { betId: string } }>,
  reply: FastifyReply,
): Promise<CancelBetResponse> {
  try {
    const { betId } = request.params;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const wallet = request.headers['x-user-wallet'] as string;
    if (!wallet) {
      return {
        success: false,
        data: null,
        error: 'Missing wallet header. Please connect your wallet.',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le bet existe ET appartient à l'utilisateur
    const betExists = await db
      .select({
        id: bets.id,
        userId: bets.userId,
        matchId: bets.matchId,
        team: bets.team,
        volume: bets.volume,
      })
      .from(bets)
      .where(eq(bets.id, betId))
      .limit(1);

    if (betExists.length === 0) {
      return {
        success: false,
        data: null,
        error: 'Bet not found',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le bet appartient à l'utilisateur connecté
    const betUser = await db
      .select({ wallet: users.wallet })
      .from(users)
      .where(eq(users.id, betExists[0].userId))
      .limit(1);

    if (betUser.length === 0 || betUser[0].wallet !== wallet) {
      return {
        success: false,
        data: null,
        error: 'Unauthorized. You can only cancel your own bets.',
      };
    }

    const bet = betExists[0];

    // Supprimer le bet
    await db.delete(bets).where(eq(bets.id, betId));

    // Annuler UNIQUEMENT les stats de l'utilisateur
    // Les stats du match ne sont jamais modifiées ici car elles ne sont
    // ajoutées qu'après confirmation Solana (dans confirmBet)
    await db
      .update(users)
      .set({
        nbBet: sql`${users.nbBet} - 1`,
        totalVolume: sql`${users.totalVolume} - ${bet.volume}`,
      })
      .where(eq(users.id, bet.userId));

    return {
      success: true,
      data: {
        betId: betId,
        message: 'Bet cancelled successfully',
      },
    };
  } catch (error) {
    //console.error("❌ Error cancelling bet:", error);
    return {
      success: false,
      data: null,
      error: 'Internal server error',
    };
  }
}

// Route pour récupérer les bets d'un utilisateur pour un match spécifique
async function getUserBets(
  request: FastifyRequest<{
    Params: { userId: string };
    Querystring: { matchId?: string };
  }>,
  reply: FastifyReply,
) {
  try {
    const { userId } = request.params;
    const { matchId } = request.query;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const wallet = request.headers['x-user-wallet'] as string;
    if (!wallet) {
      return {
        success: false,
        data: null,
        error: 'Missing wallet header. Please connect your wallet.',
      };
    }

    // Validation des données
    if (!userId) {
      return {
        success: false,
        data: null,
        error: 'Missing required field: userId',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que l'utilisateur existe ET que le wallet correspond
    const userExists = await db
      .select({ id: users.id, wallet: users.wallet })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (userExists.length === 0) {
      return {
        success: false,
        data: null,
        error: 'User not found',
      };
    }

    // 🔐 SÉCURITÉ : Vérifier que le wallet correspond à l'userId
    if (userExists[0].wallet !== wallet) {
      return {
        success: false,
        data: null,
        error: 'Unauthorized. You can only view your own bets.',
      };
    }

    // Construire la requête avec ou sans filtrage par match
    let whereConditions = [eq(bets.userId, userId)];

    if (matchId) {
      // 🔄 NOUVEAU : Filtrer UNIQUEMENT pour le match spécifié
      whereConditions.push(eq(bets.matchId, matchId));
    } else {
      //console.log("⚠️ No matchId provided, returning all user bets");
    }

    // Récupérer les bets de l'utilisateur avec les infos du match
    const userBetsWithMatches = await db
      .select({
        bet: {
          id: bets.id,
          userId: bets.userId,
          matchId: bets.matchId,
          team: bets.team,
          volume: bets.volume,
          payout: bets.payout,
          txIn: bets.txIn,
          txOut: bets.txOut,
          invalidMatch: bets.invalidMatch,
          createdAt: bets.createdAt,
        },
        match: {
          id: matches.id,
          volRed: matches.volRed,
          volBlue: matches.volBlue,
          nbBet: matches.nbBet,
        },
      })
      .from(bets)
      .leftJoin(matches, eq(bets.matchId, matches.id))
      .where(and(...whereConditions)) // 🔄 NOUVEAU : Utiliser and() pour combiner les conditions
      .orderBy(bets.createdAt);

    const betCount = userBetsWithMatches.length;
    const matchInfo = matchId ? `for match ${matchId}` : 'for all matches';

    return {
      success: true,
      data: userBetsWithMatches,
      error: null,
    };
  } catch (error) {
    //console.error("❌ Error getting user bets:", error);
    return {
      success: false,
      data: null,
      error: 'Internal server error',
    };
  }
}

// Enregistrer les routes
export async function betsRoutes(fastify: FastifyInstance) {
  // 🛡️ RATE LIMITING SPÉCIFIQUE : Routes de paris (plus restrictif)
  await fastify.register(async function (fastify) {
    await fastify.register(require('@fastify/rate-limit'), {
      max: 10, // 10 requêtes par fenêtre
      timeWindow: '1 minute', // Fenêtre de 1 minute
      errorResponseBuilder: (request: any, context: any) => ({
        statusCode: 429,
        error: 'Too Many Requests',
        message: `Betting rate limit exceeded, retry in ${Math.round(
          context.after / 1000,
        )} seconds`,
        retryAfter: Math.round(context.after / 1000),
      }),
      keyGenerator: (request: any) => {
        // Utiliser l'IP + wallet pour identifier l'utilisateur
        const wallet = request.headers['x-user-wallet'] as string;
        return `${request.ip}-${wallet || 'anonymous'}`;
      },
    });

    // Placer un bet
    fastify.post('/bets/place_bet', placeBet);

    // Confirmer un bet (après confirmation de la transaction)
    fastify.put('/bets/confirm_bet', confirmBet);

    // Annuler un bet (en cas d'échec)
    fastify.delete('/bets/cancel_bet/:betId', cancelBet);

    // 🔄 NOUVEAU : Récupérer tous les bets d'un utilisateur
    fastify.get('/user-bets/:userId', getUserBets);
  });
}
