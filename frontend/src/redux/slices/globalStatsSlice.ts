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
    // Update global stats received via SSE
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

    // Reset stats (new match)
    resetGlobalStats: (state) => {
      state.leaderboard = null;
      state.recentMatches = null;
      state.lastUpdated = null;
      state.error = null;
    },

    // 🎰 Specific jackpot balance update (without affecting other stats)
    updateJackpotBalance: (
      state,
      action: PayloadAction<{ balance: number; timestamp: string }>,
    ) => {
      state.jackpotBalance = action.payload.balance;
      state.lastUpdated = action.payload.timestamp;
    },

    // Handle loading state
    setGlobalStatsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    // Handle errors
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
