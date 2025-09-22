import fetch from 'node-fetch';

import { Fighter, Match, PhaseMessage } from './types';

export class ApiClient {
  private baseUrl: string;
  private token: string;

  constructor() {
    this.baseUrl = process.env.BACKEND_API_URL || 'http://localhost:3001/api';
    this.token = process.env.SCRAPER_API_KEY || '';

    console.log(`🔗 ApiClient initialized with backend: ${this.baseUrl}`);
  }

  // ============================================
  // 🥊 FIGHTERS ROUTES (SCRAPPER)
  // ============================================

  // Vérifier/créer fighter + retourner fighter complet
  async checkOrCreateFighter(name: string): Promise<Fighter | null> {
    try {
      const fighter = await this.request('/fighters/check-or-create', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });

      console.log(`✅ Fighter processed: ${fighter.name} (ID: ${fighter.id})`);
      return fighter;
    } catch (error) {
      console.error('🔥 Error checking/creating fighter:', error);
      return null;
    }
  }

  // Incrémenter win/lose + nb_fight
  async incrementFighterStats(
    fighterId: string,
    isWinner: boolean,
  ): Promise<Fighter | null> {
    try {
      const fighter = await this.request(
        `/fighters/${fighterId}/increment-stats`,
        {
          method: 'PUT',
          body: JSON.stringify({ isWinner }),
        },
      );

      console.log(
        `✅ Fighter stats updated: ${fighter.name} - win: ${fighter.win}, lose: ${fighter.lose}, nbFight: ${fighter.nbFight}`,
      );
      return fighter;
    } catch (error) {
      console.error('🔥 Error incrementing fighter stats:', error);
      return null;
    }
  }

  // ============================================
  // 🏆 MATCHES ROUTES (SCRAPPER)
  // ============================================

  // Créer un nouveau match
  async createMatch(
    redFighterId: string,
    blueFighterId: string,
  ): Promise<Match | null> {
    try {
      const match = await this.request('/matches', {
        method: 'POST',
        body: JSON.stringify({
          redFighterId,
          blueFighterId,
        }),
      });

      console.log(
        `✅ Match created: ${match.id} - Red: ${redFighterId}, Blue: ${blueFighterId}`,
      );
      return match;
    } catch (error) {
      console.error('🔥 Error creating match:', error);
      return null;
    }
  }

  // Mettre à jour le winner
  async updateMatchWinner(
    matchId: string,
    winnerId: string,
  ): Promise<Match | null> {
    try {
      const match = await this.request(`/matches/${matchId}`, {
        method: 'PUT',
        body: JSON.stringify({ winnerId }),
      });

      console.log(`✅ Match updated: ${match.id} - Winner: ${winnerId}`);
      return match;
    } catch (error) {
      console.error('🔥 Error updating match winner:', error);
      return null;
    }
  }

  // ============================================
  // 🔄 WORKFLOW COMPLET SCRAPPER
  // ============================================

  // Gérer la phase "Bets are OPEN" complète
  async handleBetsOpen(
    redName: string,
    blueName: string,
  ): Promise<{
    redFighter: Fighter;
    blueFighter: Fighter;
    match: Match;
  } | null> {
    try {
      // 1. Vérifier/créer les fighters
      const redFighter = await this.checkOrCreateFighter(redName);
      const blueFighter = await this.checkOrCreateFighter(blueName);

      if (!redFighter || !blueFighter) {
        throw new Error('Failed to process fighters');
      }

      // 2. Créer le match
      const match = await this.createMatch(redFighter.id, blueFighter.id);

      if (!match) {
        throw new Error('Failed to create match');
      }

      return { redFighter, blueFighter, match };
    } catch (error) {
      console.error('🔥 Error in handleBetsOpen workflow:', error);
      return null;
    }
  }

  // Gérer la phase "Winner" complète
  async handleMatchEnd(
    redFighter: Fighter,
    blueFighter: Fighter,
    match: Match,
    winnerName: string,
  ): Promise<void> {
    try {
      // Déterminer qui est le winner
      const isRedWinner = redFighter.name.replace(/_/g, ' ') === winnerName;
      const winnerFighter = isRedWinner ? redFighter : blueFighter;
      const loserFighter = isRedWinner ? blueFighter : redFighter;

      // 1. Mettre à jour le match avec le winner
      await this.updateMatchWinner(match.id, winnerFighter.id);

      // 2. Incrémenter les stats des fighters
      await this.incrementFighterStats(winnerFighter.id, true); // Winner
      await this.incrementFighterStats(loserFighter.id, false); // Loser

      console.log(`✅ Match end processed: ${winnerFighter.name} wins!`);
    } catch (error) {
      console.error('🔥 Error in handleMatchEnd workflow:', error);
    }
  }

  // ============================================
  // 📡 PHASE UPDATES (EXISTANT)
  // ============================================

  async sendPhaseUpdate(message: PhaseMessage): Promise<void> {
    try {
      const result = await this.request('/internal/events/phase', {
        method: 'POST',
        body: JSON.stringify({
          phase: message.text,
          redFighter: message.redFighter,
          blueFighter: message.blueFighter,
          matchId: message.match_id,
          winnerName: message.winnerName,
          timestamp: new Date().toISOString(),
        }),
      });

      console.log('✅ Phase update sent to backend:', result);
    } catch (error) {
      console.error('🔥 Error sending phase update to backend:', error);
    }
  }

  // ============================================
  // 🔧 UTILS
  // ============================================

  async request(endpoint: string, options: any = {}): Promise<any> {
    const url = `${this.baseUrl}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      throw new Error(
        `API request failed: ${response.status} ${response.statusText}`,
      );
    }

    return response.json();
  }
}
