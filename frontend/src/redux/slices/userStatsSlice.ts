import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';

import { RootState } from '../types';
import { setPhase, updateMatch } from './matchSlice';

// Types pour les stats utilisateur
export interface UserStats {
  id: string;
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
  totalJackpot: number;
  jackpotDistributions: Array<{
    jackpotNumber: number;
    jackpotAmount?: number;
    amount: number;
    txOut?: string;
  }>;
  recentMatches: Array<{
    matchId: string;
    date: string;
    redFighter: string;
    blueFighter: string;
    winner: 'red' | 'blue' | null;
    // 🔄 Structure attendue par le composant Leaderboard
    betAmount: number;
    betTeam: 'red' | 'blue';
    payout: number;
    result: 'win' | 'loss' | 'pending';
    txIn: string | null;
    txOut: string | null;
  }>;
}

export interface UserStatsState {
  userStats: UserStats | null;
  isLoading: boolean;
  error: string | null;
  lastFetched: number | null;
  // ✅ NOUVEAU : Flag pour forcer le refetch
  shouldRefetch: boolean;
}

const initialState: UserStatsState = {
  userStats: null,
  isLoading: false,
  error: null,
  lastFetched: null,
  shouldRefetch: false,
};

// Thunk pour fetch les stats utilisateur avec cache intelligent
export const fetchUserStats = createAsyncThunk(
  'userStats/fetchUserStats',
  async (wallet: string, { rejectWithValue, getState }) => {
    try {
      // Vérifier si on a déjà des données récentes
      const state = getState() as RootState;
      const now = Date.now();
      const lastFetched = state.userStats.lastFetched;
      const isRecent = lastFetched && now - lastFetched < 30000; // 🔄 30 secondes (30 secondes)

      if (state.userStats.userStats && isRecent) {
        const ageSeconds = Math.round((now - lastFetched) / 1000);
        return state.userStats.userStats;
      }

      const response = await fetch(
        `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/users/${wallet}/stats`,
        {
          headers: {
            'x-user-wallet': wallet, // 🔐 Sécurité : Envoyer le wallet pour l'authentification
          },
        },
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch user stats');
      }

      return data.data;
    } catch (error) {
      return rejectWithValue(
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  },
);

export const userStatsSlice = createSlice({
  name: 'userStats',
  initialState,
  reducers: {
    setUserStats: (state, action: PayloadAction<UserStats>) => {
      state.userStats = action.payload;
      state.lastFetched = Date.now();
      state.error = null;
      state.shouldRefetch = false; // ✅ Reset le flag après fetch réussi
    },
    setUserStatsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setUserStatsError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    resetUserStats: (state) => {
      state.userStats = null;
      state.lastFetched = null;
      state.error = null;
      state.shouldRefetch = false;
    },
    // ✅ NOUVEAU : Action pour forcer le refetch
    triggerRefetch: (state) => {
      state.shouldRefetch = true;
    },
    // 🔥 NOUVEAU : Action pour FORCER le refetch en bypassant le cache !
    forceRefetch: (state) => {
      state.shouldRefetch = true;
      state.lastFetched = null; // 🔥 Bypass le cache !
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUserStats.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchUserStats.fulfilled, (state, action) => {
        state.isLoading = false;
        state.userStats = action.payload;
        state.lastFetched = Date.now();
        state.error = null;
        state.shouldRefetch = false; // ✅ Reset le flag après fetch réussi
      })
      .addCase(fetchUserStats.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // ✅ MODIFIÉ : Au lieu de resetter à null, on marque qu'il faut refetch
      .addCase(updateMatch, (state, action) => {
        if (action.payload.id) {
          state.shouldRefetch = true; // ✅ Marquer pour refetch au lieu de resetter
        }
      })
      // 🆕 NOUVEAU : Listener pour les changements de phase
      .addCase(setPhase, (state, action) => {
        if (action.payload === 'bet') {
          state.lastFetched = null; // 🔥 Forcer le refetch en invalidant le cache
          state.shouldRefetch = true;
        }
      });
  },
});

export const {
  setUserStats,
  setUserStatsLoading,
  setUserStatsError,
  resetUserStats,
  triggerRefetch, // ✅ NOUVEAU : Export de l'action
  forceRefetch, // 🔥 NOUVEAU : Export de l'action
} = userStatsSlice.actions;

export default userStatsSlice.reducer;

// Selectors
export const selectUserStats = (state: RootState) => state.userStats.userStats;
export const selectUserStatsLoading = (state: RootState) =>
  state.userStats.isLoading;
export const selectUserStatsError = (state: RootState) => state.userStats.error;
export const selectUserStatsLastFetched = (state: RootState) =>
  state.userStats.lastFetched;
// ✅ NOUVEAU : Selector pour le flag de refetch
export const selectUserStatsShouldRefetch = (state: RootState) =>
  state.userStats.shouldRefetch;
