import { configureStore } from '@reduxjs/toolkit';

import achievementReducer from './slices/achievementSlice';
import chatReducer from './slices/chatSlice';
import connectionReducer from './slices/connectionSlice';
import globalStatsReducer from './slices/globalStatsSlice';
import matchResolutionReducer from './slices/matchResolutionSlice';
import matchReducer from './slices/matchSlice';
import notificationReducer from './slices/notificationSlice';
import userBetsReducer from './slices/userBetsSlice';
import usersReducer from './slices/usersSlice';
import userStatsReducer from './slices/userStatsSlice';

// Main Redux store configuration with modular slices
export const store = configureStore({
  reducer: {
    connection: connectionReducer, // Infrastructure SSE
    match: matchReducer, // Données de match
    users: usersReducer, // Données utilisateurs

    achievements: achievementReducer, // Système achievements
    userBets: userBetsReducer, // Bets de l'utilisateur et infos personnelles
    userStats: userStatsReducer, // Stats utilisateur centralisées
    globalStats: globalStatsReducer, // Stats globales (leaderboard + match history)
    matchResolution: matchResolutionReducer, // Résolution de match (refund/payout)
    notifications: notificationReducer, // Système de notifications
    chat: chatReducer, // Chat messages (in-memory)
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore non-serializable values for SSE timestamps
        ignoredActions: ['match/setPhase', 'users/setConnectedUsers'],
        ignoredPaths: [
          'match.lastUpdate',
          'users.lastUpdate',
          'referral.lastUpdate',
          'achievements.lastUpdate',
          'notifications.timeouts',
        ],
      },
    }),
});

// TypeScript types
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Re-export everything for easy imports
export * from './hooks';
export * from './hooks/specialized';
export * from './provider';
export * from './slices/achievementSlice';
export * from './slices/connectionSlice';
export * from './slices/globalStatsSlice';
export * from './slices/matchResolutionSlice';
export * from './slices/matchSlice';
export {
  addNotification,
  clearAllNotifications as clearAllNotificationsAction,
  type Notification,
  NOTIFICATION_TYPES,
  type NotificationType,
  removeNotification as removeNotificationAction,
  selectNotifications,
  selectNotificationTimeouts,
  setNotificationTimeout,
} from './slices/notificationSlice';
export * from './slices/userBetsSlice';
export * from './slices/usersSlice';
export * from './slices/userStatsSlice';
export * from './types';
