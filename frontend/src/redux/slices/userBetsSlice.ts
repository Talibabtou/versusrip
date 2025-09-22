import { createSlice, PayloadAction } from '@reduxjs/toolkit';

import type { GamePhase, Match } from '../types';
import { resetMatch, setPhase, updateMatch } from './matchSlice';

// User bet interface
export interface UserBet {
  betId: string;
  matchId: string;
  amount: number;
  team: 'red' | 'blue';
  status: 'pending' | 'confirmed' | 'failed';
  txIn?: string;
  txOut?: string;
  invalidMatch?: boolean; // 🆕 AJOUT : Pour détecter les refunds
  createdAt: string;
}

// Current user interface
export interface CurrentUser {
  id: string;
  wallet: string;
  refCode: string | null;
  referrerId: string | null;
  referrerCode: string | null;
  nbBet: number;
  totalVolume: number;
  totalGain: number;
  refCount: number;
  referralGain: number;
}

// User bets state interface
export interface UserBetsState {
  currentUser: CurrentUser | null;
  userBets: UserBet[];
  isLoading: boolean;
  error: string | null;
}

// Initial state
const initialState: UserBetsState = {
  currentUser: null,
  userBets: [],
  isLoading: false,
  error: null,
};

// User bets slice - Gère les bets de l'utilisateur et ses infos
export const userBetsSlice = createSlice({
  name: 'userBets',
  initialState,
  reducers: {
    // Set current user
    setCurrentUser: (state, action: PayloadAction<CurrentUser>) => {
      state.currentUser = action.payload;
      state.error = null;
    },

    // Clear current user (logout)
    clearCurrentUser: (state) => {
      state.currentUser = null;
      state.userBets = [];
      state.error = null;
    },

    // Add a new bet
    addBet: (state, action: PayloadAction<UserBet>) => {
      state.userBets.push(action.payload);
      state.error = null;
    },

    // Update bet status
    updateBetStatus: (
      state,
      action: PayloadAction<{
        betId: string;
        status: 'pending' | 'confirmed' | 'failed';
        txIn?: string;
      }>,
    ) => {
      const { betId, status, txIn } = action.payload;
      const bet = state.userBets.find((b) => b.betId === betId);
      if (bet) {
        bet.status = status;
        if (txIn) bet.txIn = txIn;
      }
      state.error = null;
    },

    // Remove a bet (in case of failure/cancellation)
    removeBet: (state, action: PayloadAction<string>) => {
      const betId = action.payload;
      state.userBets = state.userBets.filter((b) => b.betId !== betId);
      state.error = null;
    },

    // Reset all bets for new match (called when phase changes to 'bet')
    resetBetsForNewMatch: (state) => {
      state.userBets = [];
      state.error = null;
    },

    // Set all user bets (for initialization from backend)
    setUserBets: (state, action: PayloadAction<UserBet[]>) => {
      state.userBets = action.payload;
      state.error = null;
    },

    // Update user stats after bet confirmation
    updateUserStats: (
      state,
      action: PayloadAction<{
        nbBet: number;
        totalVolume: number;
        totalGain: number;
      }>,
    ) => {
      if (state.currentUser) {
        state.currentUser.nbBet = action.payload.nbBet;
        state.currentUser.totalVolume = action.payload.totalVolume;
        state.currentUser.totalGain = action.payload.totalGain;
      }
      state.error = null;
    },

    // Set loading state
    setUserBetsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    // Set error
    setError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
      state.isLoading = false;
    },

    // Clear error
    clearError: (state) => {
      state.error = null;
    },

    // Update referral info
    updateReferralInfo: (
      state,
      action: PayloadAction<{
        refCount: number;
        referralGain: number;
      }>,
    ) => {
      if (state.currentUser) {
        state.currentUser.refCount = action.payload.refCount;
        state.currentUser.referralGain = action.payload.referralGain;
      }
    },
  },
  // ExtraReducers pour écouter les actions du matchSlice
  extraReducers: (builder) => {
    builder
      // Écouter quand la phase change vers 'bet' (nouveau match)
      .addCase(setPhase, (state, action: PayloadAction<GamePhase>) => {})

      // Écouter quand un nouveau match est défini (seulement si c'est un nouveau matchId)
      .addCase(updateMatch, (state, action: PayloadAction<Match>) => {
        if (action.payload && action.payload.id) {
          // Vérifier si c'est vraiment un nouveau match (pas juste une mise à jour de phase)
          const currentMatchId =
            state.userBets.length > 0 ? state.userBets[0]?.matchId : null;
          if (currentMatchId !== action.payload.id) {
            // 🆕 NOUVEAU MATCH : Reset automatique des bets
            state.userBets = [];
            state.error = null;
          } else {
          }
        }
      })

      // Écouter quand le match est reset
      .addCase(resetMatch, (state) => {
        // 🧹 MATCH RESET : Reset automatique des bets
        state.userBets = [];
        state.error = null;
      });
  },
});

// Export actions
export const {
  setCurrentUser,
  clearCurrentUser,
  addBet,
  updateBetStatus,
  removeBet,
  resetBetsForNewMatch,
  setUserBets,
  updateUserStats,
  setUserBetsLoading,
  setError,
  clearError,
  updateReferralInfo,
} = userBetsSlice.actions;

// Export reducer
export default userBetsSlice.reducer;

// Export selectors
export const selectCurrentUser = (state: { userBets: UserBetsState }) =>
  state.userBets.currentUser;
export const selectUserBets = (state: { userBets: UserBetsState }) =>
  state.userBets.userBets;
export const selectUserBetsLoading = (state: { userBets: UserBetsState }) =>
  state.userBets.isLoading;
export const selectUserBetsError = (state: { userBets: UserBetsState }) =>
  state.userBets.error;

// Helper selectors
export const selectConfirmedBets = (state: { userBets: UserBetsState }) =>
  state.userBets.userBets.filter((bet) => bet.status === 'confirmed');

export const selectPendingBets = (state: { userBets: UserBetsState }) =>
  state.userBets.userBets.filter((bet) => bet.status === 'pending');

export const selectTotalBetAmount = (state: { userBets: UserBetsState }) =>
  state.userBets.userBets
    .filter((bet) => bet.status === 'confirmed')
    .reduce((sum, bet) => sum + bet.amount, 0);

export const selectBetsByTeam = (
  state: { userBets: UserBetsState },
  team: 'red' | 'blue',
) =>
  state.userBets.userBets.filter(
    (bet) => bet.team === team && bet.status === 'confirmed',
  );

export const selectTotalBetsByTeam = (
  state: { userBets: UserBetsState },
  team: 'red' | 'blue',
) =>
  state.userBets.userBets
    .filter((bet) => bet.team === team && bet.status === 'confirmed')
    .reduce((sum, bet) => sum + bet.amount, 0);
