import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface ChatMessage {
  wallet: string;
  message: string;
  timestamp: number;
  gif?: string; // Optional GIF path (e.g., '/gifs/hype/pepe-dance.gif')
}

interface ChatState {
  messages: ChatMessage[];
}

const initialState: ChatState = {
  messages: [],
};

export const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setChatMessages(state, action: PayloadAction<ChatMessage[]>) {
      // Remplace l'historique par les messages fournis (déjà triés si besoin)
      state.messages = action.payload.slice(-50);
    },
    addChatMessage(state, action: PayloadAction<ChatMessage>) {
      state.messages.push(action.payload);
      if (state.messages.length > 50) {
        state.messages.shift();
      }
    },
  },
});

export const { setChatMessages, addChatMessage } = chatSlice.actions;
export default chatSlice.reducer;
