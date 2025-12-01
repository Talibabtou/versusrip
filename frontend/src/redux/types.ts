import type { AchievementState } from './slices/achievementSlice';
import type { ConnectionState } from './slices/connectionSlice';
import type { GlobalStatsState } from './slices/globalStatsSlice';
import type { MatchState } from './slices/matchSlice';
import type { UserBetsState } from './slices/userBetsSlice';
import type { UsersState } from './slices/usersSlice';
import type { UserStatsState } from './slices/userStatsSlice';

// Redux store types
export interface RootState {
  connection: ConnectionState;
  match: MatchState;
  users: UsersState;
  achievements: AchievementState;
  userBets: UserBetsState;
  userStats: UserStatsState;
  globalStats: GlobalStatsState;
}

// Game phase types matching backend
export type GamePhase = 'bet' | 'match' | 'reward';

// Match information interface
export interface Match {
  id?: string;
  redFighter?: string;
  blueFighter?: string;
  matchType?: string;
  tier?: string;
  winnerName?: string;
}

// Types for global stats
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
  globalJackpots: Array<{
    jackpotNumber: number;
    amount: number;
    nbUsers: number;
    createdAt: string;
  }>;
  jackpotBalance: number;
  lastUpdated: string;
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
    winnerName?: string;
    connectedUsers?: number;
    timestamp: string;
    globalStats?: GlobalStats; // Stats globales incluses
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

// 🔄 Volume update event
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

// Jackpot event for won jackpots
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

// Jackpot balance update
export interface JackpotBalanceUpdateEvent {
  type: 'jackpot_balance_update';
  data: {
    jackpotBalance: number;
    timestamp: string;
  };
}

// Chat message event
export interface ChatMessageEvent {
  type: 'chat_message';
  data: {
    wallet: string;
    message: string;
    timestamp: number;
  };
}

// SSE event union type
export type SSEEvent =
  | PhaseUpdateEvent
  | ConnectionEstablishedEvent
  | UserCountUpdateEvent
  | VolumeUpdateEvent
  | JackpotEvent
  | JackpotBalanceUpdateEvent
  | ChatMessageEvent;
