import type { ConnectionState } from "./slices/connectionSlice";
import type { MatchState } from "./slices/matchSlice";
import type { UsersState } from "./slices/usersSlice";

import type { AchievementState } from "./slices/achievementSlice";
import type { GlobalStatsState } from "./slices/globalStatsSlice";
import type { UserBetsState } from "./slices/userBetsSlice";
import type { UserStatsState } from "./slices/userStatsSlice";

// Redux store types - Nouveau store modulaire
export interface RootState {
  connection: ConnectionState; // Infrastructure SSE
  match: MatchState; // Données de match
  users: UsersState; // Données utilisateurs
  // Système referral
  achievements: AchievementState; // Système achievements
  userBets: UserBetsState; // Bets de l'utilisateur et infos personnelles
  userStats: UserStatsState; // Stats utilisateur centralisées
  globalStats: GlobalStatsState; // Stats globales (leaderboard + match history)
}

export interface AppDispatch {
  // This will be inferred from the store
}

// Game phase types matching backend
export type GamePhase = "bet" | "match" | "reward";

// Match information interface
export interface Match {
  id?: string;
  redFighter?: string;
  blueFighter?: string;
  matchType?: string;
  tier?: string;
  winnerName?: string;
}

// Types pour les stats globales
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
    winner: "red" | "blue" | null;
    createdAt: string;
  }>;
  lastUpdated: string;
}

// Connection established event
export interface ConnectionEstablishedEvent {
  type: "connection_established";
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
  type: "phase_update";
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
  type: "user_count_update";
  data: {
    connectedUsers: number;
    timestamp: string;
  };
}

// 🔄 NOUVEAU : Volume update event
export interface VolumeUpdateEvent {
  type: "volume_update";
  data: {
    matchId: string;
    volRed: number;
    volBlue: number;
    nbBet: number;
    timestamp: string;
  };
}

// SSE event union type
export type SSEEvent =
  | PhaseUpdateEvent
  | ConnectionEstablishedEvent
  | UserCountUpdateEvent
  | VolumeUpdateEvent;
