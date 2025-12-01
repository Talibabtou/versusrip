import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface ChatMessage {
  wallet: string;
  message: string;
  timestamp: number;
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
    addChatMessage(state, action: PayloadAction<ChatMessage>) {
      state.messages.push(action.payload);
      if (state.messages.length > 50) {
        state.messages.shift();
      }
    },
  },
});

export const { addChatMessage } = chatSlice.actions;
export default chatSlice.reducer;


