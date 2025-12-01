// Game phase types - only 3 phases as specified
export type GamePhase = 'bet' | 'match' | 'reward';

// Fighter information
export interface Fighter {
  id: string;
  name: string;
  tier?: string; // S Tier, A Tier, etc.
  isActive: boolean;
}

// Match information
export interface Match {
  id: string;
  redFighter: Fighter;
  blueFighter: Fighter;
  phase: GamePhase;
  matchType: string; // matchmaking, tournament, etc.
  tier: string; // S Tier, A Tier, etc.
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  winner?: 'red' | 'blue';
  winnerName?: string; // Name of the winning fighter
}

// Phase update event
export interface PhaseUpdateEvent {
  type: 'phase_update';
  data: {
    phase: GamePhase;
    matchId?: string;
    redFighter?: string;
    blueFighter?: string;
    matchType?: string;
    tier?: string;
    winnerName?: string; // For reward phase
    timestamp: string;
  };
}

// Connection established event
export interface ConnectionEstablishedEvent {
  type: 'connection_established';
  data: {
    message: string;
    connectedUsers: number;
    timestamp: string;
    currentPhase?: GamePhase | null; // Phase actuelle dès la connexion
    currentMatch?: any | null; // Match actuel dès la connexion
    globalStats?: GlobalStats; // Stats globales incluses dès la connexion
  };
}

// User count update event
export interface UserCountUpdateEvent {
  type: 'user_count_update';
  data: {
    connectedUsers: number;
    timestamp: string;
  };
}

// 🔄 NOUVEAU : Volume update event pour les cotes en temps réel
export interface VolumeUpdateEvent {
  type: 'volume_update';
  data: {
    matchId: string;
    volRed: number;
    volBlue: number;
    nbBet: number;
    timestamp: string;
  };
}

// 🆕 NOUVEAU : Match resolution event pour refund/payout
export interface MatchResolutionEvent {
  type: 'match_resolution';
  data: {
    type: 'refund' | 'payout';
    matchId: string;
    results: Array<{
      betId: string;
      userId: string;
      amount: number;
      team: 'red' | 'blue';
      payout: number;
      transactionHash: string;
      referrerRoyalty?: number;
    }>;
    timestamp: string;
  };
}

// 🎰 NOUVEAU : Jackpot event pour les jackpots gagnés
export interface JackpotEvent {
  type: 'jackpot_won';
  data: {
    matchId: string;
    jackpotNumber: number;
    jackpotAmount: number;
    winnerCount: number;
    winners: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>;
    timestamp: string;
  };
}

// 🎰 NOUVEAU : Mise à jour de la balance jackpot
export interface JackpotBalanceUpdateEvent {
  type: 'jackpot_balance_update';
  data: {
    jackpotBalance: number;
    timestamp: string;
  };
}

// 💬 Trollbox chat message event
export interface ChatMessageEvent {
  type: 'chat_message';
  data: {
    wallet: string;
    message: string;
    timestamp: number;
    gif?: string; // Optional GIF path
  };
}

// SSE event union type
export type SSEEvent =
  | PhaseUpdateEvent
  | ConnectionEstablishedEvent
  | UserCountUpdateEvent
  | VolumeUpdateEvent
  | MatchResolutionEvent
  | JackpotEvent
  | JackpotBalanceUpdateEvent
  | ChatMessageEvent;

// Scraper message format (what scraper sends to backend)
export interface ScraperPhaseMessage {
  phase: string; // Raw message from Twitch
  redFighter?: string;
  blueFighter?: string;
  matchId?: string;
  matchType?: string;
  tier?: string;
  winnerName?: string;
  timestamp: string;
}

// Types pour les stats globales incluses dans le SSE
export interface GlobalStats {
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
  jackpotBalance: number;
  lastUpdated: string;
}
