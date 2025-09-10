"use client";

import { useAchievements } from "@/hooks/useAchievements";
import { useStats } from "@/hooks/useStats";
import { RootState } from "@/redux";
import { useWallet } from "@solana/wallet-adapter-react";
import { memo, useEffect, useState } from "react";
import { useSelector } from "react-redux";

interface LeaderboardProps {
  isExpanded: boolean;
  onToggle: () => void;
  isMobile: boolean;
}

// Placeholder data types
interface VolumeData {
  wallet: string;
  volume: number;
}

interface PnLData {
  wallet: string;
  volume: number;
  gain: number;
  pnl: number;
}

interface UserStats {
  volume: number;
  total_volume: number;
  gain: number;
  nbBets: number;
  winningBets: number;
  winPercentage: number;
  referral_gain?: number;
}

interface BetData {
  b_id: string;
  team: "red" | "blue";
  volume: number;
  won: boolean;
  payout: number | null;
}

interface MatchHistoryData {
  match_id: string;
  red_fighter: string;
  blue_fighter: string;
  winner: "red" | "blue" | null;
  invalid_match: boolean;
  date: string;
  bets: BetData[];
}

interface Achievement {
  key: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  progress: number; // 0-100%
  currentValue: number;
  targetValue: number;
}

// Placeholder data (gardé pour les autres onglets)
const USER_STATS: UserStats = {
  volume: 45.25,
  total_volume: 45.25,
  gain: 52.8,
  nbBets: 12,
  winningBets: 8,
  winPercentage: 66.67,
  referral_gain: 2.5,
};

const MATCH_HISTORY_DATA: MatchHistoryData[] = [
  {
    match_id: "MATCH_001",
    red_fighter: "Ryu",
    blue_fighter: "Ken",
    winner: "red",
    invalid_match: false,
    date: "2024-01-20",
    bets: [
      { b_id: "BT001", team: "red", volume: 3.0, won: true, payout: 4.5 },
      { b_id: "BT002", team: "red", volume: 2.0, won: true, payout: 3.0 },
      { b_id: "BT003", team: "blue", volume: 1.5, won: false, payout: null },
      { b_id: "BT004", team: "blue", volume: 0.5, won: false, payout: null },
    ],
  },
  {
    match_id: "MATCH_002",
    red_fighter: "Chun-Li",
    blue_fighter: "Zangief",
    winner: "blue",
    invalid_match: false,
    date: "2024-01-19",
    bets: [
      { b_id: "BT005", team: "red", volume: 2.0, won: false, payout: null },
      { b_id: "BT006", team: "red", volume: 1.5, won: false, payout: null },
    ],
  },
  {
    match_id: "MATCH_003",
    red_fighter: "Akuma",
    blue_fighter: "Dhalsim",
    winner: "red",
    invalid_match: false,
    date: "2024-01-18",
    bets: [
      { b_id: "BT007", team: "blue", volume: 2.0, won: false, payout: null },
      { b_id: "BT008", team: "red", volume: 1.0, won: true, payout: 2.8 },
      { b_id: "BT009", team: "blue", volume: 1.0, won: false, payout: null },
      { b_id: "BT010", team: "blue", volume: 1.0, won: false, payout: null },
    ],
  },
  {
    match_id: "MATCH_004",
    red_fighter: "Blanka",
    blue_fighter: "Honda",
    winner: null,
    invalid_match: true,
    date: "2024-01-17",
    bets: [
      { b_id: "BT011", team: "blue", volume: 1.5, won: false, payout: 1.5 },
      { b_id: "BT012", team: "blue", volume: 1.0, won: false, payout: 1.0 },
    ],
  },
] as const;

const USER_ACHIEVEMENTS: Achievement[] = [
  // 🏆 DÉBLOQUÉS (7 achievements)
  {
    key: "first_bet",
    name: "Noob",
    description: "Place your first bet on SoltyBet",
    icon: "🆕",
    unlocked: true,
    unlockedAt: "2024-01-15",
    progress: 100,
    currentValue: 12,
    targetValue: 1,
  },
  {
    key: "first_win",
    name: "Only those who play can win",
    description: "Win your first bet",
    icon: "🎯",
    unlocked: true,
    unlockedAt: "2024-01-15",
    progress: 100,
    currentValue: 8,
    targetValue: 1,
  },
  {
    key: "first_loss",
    name: "U will make it back",
    description: "Lose your first bet (don't worry!)",
    icon: "💪",
    unlocked: true,
    unlockedAt: "2024-01-15",
    progress: 100,
    currentValue: 4,
    targetValue: 1,
  },
  {
    key: "volume_1_sol",
    name: "Plankton",
    description: "Bet a total of 1 SOL",
    icon: "🦠",
    unlocked: true,
    unlockedAt: "2024-01-16",
    progress: 100,
    currentValue: 45.25,
    targetValue: 1,
  },
  {
    key: "volume_10_sol",
    name: "Shrimp",
    description: "Bet a total of 10 SOL",
    icon: "🦐",
    unlocked: true,
    unlockedAt: "2024-01-18",
    progress: 100,
    currentValue: 45.25,
    targetValue: 10,
  },
  {
    key: "bets_10",
    name: "Tourist",
    description: "Place 10 bets",
    icon: "🧳",
    unlocked: true,
    unlockedAt: "2024-01-17",
    progress: 100,
    currentValue: 12,
    targetValue: 10,
  },
  {
    key: "has_referrer",
    name: "Smart boy",
    description: "Add a referrer",
    icon: "🧠",
    unlocked: true,
    unlockedAt: "2024-01-15",
    progress: 100,
    currentValue: 1,
    targetValue: 1,
  },

  // ⏳ EN COURS (11 achievements)
  {
    key: "bets_10_win",
    name: "Dopamine shot",
    description: "Win 10 bets",
    icon: "💉",
    unlocked: false,
    progress: 80,
    currentValue: 8,
    targetValue: 10,
  },
  {
    key: "volume_100_sol",
    name: "Dolphin",
    description: "Bet a total of 100 SOL",
    icon: "🐬",
    unlocked: false,
    progress: 45,
    currentValue: 45.25,
    targetValue: 100,
  },
  {
    key: "bets_100",
    name: "Resident",
    description: "Place 100 bets",
    icon: "🏠",
    unlocked: false,
    progress: 12,
    currentValue: 12,
    targetValue: 100,
  },
  {
    key: "win_streak_3",
    name: "Lucky",
    description: "Win 3 bets in a row (different matches)",
    icon: "🍀",
    unlocked: false,
    progress: 67,
    currentValue: 2,
    targetValue: 3,
  },
  {
    key: "win_streak_5",
    name: "Luckier",
    description: "Win 5 bets in a row (different matches)",
    icon: "🎲",
    unlocked: false,
    progress: 40,
    currentValue: 2,
    targetValue: 5,
  },
  {
    key: "referral_gain_0_1",
    name: "U make it back",
    description: "Earn 0.1 SOL from referrals",
    icon: "🔄",
    unlocked: false,
    progress: 50,
    currentValue: 0.05,
    targetValue: 0.1,
  },
  {
    key: "volume_1000_sol",
    name: "WHALE",
    description: "Bet a total of 1000 SOL",
    icon: "🐋",
    unlocked: false,
    progress: 5,
    currentValue: 45.25,
    targetValue: 1000,
  },
  {
    key: "bets_1000",
    name: "Landlord",
    description: "Place 1000 bets",
    icon: "🏢",
    unlocked: false,
    progress: 1,
    currentValue: 12,
    targetValue: 1000,
  },
  {
    key: "win_streak_10",
    name: "Hacker",
    description: "Win 10 bets in a row (different matches)",
    icon: "💻",
    unlocked: false,
    progress: 20,
    currentValue: 2,
    targetValue: 10,
  },
  {
    key: "bets_100_win",
    name: "Dopamine Boost",
    description: "Win 100 bets",
    icon: "🚀",
    unlocked: false,
    progress: 8,
    currentValue: 8,
    targetValue: 100,
  },
  {
    key: "og_user",
    name: "You trust us when no one was",
    description: "OG user - early adopter",
    icon: "👑",
    unlocked: false,
    progress: 100,
    currentValue: 1,
    targetValue: 1,
  },

  // 🔒 VERROUILLÉS (12 achievements)
  {
    key: "ref_code_created",
    name: "Fren",
    description: "Create your referral code",
    icon: "👫",
    unlocked: false,
    progress: 0,
    currentValue: 0,
    targetValue: 1,
  },
  {
    key: "bets_10_loss",
    name: "Hey babe come talk to my parent about how u invest on the blockchain",
    description: "Lose 10 bets",
    icon: "😅",
    unlocked: false,
    progress: 0,
    currentValue: 4,
    targetValue: 10,
  },
  {
    key: "bets_100_loss",
    name: "It's over",
    description: "Lose 100 bets",
    icon: "💀",
    unlocked: false,
    progress: 0,
    currentValue: 4,
    targetValue: 100,
  },
  {
    key: "bets_1000_win",
    name: "Dopamine OD",
    description: "Win 1000 bets",
    icon: "🎭",
    unlocked: false,
    progress: 0,
    currentValue: 8,
    targetValue: 1000,
  },
  {
    key: "bets_1000_loss",
    name: "It's so over",
    description: "Lose 1000 bets",
    icon: "⚰️",
    unlocked: false,
    progress: 0,
    currentValue: 4,
    targetValue: 1000,
  },
  {
    key: "referrals_5",
    name: "Copper Shiller",
    description: "Share ref code to 5 friends",
    icon: "🥉",
    unlocked: false,
    progress: 0,
    currentValue: 0,
    targetValue: 5,
  },
  {
    key: "referrals_10",
    name: "Silver Shiller",
    description: "Share ref code to 10 friends",
    icon: "🥈",
    unlocked: false,
    progress: 0,
    currentValue: 0,
    targetValue: 10,
  },
  {
    key: "referrals_100",
    name: "Gold Shiller",
    description: "Share ref code to 100 friends",
    icon: "🥇",
    unlocked: false,
    progress: 0,
    currentValue: 0,
    targetValue: 100,
  },
  {
    key: "referrals_1000",
    name: "Diamond Shiller",
    description: "Share ref code to 1000 friends",
    icon: "💎",
    unlocked: false,
    progress: 0,
    currentValue: 0,
    targetValue: 1000,
  },
  {
    key: "referral_gain_1",
    name: "LowCurve",
    description: "Earn 1 SOL from referrals",
    icon: "📈",
    unlocked: false,
    progress: 0,
    currentValue: 0.05,
    targetValue: 1,
  },
  {
    key: "referral_gain_10",
    name: "MidCurve",
    description: "Earn 10 SOL from referrals",
    icon: "📊",
    unlocked: false,
    progress: 0,
    currentValue: 0.05,
    targetValue: 10,
  },
  {
    key: "referral_gain_100",
    name: "HighCurve",
    description: "Earn 100 SOL from referrals",
    icon: "🚀",
    unlocked: false,
    progress: 0,
    currentValue: 0.05,
    targetValue: 100,
  },
] as const;

// Helper functions
const formatWallet = (wallet: string) => `${wallet.slice(0, 7)}...`;

// Fonction pour générer une description claire à partir de la clé
const getAchievementDescription = (key: string): string => {
  switch (key) {
    // First time achievements
    case "first_bet":
      return "Place your first bet on SoltyBet";
    case "first_win":
      return "Win your first bet";
    case "first_loss":
      return "Lose your first bet (don't worry!)";

    // Bet count achievements
    case "bets_10":
      return "Place 10 bets";
    case "bets_10_win":
      return "Win 10 bets";
    case "bets_10_loss":
      return "Lose 10 bets";
    case "bets_100":
      return "Place 100 bets";
    case "bets_100_win":
      return "Win 100 bets";
    case "bets_100_loss":
      return "Lose 100 bets";
    case "bets_1000":
      return "Place 1000 bets";
    case "bets_1000_win":
      return "Win 1000 bets";
    case "bets_1000_loss":
      return "Lose 1000 bets";

    // Volume achievements
    case "volume_1_sol":
      return "Bet a total of 1 SOL";
    case "volume_10_sol":
      return "Bet a total of 10 SOL";
    case "volume_100_sol":
      return "Bet a total of 100 SOL";
    case "volume_1000_sol":
      return "Bet a total of 1000 SOL";

    // Referral achievements
    case "has_referrer":
      return "Add a referrer to your account";
    case "ref_code_created":
      return "Create your referral code";
    case "referrals_5":
      return "Share your ref code with 5 friends";
    case "referrals_10":
      return "Share your ref code with 10 friends";
    case "referrals_100":
      return "Share your ref code with 100 friends";
    case "referrals_1000":
      return "Share your ref code with 1000 friends";

    // Referral gain achievements
    case "referral_gain_0_1":
      return "Earn 0.1 SOL from referrals";
    case "referral_gain_1":
      return "Earn 1 SOL from referrals";
    case "referral_gain_10":
      return "Earn 10 SOL from referrals";
    case "referral_gain_100":
      return "Earn 100 SOL from referrals";

    // Win streak achievements
    case "win_streak_3":
      return "Win 3 bets in a row (different matches)";
    case "win_streak_5":
      return "Win 5 bets in a row (different matches)";
    case "win_streak_10":
      return "Win 10 bets in a row (different matches)";

    // Special achievements
    case "og_user":
      return "OG";
    case "once_in_lifetime":
      return "Bet on a match with odds > 15:1";

    default:
      return `Complete: ${key.replace(/_/g, " ")}`;
  }
};

// Fonction pour agréger les bets par couleur pour un match
const aggregateBetsByColor = (matches: any[]) => {
  const aggregatedMatches = new Map();

  matches.forEach((match) => {
    const key = match.matchId;

    if (!aggregatedMatches.has(key)) {
      // Créer une nouvelle entrée agrégée
      aggregatedMatches.set(key, {
        matchId: match.matchId,
        date: match.date,
        redFighter: match.redFighter,
        blueFighter: match.blueFighter,
        winner: match.winner,
        redBets: 0,
        blueBets: 0,
        redPayout: 0,
        bluePayout: 0,
        totalBetAmount: 0,
        totalPayout: 0,
        bets: [], // Garder tous les bets individuels pour debug
      });
    }

    const aggregated = aggregatedMatches.get(key);

    // Ajouter les bets par couleur
    if (match.betTeam === "red") {
      aggregated.redBets += match.betAmount;
      aggregated.redPayout += match.payout || 0;
    } else if (match.betTeam === "blue") {
      aggregated.blueBets += match.betAmount;
      aggregated.bluePayout += match.payout || 0;
    }

    aggregated.totalBetAmount += match.betAmount;
    aggregated.totalPayout += match.payout || 0;
    aggregated.bets.push(match);
  });

  return Array.from(aggregatedMatches.values());
};

// Memoized component to prevent unnecessary re-renders when props haven't changed
export const Leaderboard = memo(function Leaderboard({
  isExpanded,
  onToggle,
  isMobile,
}: LeaderboardProps) {
  const { connected, publicKey } = useWallet();
  const { stats, isLoading, error } = useStats();

  // ✅ UTILISER REDUX DIRECT : Plus de fetchs multiples !
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats
  );
  const userStatsLoading = useSelector(
    (state: RootState) => state.userStats.isLoading
  );
  const { achievements, loading: achievementsLoading } = useAchievements(
    publicKey?.toString() || null
  );
  const [activeTab, setActiveTab] = useState<
    "volume" | "pnl" | "user" | "history" | "achievements"
  >("volume");
  const [showContent, setShowContent] = useState(false);

  // Handle close with smooth retracting
  const handleToggle = () => {
    if (isExpanded) {
      // Start fade-out first
      setShowContent(false);
      // Delay width collapse to let fade-out be well visible
      setTimeout(() => {
        onToggle();
      }, 150); // Longer delay for smoother transition
    } else {
      // Opening: trigger immediately
      onToggle();
    }
  };

  // Handle content visibility with smooth transitions
  useEffect(() => {
    if (isExpanded) {
      // Wait for expansion animation to complete (100ms)
      const timer = setTimeout(() => {
        setShowContent(true);
      }, 100);
      return () => clearTimeout(timer);
    } else {
      // Hide content immediately when collapsing starts
      setShowContent(false);
    }
  }, [isExpanded]);

  // Render functions for each tab
  const renderVolumeTab = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 text-xs text-gray-400 font-semibold px-2">
        <span>Wallet</span>
        <span className="text-right">Volume (SOL)</span>
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-gray-400">
          <div className="animate-spin text-2xl mb-2">⏳</div>
          Loading leaderboard...
        </div>
      ) : error ? (
        <div className="text-center py-8 text-red-400">
          <div className="text-2xl mb-2">❌</div>
          Error loading data
        </div>
      ) : stats?.leaderboard.volume && stats.leaderboard.volume.length > 0 ? (
        stats.leaderboard.volume.map((item, index) => (
          <div
            key={index}
            className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm hover:bg-gray-800/70 transition-colors"
          >
            <span className="text-gray-300 truncate">
              {formatWallet(item.wallet)}
            </span>
            <span className="text-right text-green-400 font-mono">
              {item.volume.toFixed(2)}
            </span>
          </div>
        ))
      ) : (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">📊</div>
          No volume data available
        </div>
      )}
    </div>
  );

  const renderPnLTab = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 text-xs text-gray-400 font-semibold px-2">
        <span>Wallet</span>
        <span className="text-right">PnL (SOL)</span>
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-gray-400">
          <div className="animate-spin text-2xl mb-2">⏳</div>
          Loading leaderboard...
        </div>
      ) : error ? (
        <div className="text-center py-8 text-red-400">
          <div className="text-2xl mb-2">❌</div>
          Error loading data
        </div>
      ) : stats?.leaderboard.pnl && stats.leaderboard.pnl.length > 0 ? (
        stats.leaderboard.pnl.map((item, index) => (
          <div
            key={index}
            className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm hover:bg-gray-800/70 transition-colors"
          >
            <span className="text-gray-300 truncate">
              {formatWallet(item.wallet)}
            </span>
            <span
              className={`text-right font-mono ${
                item.pnl >= 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {item.pnl.toFixed(2)}
            </span>
          </div>
        ))
      ) : (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">📊</div>
          No PnL data available
        </div>
      )}
    </div>
  );

  const renderUserStats = () => {
    // Debug logs

    if (userStatsLoading) {
      return (
        <div className="text-center py-8 text-gray-400">
          <div className="animate-spin text-2xl mb-2">⏳</div>
          Loading your stats...
        </div>
      );
    }

    if (!userStats) {
      return (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">👤</div>
          <div>Connect your wallet to see your stats</div>
          <div className="text-xs text-gray-500 mt-2">
            Debug: connected={connected.toString()}, loading=
            {userStatsLoading.toString()}
          </div>
        </div>
      );
    }

    const profit = userStats.totalGain - userStats.totalVolume;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Total Volume:</span>
          <span className="text-right text-green-400 font-mono">
            {userStats.totalVolume.toFixed(2)} SOL
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Total Gain:</span>
          <span className="text-right text-green-400 font-mono">
            {userStats.totalGain.toFixed(2)} SOL
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">PnL:</span>
          <span
            className={`text-right font-mono ${
              profit >= 0 ? "text-green-400" : "text-red-400"
            }`}
          >
            {profit.toFixed(2)} SOL
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Bets:</span>
          <span className="text-right text-white font-mono">
            {userStats.nbBets}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Win %:</span>
          <span className="text-right text-blue-400 font-mono">
            {userStats.winPercentage.toFixed(2)}%
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Referral Gain:</span>
          <span className="text-right text-purple-400 font-mono">
            {userStats.referralGain.toFixed(2)} SOL
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Ref Count:</span>
          <span className="text-right text-blue-400 font-mono">
            {userStats.refCount}
          </span>
        </div>
      </div>
    );
  };

  const renderAchievements = () => {
    if (!connected) {
      return (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">🔒</div>
          <p className="text-gray-400">
            Connect your wallet to see your achievements
          </p>
        </div>
      );
    }

    if (achievementsLoading) {
      return (
        <div className="text-center py-8">
          <div className="animate-spin text-4xl mb-4">⏳</div>
          <p className="text-gray-400">Loading achievements...</p>
        </div>
      );
    }

    if (achievements.length === 0) {
      return (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">🏆</div>
          <p className="text-gray-400">No achievements available</p>
          <p className="text-sm text-gray-500 mt-2">
            Start betting to unlock achievements!
          </p>
        </div>
      );
    }

    // Séparer les achievements par statut
    const unlockedAchievements = achievements.filter(
      (a) => a.status === "unlocked"
    );
    const lockedAchievements = achievements.filter(
      (a) => a.status === "locked"
    );

    return (
      <div className="space-y-4">
        {/* Statistiques d'achievements */}
        <div className="bg-gray-800/50 rounded-lg p-3 mb-4">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="text-lg font-bold text-green-400">
                {unlockedAchievements.length}
              </div>
              <div className="text-xs text-gray-400">Unlocked</div>
            </div>
            <div>
              <div className="text-lg font-bold text-gray-400">
                {lockedAchievements.length}
              </div>
              <div className="text-xs text-gray-400">Locked</div>
            </div>
          </div>
        </div>

        {/* Achievements débloqués */}
        {unlockedAchievements.length > 0 && (
          <div>
            <div className="text-sm font-semibold text-green-400 mb-2 flex items-center gap-2">
              🏆 Unlocked ({unlockedAchievements.length})
            </div>
            <div className="space-y-2">
              {unlockedAchievements.map((achievement) => (
                <div
                  key={achievement.id}
                  className="bg-green-900/20 border border-green-600/30 rounded-lg p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="text-2xl flex-shrink-0">🏆</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-green-300 text-sm">
                          {achievement.name}
                        </span>
                      </div>
                      <div className="text-xs text-green-200/80 mb-2">
                        {getAchievementDescription(achievement.key)}
                      </div>
                      <div className="text-xs text-green-400/60">
                        Unlocked on{" "}
                        {achievement.unlockedAt
                          ? new Date(
                              achievement.unlockedAt
                            ).toLocaleDateString()
                          : "Unknown date"}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Achievements verrouillés (quelques-uns) */}
        {lockedAchievements.length > 0 && (
          <div>
            <div className="text-sm font-semibold text-gray-400 mb-2 flex items-center gap-2">
              🔒 Locked ({lockedAchievements.length})
            </div>
            <div className="space-y-2">
              {lockedAchievements.map((achievement) => (
                <div
                  key={achievement.id}
                  className="bg-gray-800/30 border border-gray-600/30 rounded-lg p-3 opacity-60"
                >
                  <div className="flex items-start gap-3">
                    <div className="text-2xl flex-shrink-0 grayscale">🔒</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-gray-300 text-sm">
                          {achievement.name}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400">
                        {getAchievementDescription(achievement.key)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderHistory = () => {
    // 🔍 DEBUG : Log des données reçues

    if (!userStats?.recentMatches || userStats.recentMatches.length === 0) {
      return (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">📊</div>
          <div>No betting history available</div>
          <div className="text-xs text-gray-500 mt-2">
            Start betting to see your match history here!
          </div>
          {/* 🔍 DEBUG INFO */}
          <div className="text-xs text-red-400 mt-4 p-2 bg-red-900/20 rounded">
            Debug: userStats={!!userStats}, recentMatches=
            {userStats?.recentMatches?.length || 0}
          </div>
        </div>
      );
    }

    // Agréger les bets par couleur côté frontend
    const aggregatedMatches = aggregateBetsByColor(userStats.recentMatches);

    return (
      <div className="space-y-3 relative">
        {aggregatedMatches.map((match, matchIndex) => {
          const totalBet = match.totalBetAmount;
          const totalPayout = match.totalPayout;
          const netResult = totalPayout - totalBet;

          // Détecter si c'est un refund en utilisant le champ invalidMatch du backend
          const isRefund = match.bets.some(
            (bet: any) => bet.invalidMatch === true
          );

          // Si c'est un refund, afficher une version simplifiée
          if (isRefund) {
            return (
              <div
                key={matchIndex}
                className="bg-gray-800/50 rounded-lg p-3 hover:bg-gray-800/70 transition-colors"
              >
                {/* Refund Header - Date + Status */}
                <div className="flex items-center justify-center mb-3 pb-2 border-b border-gray-700/50">
                  <div className="bg-orange-900/30 text-orange-400 text-xs px-3 py-1 rounded font-semibold">
                    REFUND
                  </div>
                </div>

                {/* Fighters du match */}
                <div className="flex items-center justify-center gap-3 mb-4">
                  <span className="text-sm font-semibold text-red-400/70">
                    {match.redFighter}
                  </span>
                  <span className="text-gray-400 text-xs font-medium">VS</span>
                  <span className="text-sm font-semibold text-blue-400/70">
                    {match.blueFighter}
                  </span>
                </div>

                {/* Refund Info */}
                <div className="text-center mb-3">
                  <div className="text-2xl mb-2">💰</div>
                  <div className="text-white font-mono font-semibold text-lg">
                    {totalBet.toFixed(2)} SOL
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    Bet amount refunded
                  </div>
                </div>

                {/* Transaction Links */}
                <div className="mt-3 pt-3 border-t border-gray-700/50">
                  <div className="text-xs text-gray-400 mb-2 text-center">
                    Transaction Links
                  </div>
                  <div className="flex justify-center gap-2">
                    {match.bets.map((bet: any, betIndex: number) => (
                      <div key={betIndex} className="flex gap-1">
                        {bet.txIn && (
                          <a
                            href={`https://solscan.io/tx/${bet.txIn}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-2 py-1 rounded transition-colors"
                          >
                            Tx In
                          </a>
                        )}
                        {bet.txOut && (
                          <a
                            href={`https://solscan.io/tx/${bet.txOut}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-green-600 hover:bg-green-700 text-white text-xs px-2 py-1 rounded transition-colors"
                          >
                            Tx Out
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          }

          // Version normale pour les non-refunds
          return (
            <div
              key={matchIndex}
              className="bg-gray-800/50 rounded-lg p-3 hover:bg-gray-800/70 transition-colors"
            >
              {/* Match Header - Date + Status */}
              <div className="flex items-center justify-center mb-3 pb-2 border-b border-gray-700/50">
                <div
                  className={`text-xs px-3 py-1 rounded font-semibold ${
                    netResult > 0
                      ? "bg-green-900/30 text-green-400"
                      : "bg-red-900/30 text-red-400"
                  }`}
                >
                  {netResult > 0
                    ? `+${netResult.toFixed(4)} SOL`
                    : `${netResult.toFixed(4)} SOL`}
                </div>
              </div>

              {/* Fighters avec leurs couleurs */}
              <div className="flex items-center justify-center gap-3 mb-4">
                <span
                  className={`text-sm font-semibold ${
                    match.winner === "red" ? "text-red-400" : "text-red-400/70"
                  }`}
                >
                  {match.redFighter}
                </span>
                <span className="text-gray-400 text-xs font-medium">VS</span>
                <span
                  className={`text-sm font-semibold ${
                    match.winner === "blue"
                      ? "text-blue-400"
                      : "text-blue-400/70"
                  }`}
                >
                  {match.blueFighter}
                </span>
                {match.winner && (
                  <span className="text-xs text-gray-400 ml-2 px-2 py-1 bg-gray-700/30 rounded">
                    🏆 {match.winner.toUpperCase()} WINS
                  </span>
                )}
              </div>

              {/* Résumé des paris par couleur */}
              <div className="space-y-3 mb-3">
                {/* RED Team */}
                {match.redBets > 0 && (
                  <div className="bg-red-900/20 border border-red-600/30 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-red-400 font-semibold">
                        RED TEAM
                      </span>
                      <span className="text-xs text-gray-400">
                        {match.redBets.toFixed(2)} SOL
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className="text-gray-400">Result:</span>
                      <span
                        className={
                          match.redPayout > 0
                            ? "text-green-400"
                            : "text-red-400"
                        }
                      >
                        {match.redPayout > 0
                          ? `+${match.redPayout.toFixed(4)} SOL`
                          : `-${match.redBets.toFixed(2)} SOL`}
                      </span>
                    </div>

                    {/* Transaction Links pour RED TEAM */}
                    <div className="border-t border-red-600/30 pt-2">
                      <div className="text-xs text-red-400 mb-2">
                        Transactions:
                      </div>
                      <div className="space-y-2">
                        {/* Récupérer tous les bets RED */}
                        {match.bets
                          .filter((bet: any) => bet.betTeam === "red")
                          .map((bet: any, betIndex: number) => (
                            <div
                              key={betIndex}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-gray-400">
                                Bet {betIndex + 1}:
                              </span>
                              <div className="flex gap-1">
                                {bet.txIn && (
                                  <a
                                    href={`https://solscan.io/tx/${bet.txIn}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-2 py-1 rounded transition-colors"
                                  >
                                    Tx In
                                  </a>
                                )}
                                {/* Pour les bets RED, on peut avoir un txOut commun si gagnant */}
                                {bet.txOut && match.redPayout > 0 && (
                                  <a
                                    href={`https://solscan.io/tx/${bet.txOut}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-green-600 hover:bg-green-700 text-white text-xs px-2 py-1 rounded transition-colors"
                                  >
                                    Tx Out
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* BLUE Team */}
                {match.blueBets > 0 && (
                  <div className="bg-blue-900/20 border border-blue-600/30 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-blue-400 font-semibold">
                        BLUE TEAM
                      </span>
                      <span className="text-xs text-gray-400">
                        {match.blueBets.toFixed(2)} SOL
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className="text-gray-400">Result:</span>
                      <span
                        className={
                          match.bluePayout > 0
                            ? "text-green-400"
                            : "text-red-400"
                        }
                      >
                        {match.bluePayout > 0
                          ? `+${match.bluePayout.toFixed(4)} SOL`
                          : `-${match.blueBets.toFixed(2)} SOL`}
                      </span>
                    </div>

                    {/* Transaction Links pour BLUE TEAM */}
                    <div className="border-t border-blue-600/30 pt-2">
                      <div className="text-xs text-blue-400 mb-2">
                        Transactions:
                      </div>
                      <div className="space-y-2">
                        {/* Récupérer tous les bets BLUE */}
                        {match.bets
                          .filter((bet: any) => bet.betTeam === "blue")
                          .map((bet: any, betIndex: number) => (
                            <div
                              key={betIndex}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-gray-400">
                                Bet {betIndex + 1}:
                              </span>
                              <div className="flex gap-1">
                                {bet.txIn && (
                                  <a
                                    href={`https://solscan.io/tx/${bet.txIn}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-2 py-1 rounded transition-colors"
                                  >
                                    Tx In
                                  </a>
                                )}
                                {/* Pour les bets BLUE, on peut avoir un txOut commun si gagnant */}
                                {bet.txOut && match.bluePayout > 0 && (
                                  <a
                                    href={`https://solscan.io/tx/${bet.txOut}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-green-600 hover:bg-green-700 text-white text-xs px-2 py-1 rounded transition-colors"
                                  >
                                    Tx Out
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Match Summary */}
              <div className="mt-3 pt-3 border-t border-gray-700/50">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="text-center">
                    <div className="text-gray-400 mb-1">Total Bet</div>
                    <div className="text-white font-mono font-semibold">
                      {totalBet.toFixed(4)} SOL
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-gray-400 mb-1">Total Payout</div>
                    <div className="text-white font-mono font-semibold">
                      {totalPayout.toFixed(4)} SOL
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // On mobile, always show full content
  if (isMobile) {
    return (
      <div className="bg-gray-900/80 rounded-lg h-full flex flex-col">
        {/* Header with tabs */}
        <div className="p-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold mb-3">📊 Stats</h2>
          <div className="flex gap-1 bg-gray-800/50 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab("volume")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "volume"
                  ? "bg-white text-gray-900 shadow-md"
                  : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
              }`}
            >
              Volume
            </button>
            <button
              onClick={() => setActiveTab("pnl")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "pnl"
                  ? "bg-white text-gray-900 shadow-md"
                  : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
              }`}
            >
              PnL
            </button>
            {connected && (
              <>
                <div className="w-0.5 h-6 bg-gray-500 mx-2 self-center rounded-full"></div>
                <button
                  onClick={() => setActiveTab("user")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "user"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  My Stats
                </button>
                <button
                  onClick={() => setActiveTab("history")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "history"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  History
                </button>
                <button
                  onClick={() => setActiveTab("achievements")}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "achievements"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  🏆
                </button>
              </>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 scrollbar-hide relative">
          {activeTab === "volume" && renderVolumeTab()}
          {activeTab === "pnl" && renderPnLTab()}
          {activeTab === "user" && connected && renderUserStats()}
          {activeTab === "history" && connected && renderHistory()}
          {activeTab === "achievements" && connected && renderAchievements()}
        </div>
      </div>
    );
  }

  // On desktop, show as overlay with toggle
  return (
    <div
      className={`h-full flex flex-col ${
        isExpanded ? "bg-gray-900/80 rounded-lg" : ""
      }`}
    >
      {/* Header with tabs - only show when content should be visible */}
      {isExpanded && (
        <div
          className={`p-4 border-b border-gray-800 transition-opacity duration-300 ${
            showContent ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold">📊 Stats</h2>
            <button
              onClick={handleToggle}
              className="p-2 rounded-lg bg-gray-700 hover:bg-gray-600 transition-colors"
            >
              ◀
            </button>
          </div>
          <div className="flex gap-1 bg-gray-800/50 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab("volume")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "volume"
                  ? "bg-white text-gray-900 shadow-md"
                  : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
              }`}
            >
              Volume
            </button>
            <button
              onClick={() => setActiveTab("pnl")}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === "pnl"
                  ? "bg-white text-gray-900 shadow-md"
                  : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
              }`}
            >
              PnL
            </button>
            {connected && (
              <>
                <div className="w-0.5 h-6 bg-gray-500 mx-2 self-center rounded-full"></div>
                <button
                  onClick={() => setActiveTab("user")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "user"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  My Stats
                </button>
                <button
                  onClick={() => setActiveTab("history")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "history"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  History
                </button>
                <button
                  onClick={() => setActiveTab("achievements")}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === "achievements"
                      ? "bg-white text-gray-900 shadow-md"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-700/50"
                  }`}
                >
                  🏆
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Content - only show when expanded but with smooth retracting */}
      {isExpanded && (
        <div
          className={`flex-1 overflow-y-auto overflow-x-hidden p-4 scrollbar-hide relative transition-opacity duration-300 ${
            showContent ? "opacity-100" : "opacity-0"
          }`}
        >
          {activeTab === "volume" && renderVolumeTab()}
          {activeTab === "pnl" && renderPnLTab()}
          {activeTab === "user" && connected && renderUserStats()}
          {activeTab === "history" && connected && renderHistory()}
          {activeTab === "achievements" && connected && renderAchievements()}
        </div>
      )}

      {/* Toggle button when collapsed - just a visible arrow floating over stream */}
      {!isExpanded && (
        <div className="h-full w-2 flex items-center justify-center">
          <button
            onClick={onToggle}
            className="w-10 h-10 flex items-center justify-center hover:scale-110 transition-transform group ml-15 z-50 relative cursor-pointer"
          >
            <div className="text-3xl text-white drop-shadow-lg group-hover:text-yellow-300 transition-colors">
              🏆
            </div>
          </button>
        </div>
      )}
    </div>
  );
});
