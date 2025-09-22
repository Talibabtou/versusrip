import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Users state interface
export interface UsersState {
  connectedUsers: number;
  lastUpdate: string;
}

// Initial state
const initialState: UsersState = {
  connectedUsers: 0, // Start with 0 users
  lastUpdate: new Date().toISOString(),
};

// Users slice - Gère les données utilisateurs
export const usersSlice = createSlice({
  name: 'users',
  initialState,
  reducers: {
    // Update connected users count
    setConnectedUsers: (state, action: PayloadAction<number>) => {
      state.connectedUsers = action.payload;
      state.lastUpdate = new Date().toISOString();
    },

    // Reset users state
    resetUsers: (state) => {
      state.connectedUsers = 0;
      state.lastUpdate = new Date().toISOString();
    },
  },
});

// Export actions
export const { setConnectedUsers, resetUsers } = usersSlice.actions;

// Export reducer
export default usersSlice.reducer;
