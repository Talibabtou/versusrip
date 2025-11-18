// Plus besoin de @solana/web3.js - on utilise le cache SSE maintenant
import { desc, eq, sql } from 'drizzle-orm';
import { FastifyInstance } from 'fastify';

import { db } from '../config/database';
import { fighters, jackpot, matches, users } from '../db/schema';

// ============================================
// 🏆 STATS SERVICE AVEC CACHE
// ============================================

interface CachedStats {
  leaderboard: {
    volume: Array<{
      wallet: string;
      volume: number;
      rank: number;
    }>;
    pnl: Array<{
      wallet: string;
      volume: number;
      gain: number;
      pnl: number;
      rank: number;
    }>;
  };
  recentMatches: Array<{
    id: string;
    redFighter: string;
    blueFighter: string;
    winner: 'red' | 'blue' | null;
    createdAt: string;
  }>;
  globalJackpots: Array<{
    jackpotNumber: number;
    amount: number;
    nbUsers: number;
    createdAt: string;
  }>;
  jackpotBalance: number;
  lastUpdated: Date;
}

class StatsCache {
  private cache: CachedStats | null = null;
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

  async getStats(): Promise<CachedStats> {
    // Si cache valide, le retourner
    if (this.cache && this.isCacheValid()) {
      return this.cache;
    }

    // Sinon, refetch depuis la DB
    this.cache = await this.fetchFromDB();
    return this.cache;
  }

  private isCacheValid(): boolean {
    if (!this.cache) return false;
    const now = new Date();
    const cacheAge = now.getTime() - this.cache.lastUpdated.getTime();
    return cacheAge < this.CACHE_DURATION;
  }

  private async fetchFromDB(): Promise<CachedStats> {
    //console.log("🔄 Fetching fresh stats from DB...");

    // 1. TOP 10 Volume
    const volumeTop10 = await db
      .select({
        wallet: users.wallet,
        volume: users.totalVolume,
      })
      .from(users)
      .where(sql`${users.totalVolume} > 0`)
      .orderBy(desc(users.totalVolume))
      .limit(10);

    // 2. TOP 10 PnL (Gain - Volume)
    const pnlTop10 = await db
      .select({
        wallet: users.wallet,
        volume: users.totalVolume,
        gain: users.totalGain,
      })
      .from(users)
      .where(sql`${users.totalVolume} > 0`)
      .orderBy(desc(sql`${users.totalGain} - ${users.totalVolume}`))
      .limit(10);

    // 3. 10 derniers matchs avec winners
    const recentMatches = await db
      .select({
        id: matches.id,
        redFighterId: matches.redFighterId,
        blueFighterId: matches.blueFighterId,
        winnerId: matches.winnerId,
        createdAt: matches.createdAt,
      })
      .from(matches)
      .orderBy(desc(matches.createdAt))
      .limit(10);

    // Récupérer les noms des fighters pour chaque match
    const matchesWithFighters = await Promise.all(
      recentMatches.map(async (match) => {
        const [redFighter, blueFighter, winnerFighter] = await Promise.all([
          db
            .select({ name: fighters.name })
            .from(fighters)
            .where(eq(fighters.id, match.redFighterId))
            .limit(1),
          db
            .select({ name: fighters.name })
            .from(fighters)
            .where(eq(fighters.id, match.blueFighterId))
            .limit(1),
          match.winnerId
            ? db
                .select({ name: fighters.name })
                .from(fighters)
                .where(eq(fighters.id, match.winnerId))
                .limit(1)
            : null,
        ]);

        return {
          id: match.id,
          redFighter: redFighter[0]?.name || 'Unknown',
          blueFighter: blueFighter[0]?.name || 'Unknown',
          winner: match.winnerId
            ? match.winnerId === match.redFighterId
              ? ('red' as const)
              : ('blue' as const)
            : null,
          createdAt: match.createdAt?.toISOString() || new Date().toISOString(),
        };
      }),
    );

    // 4. 15 derniers jackpots globaux
    const globalJackpots = await db
      .select({
        jackpotNumber: jackpot.jackpotNumber,
        amount: jackpot.amount,
        nbUsers: jackpot.nbUsers,
        createdAt: jackpot.createdAt,
      })
      .from(jackpot)
      .orderBy(desc(jackpot.createdAt))
      .limit(15);

    // 🎰 Récupération de la balance jackpot depuis le cache SSE (plus rapide !)
    const { sseService } = await import('../services/sseService');
    const jackpotBalance = sseService.getJackpotBalance();

    const stats: CachedStats = {
      leaderboard: {
        volume: volumeTop10.map((user, index) => ({
          wallet: user.wallet,
          volume: parseFloat(user.volume?.toString() || '0'),
          rank: index + 1,
        })),
        pnl: pnlTop10.map((user, index) => ({
          wallet: user.wallet,
          volume: parseFloat(user.volume?.toString() || '0'),
          gain: parseFloat(user.gain?.toString() || '0'),
          pnl:
            parseFloat(user.gain?.toString() || '0') -
            parseFloat(user.volume?.toString() || '0'),
          rank: index + 1,
        })),
      },
      recentMatches: matchesWithFighters,
      globalJackpots: globalJackpots.map((jackpot) => ({
        jackpotNumber: jackpot.jackpotNumber,
        amount: parseFloat(jackpot.amount?.toString() || '0'),
        nbUsers: jackpot.nbUsers || 0,
        createdAt: jackpot.createdAt?.toISOString() || new Date().toISOString(),
      })),
      jackpotBalance: jackpotBalance,
      lastUpdated: new Date(),
    };

    //console.log("✅ Stats cache updated");
    return stats;
  }

  // Méthode pour forcer le refresh du cache
  async refreshCache(): Promise<void> {
    //console.log("🔄 Forcing stats cache refresh...");
    this.cache = null;
    await this.getStats();
  }

  // Méthode pour vérifier si le cache est à jour
  isUpToDate(): boolean {
    return this.cache !== null && this.isCacheValid();
  }
}

// Instance globale du cache
const statsCache = new StatsCache();

// ============================================
// 🚀 ROUTES API
// ============================================

export async function statsRoutes(fastify: FastifyInstance) {
  // GET /stats - Toutes les stats en une fois (prefix /api ajouté dans index.ts)
  fastify.get('/stats', async (request, reply) => {
    try {
      const stats = await statsCache.getStats();
      const isCached = statsCache.isUpToDate();

      // 🚀 CACHE HEADERS: Indiquer au navigateur de mettre en cache
      if (isCached) {
        reply.header('Cache-Control', 'public, max-age=300'); // 5 minutes
        reply.header('ETag', `"stats-${stats.lastUpdated.getTime()}"`);
      } else {
        reply.header('Cache-Control', 'public, max-age=60'); // 1 minute pour les données fraîches
      }

      return {
        success: true,
        data: {
          ...stats,
          lastUpdated: stats.lastUpdated.toISOString(),
        },
        cached: isCached,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error('❌ Error fetching stats:', error);
      return reply.status(500).send({
        success: false,
        error: 'Failed to fetch stats',
      });
    }
  });

  // 🗑️ ROUTE SUPPRIMÉE : /internal/stats/refresh
  // Cette route n'était jamais utilisée. Le refresh se fait via refreshStatsCache() dans events.ts
}

// ============================================
// 🔄 FONCTIONS EXPORTÉES POUR LE REFRESH AUTOMATIQUE
// ============================================

export async function refreshStatsCache(): Promise<void> {
  return statsCache.refreshCache();
}
