import { useEffect, useState } from 'react';

import { useAutoFetchRateLimit } from './useRateLimit';

interface Achievement {
  id: string;
  key: string;
  name: string;
  status: 'unlocked' | 'in_progress' | 'locked';
  progress: number;
  unlockedAt?: string;
  checkType?: string;
  checkField?: string;
  checkValue?: number;
  checkOperator?: string;
}

export const useAchievements = (wallet: string | null) => {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 🔒 Rate limiting pour les requêtes automatiques
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  const fetchAchievements = async () => {
    if (!wallet) return;

    // 🔒 Vérifier le rate limiting avant de faire la requête
    if (!isAutoFetchAllowed()) {
      console.log('🔒 Rate limit reached for achievements fetch, skipping...');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/users/${wallet}/achievements`,
      );
      if (!response.ok) {
        throw new Error('Failed to fetch achievements');
      }

      const data = await response.json();
      setAchievements(data.achievements);
    } catch (error) {
      console.error('Failed to fetch achievements:', error);
      setError(error instanceof Error ? error.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (wallet) {
      fetchAchievements();
    }
  }, [wallet]);

  return {
    achievements,
    loading,
    error,
    refreshAchievements: fetchAchievements,
  };
};
