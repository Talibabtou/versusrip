import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppDispatch, RootState } from '../redux';
import { updateGlobalStats } from '../redux/slices/globalStatsSlice';
import { useAutoFetchRateLimit } from './useRateLimit';

// Types basés sur l'API backend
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

  // 🔒 Rate limiting pour les requêtes automatiques
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  // 🔥 OPTIMISÉ : Écouter SEULEMENT la phase et les stats globales
  const globalStats = useSelector((state: RootState) => state.globalStats);
  const currentPhase = useSelector(
    (state: RootState) => state.match.currentPhase,
  );

  const fetchStats = async () => {
    // 🔒 Vérifier le rate limiting avant de faire la requête
    if (!isAutoFetchAllowed()) {
      console.log('🔒 Rate limit reached for stats fetch, skipping...');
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
        // ✅ Mettre les stats dans le store Redux pour MatchHistory
        dispatch(updateGlobalStats(data.data));
        setLastFetch(new Date());
        setRetryCount(0); // ✅ Reset du retry count en cas de succès
        setError(null); // ✅ Clear l'erreur en cas de succès
      } else {
        throw new Error('Failed to fetch stats');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
      console.error('❌ Error fetching stats:', err);

      // ✅ IMPROVEMENT: Simple retry for network errors
      if (retryCount < 2 && errorMessage.includes('fetch')) {
        console.log(`🔄 Retry attempt ${retryCount + 1}/2...`);
        setRetryCount((prev) => prev + 1);
        setTimeout(
          () => {
            fetchStats();
          },
          2000 * (retryCount + 1),
        ); // 2s, 4s
      }
    } finally {
      setIsLoading(false); // ✅ IMPORTANT: Always unblock loading state
    }
  };

  // 🔄 UNIFIED FETCH: Handle all fetch cases in a single useEffect
  useEffect(() => {
    // Initial fetch on mount
    fetchStats();
  }, []);

  // 🔄 AUTO REFRESH WHEN PHASE CHANGES ONLY
  useEffect(() => {
    if (currentPhase) {
      fetchStats();
    }
  }, [currentPhase]);

  // 🔄 LISTEN TO REFRESH EVENTS
  useEffect(() => {
    const handleStatsRefresh = (event: CustomEvent) => {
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

  // Auto refresh every 10 minutes (fallback) - moins agressif
  useEffect(() => {
    const interval = setInterval(
      () => {
        fetchStats();
      },
      10 * 60 * 1000,
    ); // 10 minutes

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
