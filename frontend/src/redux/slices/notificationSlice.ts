import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Types de notifications avec leurs configurations
export const NOTIFICATION_TYPES = {
  payout_received: {
    icon: '💰',
    bgColor: 'bg-yellow-600/90',
    borderColor: 'border-yellow-400',
    textColor: 'text-yellow-100',
    title: '',
    duration: 8000,
  },
  refund_received: {
    icon: '🔄',
    bgColor: 'bg-blue-800/95',
    borderColor: 'border-blue-500',
    textColor: 'text-blue-100',
    title: '',
    duration: 8000,
  },
  wallet_connected: {
    icon: '🔌',
    bgColor: 'bg-gray-800/95',
    borderColor: 'border-gray-600',
    textColor: 'text-gray-100',
    title: '',
    duration: 6000,
  },
  jackpot_won: {
    icon: '🎰',
    bgColor: 'bg-gradient-to-r from-yellow-600/95 to-orange-600/95',
    borderColor: 'border-yellow-400',
    textColor: 'text-yellow-100',
    title: '',
    duration: 12000, // Plus long pour les jackpots
  },
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: number;
  txHash?: string;
  amount?: number;
  team?: 'red' | 'blue';
}

interface NotificationOptions {
  txHash?: string;
  amount?: number;
  team?: 'red' | 'blue';
  customMessage?: string;
}

interface NotificationState {
  notifications: Notification[];
  timeouts: Record<string, NodeJS.Timeout>;
}

const initialState: NotificationState = {
  notifications: [],
  timeouts: {},
};

export const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    addNotification: (
      state,
      action: PayloadAction<{
        type: NotificationType;
        options?: NotificationOptions;
      }>,
    ) => {
      const { type, options = {} } = action.payload;
      const config = NOTIFICATION_TYPES[type];
      const { txHash, amount, team, customMessage } = options;

      // Générer un message personnalisé basé sur le type
      let message = customMessage || '';

      if (!message) {
        switch (type) {
          case 'payout_received':
            message = `Payout received${
              amount ? ` - ${amount.toFixed(4)} SOL` : ''
            }`;
            break;
          case 'refund_received':
            message = `Refund received${
              amount ? ` - ${amount.toFixed(4)} SOL` : ''
            }`;
            break;
          case 'wallet_connected':
            message = 'Wallet connected';
            break;
          case 'jackpot_won':
            message = `Jackpot won${amount ? ` - ${amount.toFixed(4)} SOL` : ''}`;
            break;
        }
      }

      const notification: Notification = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type,
        title: config.title,
        message,
        timestamp: Date.now(),
        txHash,
        amount,
        team,
      };

      // Keep max 5 notifications, newest at bottom
      state.notifications = [...state.notifications.slice(-4), notification];
    },

    removeNotification: (state, action: PayloadAction<string>) => {
      const id = action.payload;
      state.notifications = state.notifications.filter((n) => n.id !== id);

      // Clear timeout if exists
      if (state.timeouts[id]) {
        clearTimeout(state.timeouts[id]);
        delete state.timeouts[id];
      }
    },

    clearAllNotifications: (state) => {
      // Clear all timeouts
      Object.values(state.timeouts).forEach((timeout) => clearTimeout(timeout));
      state.timeouts = {};
      state.notifications = [];
    },

    setNotificationTimeout: (
      state,
      action: PayloadAction<{
        id: string;
        timeout: NodeJS.Timeout;
      }>,
    ) => {
      const { id, timeout } = action.payload;
      state.timeouts[id] = timeout;
    },
  },
});

export const {
  addNotification,
  removeNotification,
  clearAllNotifications,
  setNotificationTimeout,
} = notificationSlice.actions;

// Selectors
export const selectNotifications = (state: {
  notifications: NotificationState;
}) => state.notifications.notifications;

export const selectNotificationTimeouts = (state: {
  notifications: NotificationState;
}) => state.notifications.timeouts;

export default notificationSlice.reducer;
