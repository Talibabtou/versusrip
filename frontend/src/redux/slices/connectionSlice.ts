import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Connection state interface
export interface ConnectionState {
  isConnected: boolean;
  connectionError: string | null;
}

// Initial state
const initialState: ConnectionState = {
  isConnected: false,
  connectionError: null,
};

// Connection slice - Gère l'infrastructure SSE
export const connectionSlice = createSlice({
  name: 'connection',
  initialState,
  reducers: {
    // Set SSE connection status
    setConnectionStatus: (
      state,
      action: PayloadAction<{ isConnected: boolean; error?: string }>,
    ) => {
      state.isConnected = action.payload.isConnected;
      state.connectionError = action.payload.error || null;
    },

    // Reset connection state
    resetConnection: (state) => {
      state.isConnected = false;
      state.connectionError = null;
    },
  },
});

// Export actions
export const { setConnectionStatus, resetConnection } = connectionSlice.actions;

// Export reducer
export default connectionSlice.reducer;
