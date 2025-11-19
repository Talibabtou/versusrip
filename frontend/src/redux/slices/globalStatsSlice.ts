import { createSlice, PayloadAction } from '@reduxjs/toolkit';

import type { GlobalStats } from '../types';

export interface GlobalStatsState {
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
  } | null;
  recentMatches: Array<{
    id: string;
    redFighter: string;
    blueFighter: string;
    winner: 'red' | 'blue' | null;
    createdAt: string;
  }> | null;
  globalJackpots: Array<{
    jackpotNumber: number;
    amount: number;
    nbUsers: number;
    createdAt: string;
  }> | null;
  jackpotBalance: number | null;
  lastUpdated: string | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: GlobalStatsState = {
  leaderboard: null,
  recentMatches: null,
  globalJackpots: null,
  jackpotBalance: null,
  lastUpdated: null,
  isLoading: false,
  error: null,
};

export const globalStatsSlice = createSlice({
  name: 'globalStats',
  initialState,
  reducers: {
    // Mettre à jour les stats globales reçues via SSE
    updateGlobalStats: (state, action: PayloadAction<GlobalStats>) => {
      state.leaderboard = action.payload.leaderboard;
      state.recentMatches = action.payload.recentMatches;
      state.globalJackpots = action.payload.globalJackpots;
      // Only update jackpotBalance if it's null
      if (state.jackpotBalance === null) {
        state.jackpotBalance = action.payload.jackpotBalance;
      }
      state.lastUpdated = action.payload.lastUpdated;
      state.error = null;
    },

    // Réinitialiser les stats (nouveau match)
    // 🎰 ATTENTION : Ne pas reset jackpotBalance et globalJackpots qui doivent être persistants !
    resetGlobalStats: (state) => {
      state.leaderboard = null;
      state.recentMatches = null;
      // state.globalJackpots = null; // ← COMMENTÉ : données persistantes !
      // state.jackpotBalance = null; // ← COMMENTÉ : balance persistante !
      state.lastUpdated = null;
      state.error = null;
      //console.log("🔄 Global stats reset for new match");
    },

    // 🎰 Mise à jour spécifique de la balance jackpot (sans affecter autres stats)
    updateJackpotBalance: (
      state,
      action: PayloadAction<{ balance: number; timestamp: string }>,
    ) => {
      state.jackpotBalance = action.payload.balance;
      state.lastUpdated = action.payload.timestamp;
      console.log(
        `🎰 [Redux] Jackpot balance updated to ${action.payload.balance} SOL`,
      );
    },

    // Gérer le loading
    setGlobalStatsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    // Gérer les erreurs
    setGlobalStatsError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
  },
});

export const {
  updateGlobalStats,
  resetGlobalStats,
  updateJackpotBalance,
  setGlobalStatsLoading,
  setGlobalStatsError,
} = globalStatsSlice.actions;

export default globalStatsSlice.reducer;

// Selectors
export const selectGlobalStats = (state: { globalStats: GlobalStatsState }) =>
  state.globalStats;
export const selectRecentMatches = (state: { globalStats: GlobalStatsState }) =>
  state.globalStats.recentMatches;
export const selectLeaderboard = (state: { globalStats: GlobalStatsState }) =>
  state.globalStats.leaderboard;
export const selectGlobalJackpots = (state: {
  globalStats: GlobalStatsState;
}) => state.globalStats.globalJackpots;
export const selectJackpotBalance = (state: {
  globalStats: GlobalStatsState;
}) => state.globalStats.jackpotBalance;
export const selectGlobalStatsLoading = (state: {
  globalStats: GlobalStatsState;
}) => state.globalStats.isLoading;
export const selectGlobalStatsError = (state: {
  globalStats: GlobalStatsState;
}) => state.globalStats.error;
