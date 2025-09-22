import { createSlice, PayloadAction } from '@reduxjs/toolkit';

import type { GamePhase, Match } from '../types';

// Match state interface
export interface MatchState {
  currentPhase: GamePhase | null;
  currentMatch: Match | null;
  // 🔄 NOUVEAU : Volumes du match en cours
  currentMatchVolumes: {
    volRed: number;
    volBlue: number;
    nbBet: number;
  } | null;
  lastUpdate: string;
}

// Initial state
const initialState: MatchState = {
  currentPhase: null, // Unknown until we fetch from backend
  currentMatch: null,
  currentMatchVolumes: null, // 🔄 NOUVEAU
  lastUpdate: new Date().toISOString(),
};

// Match slice - Gère les données de match et phases
export const matchSlice = createSlice({
  name: 'match',
  initialState,
  reducers: {
    // Set current game phase
    setPhase: (state, action: PayloadAction<GamePhase>) => {
      state.currentPhase = action.payload;
      state.lastUpdate = new Date().toISOString();

      // Reset winner when starting a new betting phase
      if (action.payload === 'bet' && state.currentMatch) {
        state.currentMatch.winnerName = undefined;
      }
    },

    // Update match information
    updateMatch: (state, action: PayloadAction<Match>) => {
      state.currentMatch = action.payload;
      state.lastUpdate = new Date().toISOString();
    },

    // Reset match state
    resetMatch: (state) => {
      state.currentPhase = null;
      state.currentMatch = null;
      state.currentMatchVolumes = null; // 🔄 NOUVEAU
      state.lastUpdate = new Date().toISOString();
    },

    // 🔄 NOUVEAU : Mettre à jour les volumes du match en cours
    updateMatchVolumes: (
      state,
      action: PayloadAction<{
        volRed: number;
        volBlue: number;
        nbBet: number;
      }>,
    ) => {
      state.currentMatchVolumes = action.payload;
      state.lastUpdate = new Date().toISOString();
    },
  },
});

// Export actions
export const { setPhase, updateMatch, resetMatch, updateMatchVolumes } =
  matchSlice.actions;

// Export reducer
export default matchSlice.reducer;

// Selectors
export const selectCurrentPhase = (state: { match: MatchState }) =>
  state.match.currentPhase;
export const selectCurrentMatch = (state: { match: MatchState }) =>
  state.match.currentMatch;
export const selectCurrentMatchVolumes = (state: { match: MatchState }) =>
  state.match.currentMatchVolumes; // 🔄 NOUVEAU
export const selectLastUpdate = (state: { match: MatchState }) =>
  state.match.lastUpdate;
