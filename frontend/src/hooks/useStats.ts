import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../redux";
import { useAutoFetchRateLimit } from "./useRateLimit";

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
  winner: "red" | "blue" | null;
  createdAt: string;
}

interface StatsData {
  leaderboard: {
    volume: LeaderboardEntry[];
    pnl: PnLEntry[];
  };
  recentMatches: RecentMatch[];
  lastUpdated: string;
}

interface StatsResponse {
  success: boolean;
  data: StatsData;
  cached: boolean;
  timestamp: string;
}

export function useStats() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);

  // 🔒 Rate limiting pour les requêtes automatiques
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  // 🔥 OPTIMISÉ : Écouter SEULEMENT la phase et les stats globales
  const globalStats = useSelector((state: RootState) => state.globalStats);
  const currentPhase = useSelector(
    (state: RootState) => state.match.currentPhase
  );

  const fetchStats = async () => {
    // 🔒 Vérifier le rate limiting avant de faire la requête
    if (!isAutoFetchAllowed()) {
      console.log("🔒 Rate limit reached for stats fetch, skipping...");
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch("http://localhost:3001/api/stats");
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: StatsResponse = await response.json();

      if (data.success) {
        setStats(data.data);
        setLastFetch(new Date());
      } else {
        throw new Error("Failed to fetch stats");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      setError(errorMessage);
      console.error("❌ Error fetching stats:", err);
    } finally {
      setIsLoading(false);
    }
  };

  // 🔄 FETCH UNIFIÉ : Gérer tous les cas de fetch en un seul useEffect
  useEffect(() => {
    // Fetch initial au montage
    fetchStats();
  }, []);

  // 🔄 REFRESH AUTOMATIQUE QUAND LA PHASE OU LES STATS GLOBALES CHANGENT
  useEffect(() => {
    if (currentPhase || globalStats) {
      fetchStats();
    }
  }, [currentPhase, globalStats]);

  // 🔄 ÉCOUTER LES ÉVÉNEMENTS DE REFRESH
  useEffect(() => {
    const handleStatsRefresh = (event: CustomEvent) => {
      fetchStats();
    };

    window.addEventListener(
      "stats-refresh-needed",
      handleStatsRefresh as EventListener
    );

    return () => {
      window.removeEventListener(
        "stats-refresh-needed",
        handleStatsRefresh as EventListener
      );
    };
  }, []);

  // Refresh automatique toutes les 5 minutes (fallback)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchStats();
    }, 5 * 60 * 1000); // 5 minutes

    return () => clearInterval(interval);
  }, []);

  // Refresh manuel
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
