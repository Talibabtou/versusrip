import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { logger } from '../lib/logger';
import { AppDispatch, RootState } from '../redux';
import { updateGlobalStats } from '../redux/slices/globalStatsSlice';
import { useAutoFetchRateLimit } from './useRateLimit';

interface LeaderboardEntry {
  wallet: string;
  volume: number;
  rank: number;
}

interface PnLEntry extends LeaderboardEntry {
  gain: number;
  pnl: number;
}

interface RecentMatch {
  id: string;
  redFighter: string;
  blueFighter: string;
  winner: 'red' | 'blue' | null;
  createdAt: string;
}

interface GlobalJackpot {
  jackpotNumber: number;
  amount: number;
  nbUsers: number;
  createdAt: string;
}

interface StatsData {
  leaderboard: {
    volume: LeaderboardEntry[];
    pnl: PnLEntry[];
  };
  recentMatches: RecentMatch[];
  globalJackpots: GlobalJackpot[];
  jackpotBalance: number;
  lastUpdated: string;
}

interface StatsResponse {
  success: boolean;
  data: StatsData;
  cached: boolean;
  timestamp: string;
}

export function useStats() {
  const dispatch = useDispatch<AppDispatch>();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Rate limiting for automatic requests
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  const currentPhase = useSelector(
    (state: RootState) => state.match.currentPhase,
  );

  const fetchStats = async () => {
    // Check rate limiting before making the request
    if (!isAutoFetchAllowed()) {
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch(
        `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/stats`,
      );
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: StatsResponse = await response.json();

      if (data.success) {
        setStats(data.data);
        // Put stats in Redux store for MatchHistory
        dispatch(updateGlobalStats(data.data));
        setLastFetch(new Date());
        setRetryCount(0);
        setError(null);
      } else {
        throw new Error('Failed to fetch stats');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
      logger.error('Error fetching stats', err, {
        component: 'useStats',
        action: 'fetchStats',
        retryCount,
      });

      // Simple retry for network errors
      if (retryCount < 2 && errorMessage.includes('fetch')) {
        setRetryCount((prev) => prev + 1);
        setTimeout(
          () => {
            fetchStats();
          },
          2000 * (retryCount + 1),
        ); // 2s, 4s
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Handle all fetch cases in a single useEffect
  useEffect(() => {
    // Initial fetch on mount
    fetchStats();
  }, []);

  // Auto refresh when phase changes only
  useEffect(() => {
    if (currentPhase) {
      fetchStats();
    }
  }, [currentPhase]);

  // Listen to refresh events
  useEffect(() => {
    const handleStatsRefresh = (_event: CustomEvent) => {
      fetchStats();
    };

    window.addEventListener(
      'stats-refresh-needed',
      handleStatsRefresh as EventListener,
    );

    return () => {
      window.removeEventListener(
        'stats-refresh-needed',
        handleStatsRefresh as EventListener,
      );
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(
      () => {
        fetchStats();
      },
      1 * 60 * 1000,
    ); // 1 minute

    return () => clearInterval(interval);
  }, []);

  // Manual refresh
  const refresh = () => {
    fetchStats();
  };

  return {
    stats,
    isLoading,
    error,
    lastFetch,
    refresh,
  };
}
