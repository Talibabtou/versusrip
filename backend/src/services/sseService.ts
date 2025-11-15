import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { FastifyReply } from 'fastify';

import { GamePhase, SSEEvent } from '../types/game';
import { userStatsCache } from './cacheService';

// SSE client connection manager
export class SSEService {
  private clients: Set<FastifyReply> = new Set();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private volumeUpdateInterval: NodeJS.Timeout | null = null; // 🔄 NOUVEAU : Interval pour les volumes
  private volumeUpdateTimeout: NodeJS.Timeout | null = null; // 🔄 NOUVEAU : Timeout pour la phase match
  private currentPhase: GamePhase | null = null;
  private currentMatch: any = null;
  private currentGlobalStats: any = null; // Stats globales (leaderboard + match history)
  private jackpotBalance: number = 0; // 🎰 Balance jackpot en cache global
  private jackpotBalanceLastFetch: number = 0; // Timestamp dernière récupération
  private jackpotBalanceRefreshInterval: NodeJS.Timeout | null = null; // Interval pour refresh périodique

  constructor() {
    this.startHeartbeat();
    // Clean up any existing connections on startup
    this.clients.clear();
    //console.log("🧹 SSE service initialized, cleared any existing connections");

    // 🎰 Initialiser la balance jackpot
    console.log('🎰 [SSE] Initializing jackpot balance...');
    this.refreshJackpotBalance();

    // 🎰 Démarrer le refresh périodique de la balance jackpot (toutes les 5 minutes)
    this.startJackpotBalanceRefresh();
  }

  // Add a new SSE client connection
  async addClient(reply: FastifyReply): Promise<void> {
    // Set SSE headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
    });

    this.clients.add(reply);

    // 🔄 FORCER LE FETCH DES STATS SI ELLES N'EXISTENT PAS
    if (!this.currentGlobalStats) {
      //console.log("🔄 No global stats available, fetching from DB...");
      try {
        // Accès direct à la base de données au lieu d'un appel HTTP
        const { db } = await import('../config/database');
        const { matches, users, fighters } = await import('../db/schema');
        const { sql, count, sum, desc, eq } = await import('drizzle-orm');

        // 1. TOP 10 Volume (comme dans stats.ts)
        const volumeTop10 = await db
          .select({
            wallet: users.wallet,
            volume: users.totalVolume,
          })
          .from(users)
          .where(sql`${users.totalVolume} > 0`)
          .orderBy(desc(users.totalVolume))
          .limit(10);

        // 2. TOP 10 PnL (comme dans stats.ts)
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

        // 3. 10 derniers matchs avec winners (comme dans stats.ts)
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

        // Récupérer les noms des fighters pour chaque match (comme dans stats.ts)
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
              createdAt:
                match.createdAt?.toISOString() || new Date().toISOString(),
            };
          }),
        );

        // 🎰 Utiliser la balance jackpot globale (pas de fetch individuel)
        const jackpotBalance = this.jackpotBalance;
        console.log(
          `🎰 [SSE] Using cached jackpot balance: ${jackpotBalance} SOL`,
        );

        // Construire l'objet complet comme dans stats.ts
        this.currentGlobalStats = {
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
          jackpotBalance: jackpotBalance,
          lastUpdated: new Date().toISOString(),
        };
      } catch (error) {
        console.error('❌ Error fetching global stats on connection:', error);
        // Fallback en cas d'erreur
        this.currentGlobalStats = {
          leaderboard: {
            volume: [],
            pnl: [],
          },
          recentMatches: [],
          jackpotBalance: 0,
          lastUpdated: new Date().toISOString(),
        };
      }
    }

    // Send initial connection message with user count, current phase, AND global stats
    this.sendToClient(reply, {
      type: 'connection_established',
      data: {
        message: 'SSE connection established',
        connectedUsers: this.clients.size,
        timestamp: new Date().toISOString(),
        // 🔄 NOUVEAU : Inclure la phase actuelle dès la connexion
        currentPhase: this.currentPhase,
        currentMatch: this.currentMatch,
        // 🔄 NOUVEAU : Inclure les stats globales dès la connexion
        // 🎰 S'assurer que la balance jackpot est à jour
        globalStats: this.currentGlobalStats
          ? {
              ...this.currentGlobalStats,
              jackpotBalance: this.jackpotBalance,
            }
          : {
              leaderboard: { volume: [], pnl: [] },
              recentMatches: [],
              jackpotBalance: this.jackpotBalance,
              lastUpdated: new Date().toISOString(),
            },
      },
    });

    // 🔄 NOUVEAU : Déclencher immédiatement un volume_update si on a un match en cours
    // (même si la phase est null, comme pour les matchs invalidés)
    if (this.currentMatch?.id) {
      this.sendVolumeUpdate();
    }

    // Broadcast user count update to all clients
    this.broadcastUserCount();

    // Handle client disconnect
    reply.raw.on('close', () => {
      this.clients.delete(reply);

      this.broadcastUserCount(); // Update count when user disconnects
    });

    reply.raw.on('error', () => {
      this.clients.delete(reply);

      this.broadcastUserCount(); // Update count when user disconnects
    });
  }

  // Broadcast event to all connected clients
  broadcast(event: SSEEvent): void {
    // Update internal state
    if (event.type === 'phase_update') {
      this.currentPhase = event.data.phase;

      // Always preserve existing match data and only update provided fields
      if (
        event.data.redFighter ||
        event.data.blueFighter ||
        event.data.winnerName ||
        event.data.matchId || // ← AJOUTER matchId
        this.currentMatch
      ) {
        this.currentMatch = {
          // Keep existing data
          ...this.currentMatch,
          // Update only provided fields
          ...(event.data.matchId && { id: event.data.matchId }), // ← AJOUTER id
          ...(event.data.redFighter && { redFighter: event.data.redFighter }),
          ...(event.data.blueFighter && {
            blueFighter: event.data.blueFighter,
          }),
          ...(event.data.matchType && { matchType: event.data.matchType }),
          ...(event.data.tier && { tier: event.data.tier }),
          ...(event.data.winnerName && { winnerName: event.data.winnerName }),
        };

        // Reset winner when starting a new betting phase
        if (event.data.phase === 'bet') {
          this.currentMatch.winnerName = undefined;
          // 🔄 NOUVEAU : Arrêter les volumes précédents si nouveau match
          this.stopVolumeUpdates();

          // 🆕 NOUVEAU MATCH : Invalider le cache des stats utilisateur
          //console.log("🆕 New match started, invalidating user stats cache...");
          userStatsCache.invalidateAll();
          //console.log("🗑️ User stats cache cleared for fresh data");
        }

        // 🏁 MATCH TERMINÉ : Invalider aussi pour avoir les résultats finaux
        if (event.data.phase === 'reward') {
          userStatsCache.invalidateAll();
          //console.log("🗑️ User stats cache cleared for final results");
        }
      }

      // Add connected users count to phase updates
      (event.data as any).connectedUsers = this.clients.size;

      // 🔄 NOUVEAU : Stocker les stats globales dans le state interne
      if ((event.data as any).globalStats) {
        this.currentGlobalStats = (event.data as any).globalStats;
      }

      // 🔄 NOUVEAU : Gérer les volumes selon la phase
      if (event.data.phase === 'bet') {
        // Phase bet : volumes toutes les 1s
        this.startVolumeUpdates();
      } else if (event.data.phase === 'match') {
        // Phase match : volumes toutes les 1s pendant 10s, puis arrêt
        this.startVolumeUpdatesWithTimeout();
      } else if (event.data.phase === 'reward') {
        // Phase reward : arrêt des volumes
        this.stopVolumeUpdates();
      }
    }

    this.clients.forEach((client) => {
      this.sendToClient(client, event);
    });
  }

  // Broadcast user count update to all clients
  private broadcastUserCount(): void {
    const userCountEvent = {
      type: 'user_count_update',
      data: {
        connectedUsers: this.clients.size,
        timestamp: new Date().toISOString(),
      },
    };

    this.clients.forEach((client) => {
      this.sendToClient(client, userCountEvent);
    });
  }

  // Send event to specific client
  private sendToClient(reply: FastifyReply, event: any): void {
    try {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      reply.raw.write(data);
    } catch (error) {
      console.error('Error sending SSE event:', error);
      // Remove broken client
      this.clients.delete(reply);

      // Update user count
      this.broadcastUserCount();
    }
  }

  // Start heartbeat to keep connections alive
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      const deadClients: FastifyReply[] = [];

      this.clients.forEach((client) => {
        try {
          client.raw.write(': heartbeat\n\n');
        } catch (error) {
          // Mark for removal
          deadClients.push(client);
        }
      });

      // Remove dead clients
      deadClients.forEach((client) => {
        this.clients.delete(client);
      });

      // Update user count if clients were removed
      if (deadClients.length > 0) {
        this.broadcastUserCount();
      }
    }, 30000); // Every 30 seconds
  }

  // Get current client count
  getClientCount(): number {
    return this.clients.size;
  }

  // Get current game state
  getCurrentState() {
    return {
      phase: this.currentPhase,
      match: this.currentMatch,
      matchId: this.currentMatch?.id, // ← AJOUTER matchId
      globalStats: this.currentGlobalStats, // NOUVEAU : Stats globales
      timestamp: new Date().toISOString(),
    };
  }

  // 🔄 NOUVEAU : Méthode pour forcer la mise à jour des stats globales
  updateGlobalStats(newStats: any) {
    this.currentGlobalStats = newStats;
  }

  // 🔄 NOUVEAU : Démarrer les mises à jour de volumes en continu (phase bet)
  private startVolumeUpdates(): void {
    // 🔧 CORRECTION : Toujours arrêter l'ancien interval d'abord
    this.stopVolumeUpdates();

    this.volumeUpdateInterval = setInterval(async () => {
      await this.sendVolumeUpdate();
    }, 1000); // Toutes les 1 seconde
  }

  // 🔄 NOUVEAU : Démarrer les volumes avec timeout (phase match - 10s)
  private startVolumeUpdatesWithTimeout(): void {
    // 🔧 CORRECTION : Toujours arrêter l'ancien interval d'abord
    this.stopVolumeUpdates();

    this.volumeUpdateInterval = setInterval(async () => {
      await this.sendVolumeUpdate();
    }, 1000); // Toutes les 1 seconde

    // Arrêter après 10 secondes
    this.volumeUpdateTimeout = setTimeout(() => {
      this.stopVolumeUpdates();
    }, 10000);
  }

  // 🔄 NOUVEAU : Arrêter les mises à jour de volumes
  private stopVolumeUpdates(): void {
    if (this.volumeUpdateInterval) {
      console.log('🛑 Stopping volume updates');
      clearInterval(this.volumeUpdateInterval);
      this.volumeUpdateInterval = null;
    }

    if (this.volumeUpdateTimeout) {
      clearTimeout(this.volumeUpdateTimeout);
      this.volumeUpdateTimeout = null;
    }
  }

  // 🔄 NOUVEAU : Envoyer une mise à jour de volume
  private async sendVolumeUpdate(): Promise<void> {
    try {
      if (!this.currentMatch?.id) {
        return;
      }

      // Récupérer les volumes depuis la DB
      const { db } = await import('../config/database');
      const { matches } = await import('../db/schema');
      const { eq } = await import('drizzle-orm');

      const matchVolumes = await db
        .select({
          volRed: matches.volRed,
          volBlue: matches.volBlue,
          nbBet: matches.nbBet,
        })
        .from(matches)
        .where(eq(matches.id, this.currentMatch.id))
        .limit(1);

      if (matchVolumes.length > 0) {
        const volumes = matchVolumes[0];

        // Envoyer les volumes à tous les clients
        const volumeEvent = {
          type: 'volume_update' as const,
          data: {
            matchId: this.currentMatch.id,
            volRed: parseFloat(volumes.volRed?.toString() || '0'),
            volBlue: parseFloat(volumes.volBlue?.toString() || '0'),
            nbBet: volumes.nbBet || 0,
            timestamp: new Date().toISOString(),
          },
        };

        this.broadcast(volumeEvent);
      }
    } catch (error) {
      console.error('❌ Error sending volume update:', error);
    }
  }

  // 🎰 Récupérer la balance jackpot (avec cache)
  private async refreshJackpotBalance(): Promise<void> {
    const now = Date.now();
    const CACHE_DURATION = 30 * 1000; // 30 secondes de cache

    // Si on a une valeur récente, ne pas refetch
    if (
      this.jackpotBalanceLastFetch > 0 &&
      now - this.jackpotBalanceLastFetch < CACHE_DURATION
    ) {
      return;
    }

    // Déclarer les variables pour qu'elles soient accessibles dans catch
    const rpcUrl =
      process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    const jackpotWallet = new PublicKey(
      'H7QXuqWyELUEBbYzfyLxWQ6ghvjGgH2acnjFxnmuj2id',
    );

    try {
      const connection = new Connection(rpcUrl);

      console.log(
        `🎰 [SSE] Refreshing jackpot balance from RPC (${rpcUrl})...`,
      );
      const balance = await connection.getBalance(jackpotWallet);
      const newBalance = balance / LAMPORTS_PER_SOL;

      console.log(
        `🎰 [SSE] Raw balance: ${balance} lamports = ${newBalance} SOL`,
      );

      // Mettre à jour seulement si la valeur a changé
      if (Math.abs(newBalance - this.jackpotBalance) > 0.000001) {
        // Tolérance pour les arrondis
        console.log(
          `🎰 [SSE] Jackpot balance updated: ${this.jackpotBalance} → ${newBalance} SOL`,
        );
        this.jackpotBalance = newBalance;

        // Diffuser la nouvelle valeur à tous les clients connectés
        console.log('📤 [SSE] Calling broadcastJackpotBalanceUpdate...');
        this.broadcastJackpotBalanceUpdate();
      } else {
        console.log(`🎰 [SSE] Jackpot balance unchanged: ${newBalance} SOL`);
      }

      this.jackpotBalanceLastFetch = now;
    } catch (error) {
      console.error(
        '❌ [SSE] Failed to refresh jackpot balance:',
        error instanceof Error ? error.message : String(error),
      );
      console.error('❌ [SSE] RPC URL used:', rpcUrl);
      console.error('❌ [SSE] Wallet checked:', jackpotWallet.toString());
    }
  }

  // 🎰 Diffuser la balance jackpot mise à jour à tous les clients
  private broadcastJackpotBalanceUpdate(): void {
    // Mettre à jour currentGlobalStats pour les nouveaux clients
    if (this.currentGlobalStats) {
      console.log(
        `🔄 [SSE] Updating currentGlobalStats jackpotBalance to: ${this.jackpotBalance}`,
      );
      this.currentGlobalStats.jackpotBalance = this.jackpotBalance;
      this.currentGlobalStats.lastUpdated = new Date().toISOString();
    }

    const updateEvent = {
      type: 'jackpot_balance_update' as const,
      data: {
        jackpotBalance: this.jackpotBalance,
        timestamp: new Date().toISOString(),
      },
    };

    console.log(
      `📡 [SSE] Broadcasting jackpot balance update: ${this.jackpotBalance} SOL`,
    );
    this.broadcast(updateEvent);
  }

  // 🎰 Forcer une mise à jour de la balance (appelée après un match/jackpot)
  public async forceRefreshJackpotBalance(): Promise<void> {
    console.log('🔄 [SSE] Force refreshing jackpot balance...');
    this.jackpotBalanceLastFetch = 0; // Forcer le refresh
    await this.refreshJackpotBalance();
  }

  // 🎰 Obtenir la balance jackpot actuelle (pour debug)
  public getJackpotBalance(): number {
    return this.jackpotBalance;
  }

  // 🎰 Démarrer le refresh périodique de la balance jackpot
  private startJackpotBalanceRefresh(): void {
    // Refresh toutes les 5 minutes (300 secondes)
    this.jackpotBalanceRefreshInterval = setInterval(
      async () => {
        await this.refreshJackpotBalance();
      },
      5 * 60 * 1000,
    );

    console.log(
      '🎰 [SSE] Started periodic jackpot balance refresh (every 5 minutes)',
    );
  }

  // Cleanup
  destroy(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    if (this.volumeUpdateInterval) {
      clearInterval(this.volumeUpdateInterval);
    }
    if (this.volumeUpdateTimeout) {
      clearTimeout(this.volumeUpdateTimeout);
    }
    if (this.jackpotBalanceRefreshInterval) {
      clearInterval(this.jackpotBalanceRefreshInterval);
    }
    this.clients.clear();
  }
}

// Singleton instance
export const sseService = new SSEService();
