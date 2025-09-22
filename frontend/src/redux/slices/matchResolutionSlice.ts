import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Interface pour un résultat de résolution de match
export interface MatchResolutionResult {
  betId: string;
  userId: string;
  amount: number;
  team: 'red' | 'blue';
  payout: number;
  transactionHash: string;
  referrerRoyalty?: number;
}

// Interface pour l'état de résolution de match
export interface MatchResolutionState {
  type: 'refund' | 'payout' | null; // ← Type de résolution (refund ou payout)
  userResults: MatchResolutionResult[]; // ← Résultats filtrés pour l'utilisateur connecté
  isProcessing: boolean; // ← Indique si une résolution est en cours
}

// État initial
const initialState: MatchResolutionState = {
  type: null,
  userResults: [],
  isProcessing: false,
};

// Slice Redux pour la résolution de match
export const matchResolutionSlice = createSlice({
  name: 'matchResolution',
  initialState,
  reducers: {
    // Définir la résolution de match pour l'utilisateur connecté
    setUserMatchResolution: (
      state,
      action: PayloadAction<{
        type: 'refund' | 'payout';
        results: MatchResolutionResult[];
      }>,
    ) => {
      state.type = action.payload.type; // ← Type de résolution (refund ou payout)
      state.userResults = action.payload.results; // ← Résultats de l'utilisateur
      state.isProcessing = true; // ← Marquer comme en cours de traitement
    },

    // Nettoyer la résolution (appelé après affichage ou timeout)
    clearResolution: (state) => {
      state.type = null;
      state.userResults = [];
      state.isProcessing = false;
    },
  },
});

// Export des actions
export const { setUserMatchResolution, clearResolution } =
  matchResolutionSlice.actions;

// Export du reducer
export default matchResolutionSlice.reducer;
