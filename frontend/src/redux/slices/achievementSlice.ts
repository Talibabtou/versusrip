import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface Achievement {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: string;
  rewardType?: string;
  rewardValue?: number;
  unlockedAt?: string;
}

export interface AchievementProgress {
  achievementKey: string;
  currentValue: number;
  targetValue: number;
  unlocked: boolean;
  progress: number; // 0-100%
}

export interface AchievementNotification extends Achievement {
  id: string;
  showTime: number; // Timestamp when notification should be shown
}

export interface AchievementState {
  unlockedAchievements: Achievement[];
  allProgress: AchievementProgress[];
  pendingNotifications: AchievementNotification[];
  isLoading: boolean;
  lastUpdate: number;
}

const initialState: AchievementState = {
  unlockedAchievements: [],
  allProgress: [],
  pendingNotifications: [],
  isLoading: false,
  lastUpdate: 0,
};

const achievementSlice = createSlice({
  name: 'achievements',
  initialState,
  reducers: {
    setUnlockedAchievements: (state, action: PayloadAction<Achievement[]>) => {
      state.unlockedAchievements = action.payload;
      state.lastUpdate = Date.now();
    },

    setAchievementProgress: (
      state,
      action: PayloadAction<AchievementProgress[]>,
    ) => {
      state.allProgress = action.payload;
      state.lastUpdate = Date.now();
    },

    addNewAchievement: (state, action: PayloadAction<Achievement>) => {
      const achievement = action.payload;

      // Ajouter aux achievements débloqués
      state.unlockedAchievements.unshift(achievement);

      // Ajouter à la queue de notifications
      state.pendingNotifications.push({
        ...achievement,
        showTime: Date.now() + 1000, // Délai de 1s
      });

      // Mettre à jour la progression
      const progressIndex = state.allProgress.findIndex(
        (p) => p.achievementKey === achievement.key,
      );
      if (progressIndex >= 0) {
        state.allProgress[progressIndex].unlocked = true;
        state.allProgress[progressIndex].progress = 100;
      }

      state.lastUpdate = Date.now();
    },

    removeNotification: (state, action: PayloadAction<string>) => {
      const achievementId = action.payload;
      state.pendingNotifications = state.pendingNotifications.filter(
        (n) => n.id !== achievementId,
      );
    },

    clearAllNotifications: (state) => {
      state.pendingNotifications = [];
    },

    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    updateProgress: (
      state,
      action: PayloadAction<{ key: string; currentValue: number }>,
    ) => {
      const { key, currentValue } = action.payload;
      const progressIndex = state.allProgress.findIndex(
        (p) => p.achievementKey === key,
      );

      if (progressIndex >= 0) {
        const progress = state.allProgress[progressIndex];
        progress.currentValue = currentValue;
        progress.progress = Math.min(
          100,
          (currentValue / progress.targetValue) * 100,
        );
      }
    },
  },
});

export const {
  setUnlockedAchievements,
  setAchievementProgress,
  addNewAchievement,
  removeNotification,
  clearAllNotifications,
  setLoading,
  updateProgress,
} = achievementSlice.actions;

export default achievementSlice.reducer;
