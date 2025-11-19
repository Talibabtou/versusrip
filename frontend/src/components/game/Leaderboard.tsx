'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import Image from 'next/image';
import { memo, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { useAchievements } from '@/hooks/useAchievements';
import { useStats } from '@/hooks/useStats';
import { formatDisplayName } from '@/lib/utils';
import {
  RootState,
  selectGlobalJackpots,
  selectGlobalStatsError,
  selectGlobalStatsLoading,
} from '@/redux';
import { fetchSNSDomains, getDisplayDomain } from '@/services/snsService';

interface LeaderboardProps {
  isExpanded: boolean;
  onToggle: () => void;
  isMobile: boolean;
}

// Helper functions
const formatFighterName = (name: string) =>
  name.length > 10 ? `${name.slice(0, 10)}...` : name;

// Memoized component to display wallet address with SNS support
const WalletDisplay = memo(function WalletDisplay({
  wallet,
  snsDomain,
}: {
  wallet: string;
  snsDomain?: string | null;
}) {
  const displayName = formatDisplayName(wallet, snsDomain);
  const isSNS = !!snsDomain;

  return (
    <span
      className={`truncate ${isSNS ? 'text-white font-medium' : 'text-gray-300'}`}
      title={isSNS ? displayName : wallet}
    >
      {displayName}
    </span>
  );
});

// Fonction pour générer une description claire à partir de la clé
const getAchievementDescription = (key: string): string => {
  switch (key) {
    // First time achievements
    case 'first_bet':
      return 'Place your first bet on Versus';
    case 'first_win':
      return 'Win your first bet';
    case 'first_loss':
      return "Lose your first bet (don't worry!)";

    // Bet count achievements
    case 'bets_10':
      return 'Place 10 bets';
    case 'bets_10_win':
      return 'Win 10 bets';
    case 'bets_10_loss':
      return 'Lose 10 bets';
    case 'bets_100':
      return 'Place 100 bets';
    case 'bets_100_win':
      return 'Win 100 bets';
    case 'bets_100_loss':
      return 'Lose 100 bets';
    case 'bets_1000':
      return 'Place 1000 bets';
    case 'bets_1000_win':
      return 'Win 1000 bets';
    case 'bets_1000_loss':
      return 'Lose 1000 bets';

    // Volume achievements
    case 'volume_1_sol':
      return 'Bet a total of 1 SOL';
    case 'volume_10_sol':
      return 'Bet a total of 10 SOL';
    case 'volume_100_sol':
      return 'Bet a total of 100 SOL';
    case 'volume_1000_sol':
      return 'Bet a total of 1000 SOL';

    // Referral achievements
    case 'has_referrer':
      return 'Add a referrer to your account';
    case 'ref_code_created':
      return 'Create your referral code';
    case 'referrals_5':
      return 'Share your ref code with 5 friends';
    case 'referrals_10':
      return 'Share your ref code with 10 friends';
    case 'referrals_100':
      return 'Share your ref code with 100 friends';
    case 'referrals_1000':
      return 'Share your ref code with 1000 friends';

    // Referral gain achievements
    case 'referral_gain_0_1':
      return 'Earn 0.1 SOL from referrals';
    case 'referral_gain_1':
      return 'Earn 1 SOL from referrals';
    case 'referral_gain_10':
      return 'Earn 10 SOL from referrals';
    case 'referral_gain_100':
      return 'Earn 100 SOL from referrals';

    // Win streak achievements
    case 'win_streak_3':
      return 'Win 3 bets in a row (different matches)';
    case 'win_streak_5':
      return 'Win 5 bets in a row (different matches)';
    case 'win_streak_10':
      return 'Win 10 bets in a row (different matches)';

    // Special achievements
    case 'og_user':
      return 'OG';

    default:
      return `Complete: ${key.replace(/_/g, ' ')}`;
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
        bets: [],
      });
    }

    const aggregated = aggregatedMatches.get(key);

    // Ajouter les bets par couleur
    if (match.betTeam === 'red') {
      aggregated.redBets += match.betAmount;
      aggregated.redPayout += match.payout || 0;
    } else if (match.betTeam === 'blue') {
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
    (state: RootState) => state.userStats.userStats,
  );
  const userStatsLoading = useSelector(
    (state: RootState) => state.userStats.isLoading,
  );
  const globalJackpots = useSelector(selectGlobalJackpots);
  const globalJackpotsLoading = useSelector(selectGlobalStatsLoading);
  const globalJackpotsError = useSelector(selectGlobalStatsError);
  const { achievements, loading: achievementsLoading } = useAchievements(
    publicKey?.toString() || null,
  );
  const [activeTab, setActiveTab] = useState<
    | 'volume'
    | 'pnl'
    | 'jackpotGlobal'
    | 'user'
    | 'myJackpots'
    | 'history'
    | 'achievements'
  >('volume');
  const [showContent, setShowContent] = useState(false);
  const [snsDomainsMap, setSnsDomainsMap] = useState<Map<string, string>>(
    new Map(),
  );
  const [snsLoading, setSnsLoading] = useState<boolean>(false);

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

  // Batch fetch SNS domains for all wallets in leaderboard
  useEffect(() => {
    if (!stats?.leaderboard || snsLoading) return;

    const allWallets = new Set<string>();

    // Collect all unique wallet addresses from volume and pnl leaderboards
    if (stats.leaderboard.volume) {
      stats.leaderboard.volume.forEach((item) => {
        allWallets.add(item.wallet);
      });
    }
    if (stats.leaderboard.pnl) {
      stats.leaderboard.pnl.forEach((item) => {
        allWallets.add(item.wallet);
      });
    }

    if (allWallets.size === 0) return;

    const fetchDomains = async () => {
      setSnsLoading(true);
      try {
        // Fetch all domains (includes primary domain fetching)
        const domainsMap = await fetchSNSDomains(Array.from(allWallets));

        // Convert to Map<string, string> (pubkey -> display domain)
        const result = new Map<string, string>();
        domainsMap.forEach((entry, pubkey) => {
          const displayDomain = getDisplayDomain(entry);
          if (displayDomain) {
            result.set(pubkey, displayDomain);
          }
        });

        setSnsDomainsMap(result);
      } catch (error) {
        // Silently fail - SNS domains are optional
      } finally {
        setSnsLoading(false);
      }
    };

    fetchDomains();
  }, [stats?.leaderboard?.volume, stats?.leaderboard?.pnl]);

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
            <WalletDisplay
              wallet={item.wallet}
              snsDomain={snsDomainsMap.get(item.wallet) || null}
            />
            <span className="text-right text-white font-mono">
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
            <WalletDisplay
              wallet={item.wallet}
              snsDomain={snsDomainsMap.get(item.wallet) || null}
            />
            <span
              className={`text-right font-mono ${
                item.pnl >= 0 ? 'text-green-400' : 'text-red-400'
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

  const renderJackpotGlobalTab = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 text-xs text-gray-400 font-semibold px-2">
        <span>Jackpot #</span>
        <span className="text-center">Winners</span>
        <span className="text-right">Amount (SOL)</span>
      </div>

      {globalJackpotsLoading ? (
        <div className="text-center py-8 text-gray-400">
          <div className="animate-spin text-2xl mb-2">⏳</div>
          Loading jackpots...
        </div>
      ) : globalJackpotsError ? (
        <div className="text-center py-8 text-red-400">
          <div className="text-2xl mb-2">❌</div>
          Error loading jackpots
        </div>
      ) : globalJackpots && globalJackpots.length > 0 ? (
        globalJackpots.map((jackpot, index) => (
          <div
            key={jackpot.jackpotNumber}
            className="grid grid-cols-3 gap-2 p-2 bg-gray-800/50 rounded text-sm hover:bg-gray-800/70 transition-colors"
          >
            <span className="text-purple-400 font-mono">
              #{jackpot.jackpotNumber}
            </span>
            <span className="text-center text-white">{jackpot.nbUsers}</span>
            <span className="text-right text-yellow-400 font-mono">
              {jackpot.amount.toFixed(4)}
            </span>
          </div>
        ))
      ) : (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">💎</div>
          No jackpot history available
        </div>
      )}
    </div>
  );

  const renderMyJackpots = () => (
    <div className="space-y-3 relative">
      {/* Total Jackpot Wins */}
      <div className="bg-gradient-to-r from-yellow-900/20 to-purple-900/20 border border-yellow-600/30 rounded-lg p-4">
        <div className="text-sm font-semibold text-yellow-400 mb-2 flex items-center gap-2">
          💎 Total Jackpot Wins
        </div>
        <div className="text-2xl font-bold text-yellow-300">
          {userStats?.totalJackpot?.toFixed(4) || '0.0000'} SOL
        </div>
      </div>

      {/* Jackpot History */}
      {userStats?.jackpotDistributions &&
        userStats.jackpotDistributions.length > 0 && (
          <div>
            <div className="text-sm font-semibold text-yellow-400 mb-2 flex items-center gap-2">
              🎰 Jackpot History ({userStats.jackpotDistributions.length})
            </div>
            <div className="space-y-2">
              {userStats.jackpotDistributions.map((jackpot, index) => (
                <div
                  key={index}
                  className="bg-yellow-900/20 border border-yellow-600/30 rounded-lg p-3 hover:bg-yellow-900/30 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-yellow-300 text-sm font-semibold">
                      Jackpot #{jackpot.jackpotNumber}
                    </span>
                    <span className="text-yellow-400 font-mono text-sm">
                      +{jackpot.amount.toFixed(4)} SOL
                    </span>
                  </div>
                  <div className="text-xs text-yellow-200/80 mb-2">
                    Total Pool: {jackpot.jackpotAmount?.toFixed(4) || 'N/A'} SOL
                  </div>
                  {jackpot.txOut && (
                    <div className="text-xs">
                      <a
                        href={`https://solscan.io/tx/${jackpot.txOut}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-yellow-300 hover:text-yellow-200 underline hover:no-underline transition-colors"
                      >
                        TX: {jackpot.txOut.slice(0, 8)}...
                        {jackpot.txOut.slice(-8)}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      {/* No jackpots message */}
      {(!userStats?.jackpotDistributions ||
        userStats.jackpotDistributions.length === 0) && (
        <div className="text-center py-8 text-gray-400">
          <div className="text-4xl mb-4">💎</div>
          <div className="text-lg font-semibold mb-2">No Jackpot Wins Yet</div>
          <div className="text-sm">
            Keep betting to have a chance at the jackpot!
          </div>
        </div>
      )}
    </div>
  );

  const renderUserStats = () => {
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
        </div>
      );
    }

    const profit = userStats.totalGain - userStats.totalVolume;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Total Volume:</span>
          <span className="text-right text-white font-mono">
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
              profit >= 0 ? 'text-green-400' : 'text-red-400'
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
          <span className="text-right text-blue-400 font-mono">
            {userStats.referralGain.toFixed(4)} SOL
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Ref Count:</span>
          <span className="text-right text-blue-400 font-mono">
            {userStats.refCount}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2 bg-gray-800/50 rounded text-sm">
          <span className="text-gray-400">Jackpot Wins:</span>
          <span className="text-right text-blue-400 font-mono">
            {userStats.totalJackpot?.toFixed(4) || '0.0000'} SOL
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
      (a) => a.status === 'unlocked',
    );
    const lockedAchievements = achievements.filter(
      (a) => a.status === 'locked',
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
                        Unlocked on{' '}
                        {achievement.unlockedAt
                          ? new Date(
                              achievement.unlockedAt,
                            ).toLocaleDateString()
                          : 'Unknown date'}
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
    if (!userStats?.recentMatches || userStats.recentMatches.length === 0) {
      return (
        <div className="text-center py-8 text-gray-400">
          <div className="text-2xl mb-2">📊</div>
          <div>No betting history available</div>
          <div className="text-xs text-gray-500 mt-2">
            Start betting to see your match history here!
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
            (bet: any) => bet.invalidMatch === true,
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
                  <div className="text-orange-400 text-xs font-semibold">
                    REFUND
                  </div>
                </div>

                {/* Fighters du match */}
                <div className="flex items-center justify-center gap-3 mb-4">
                  <span className="text-sm font-semibold text-red-400/70">
                    {formatFighterName(match.redFighter)}
                  </span>
                  <span className="text-gray-400 text-xs font-medium">VS</span>
                  <span className="text-sm font-semibold text-blue-400/70">
                    {formatFighterName(match.blueFighter)}
                  </span>
                </div>

                {/* Refund Info */}
                <div className="text-center mb-3">
                  <Image
                    src="/icons/solana-sol-logo.svg"
                    alt="Solana"
                    width={28}
                    height={28}
                    className="w-7 h-7 mx-auto mb-2"
                  />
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
                            className="bg-transparent border border-blue-400 text-blue-400 hover:bg-blue-400/10 text-xs px-2 py-1 rounded transition-colors"
                          >
                            Tx In
                          </a>
                        )}
                        {bet.txOut && (
                          <a
                            href={`https://solscan.io/tx/${bet.txOut}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-transparent border border-green-400 text-green-400 hover:bg-green-400/10 text-xs px-2 py-1 rounded transition-colors"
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
                      ? 'bg-green-900/30 text-green-400'
                      : 'bg-red-900/30 text-red-400'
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
                    match.winner === 'red' ? 'text-red-400' : 'text-red-400/70'
                  }`}
                >
                  {formatFighterName(match.redFighter)}
                </span>
                <span className="text-gray-400 text-xs font-medium">VS</span>
                <span
                  className={`text-sm font-semibold ${
                    match.winner === 'blue'
                      ? 'text-blue-400'
                      : 'text-blue-400/70'
                  }`}
                >
                  {formatFighterName(match.blueFighter)}
                </span>
                {match.winner && (
                  <span
                    className={`text-xs ml-2 px-2 py-1 bg-gray-700/30 rounded ${
                      match.winner === 'red' ? 'text-red-400' : 'text-blue-400'
                    }`}
                  >
                    {match.winner.toUpperCase()} WINS
                  </span>
                )}
              </div>

              {/* Résumé des paris par couleur */}
              <div className="space-y-3 mb-3">
                {/* RED Team */}
                {match.redBets > 0 && (
                  <div className="bg-transparent border border-red-400 rounded-lg p-3">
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
                            ? 'text-green-400'
                            : 'text-red-400'
                        }
                      >
                        {match.redPayout > 0
                          ? `+${match.redPayout.toFixed(4)} SOL`
                          : `-${match.redBets.toFixed(2)} SOL`}
                      </span>
                    </div>

                    {/* Transaction Links pour RED TEAM */}
                    <div className="border-t border-red-400 pt-2">
                      <div className="text-xs text-red-400 mb-2">
                        Transactions:
                      </div>
                      <div className="space-y-2">
                        {/* Récupérer tous les bets RED */}
                        {match.bets
                          .filter((bet: any) => bet.betTeam === 'red')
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
                                    className="bg-transparent border border-blue-400 text-blue-400 hover:bg-blue-400/10 text-xs px-2 py-1 rounded transition-colors"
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
                                    className="bg-transparent border border-green-400 text-green-400 hover:bg-green-400/10 text-xs px-2 py-1 rounded transition-colors"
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
                  <div className="bg-transparent border border-blue-400 rounded-lg p-3">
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
                            ? 'text-green-400'
                            : 'text-red-400'
                        }
                      >
                        {match.bluePayout > 0
                          ? `+${match.bluePayout.toFixed(4)} SOL`
                          : `-${match.blueBets.toFixed(2)} SOL`}
                      </span>
                    </div>

                    {/* Transaction Links pour BLUE TEAM */}
                    <div className="border-t border-blue-400 pt-2">
                      <div className="text-xs text-blue-400 mb-2">
                        Transactions:
                      </div>
                      <div className="space-y-2">
                        {/* Récupérer tous les bets BLUE */}
                        {match.bets
                          .filter((bet: any) => bet.betTeam === 'blue')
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
                                    className="bg-transparent border border-blue-400 text-blue-400 hover:bg-blue-400/10 text-xs px-2 py-1 rounded transition-colors"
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
                                    className="bg-transparent border border-green-400 text-green-400 hover:bg-green-400/10 text-xs px-2 py-1 rounded transition-colors"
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

          {/* Global tabs - always visible */}
          <div className="flex bg-gray-800/50 p-1 rounded-lg mb-2">
            <button
              onClick={() => setActiveTab('volume')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'volume'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              Volume
            </button>
            <button
              onClick={() => setActiveTab('pnl')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'pnl'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              PnL
            </button>
            <button
              onClick={() => setActiveTab('jackpotGlobal')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'jackpotGlobal'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              💎 Jackpot
            </button>
          </div>

          {/* Personal tabs - only when connected */}
          {connected && (
            <div className="flex gap-1 bg-gray-800/50 p-1 rounded-lg">
              <button
                onClick={() => setActiveTab('user')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'user'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                My Stats
              </button>
              <button
                onClick={() => setActiveTab('myJackpots')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'myJackpots'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                My Jackpots
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                History
              </button>
              <button
                onClick={() => setActiveTab('achievements')}
                className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'achievements'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                🏆
              </button>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 scrollbar-hide relative">
          {activeTab === 'volume' && renderVolumeTab()}
          {activeTab === 'pnl' && renderPnLTab()}
          {activeTab === 'jackpotGlobal' && renderJackpotGlobalTab()}
          {activeTab === 'user' && connected && renderUserStats()}
          {activeTab === 'myJackpots' && connected && renderMyJackpots()}
          {activeTab === 'history' && connected && renderHistory()}
          {activeTab === 'achievements' && connected && renderAchievements()}
        </div>
      </div>
    );
  }

  // On desktop, show as overlay with toggle
  return (
    <div
      className={`h-full flex flex-col ${
        isExpanded ? 'bg-gray-900/90 rounded-lg' : ''
      }`}
    >
      {/* Header with tabs - only show when content should be visible */}
      {isExpanded && (
        <div
          className={`p-4 border-b border-gray-800 transition-opacity duration-300 ${
            showContent ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-white"
              >
                <path d="M3 3v16a2 2 0 0 0 2 2h16" />
                <path d="m19 9-5 5-4-4-3 3" />
              </svg>
              <span>Stats</span>
            </h2>
            <button
              onClick={handleToggle}
              className="p-2 rounded-lg hover:bg-gray-600 transition-colors cursor-pointer text-2xl"
            >
              ⤶
            </button>
          </div>
          {/* Global tabs - always visible */}
          <div className="flex bg-gray-800/50 p-1 rounded-lg mb-2">
            <button
              onClick={() => setActiveTab('volume')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'volume'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              Volume
            </button>
            <button
              onClick={() => setActiveTab('pnl')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'pnl'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              PnL
            </button>
            <button
              onClick={() => setActiveTab('jackpotGlobal')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeTab === 'jackpotGlobal'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
            >
              💎 Jackpot
            </button>
          </div>

          {/* Personal tabs - only when connected */}
          {connected && (
            <div className="flex gap-1 bg-gray-800/50 p-1 rounded-lg">
              <button
                onClick={() => setActiveTab('user')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'user'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                My Stats
              </button>
              <button
                onClick={() => setActiveTab('myJackpots')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'myJackpots'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                My Jackpots
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                History
              </button>
              <button
                onClick={() => setActiveTab('achievements')}
                className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  activeTab === 'achievements'
                    ? 'bg-white text-gray-900 shadow-md'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-700/50'
                }`}
              >
                🏆
              </button>
            </div>
          )}
        </div>
      )}

      {/* Content - only show when expanded but with smooth retracting */}
      {isExpanded && (
        <div
          className={`flex-1 overflow-y-auto overflow-x-hidden p-4 scrollbar-hide relative transition-opacity duration-300 ${
            showContent ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {activeTab === 'volume' && renderVolumeTab()}
          {activeTab === 'pnl' && renderPnLTab()}
          {activeTab === 'jackpotGlobal' && renderJackpotGlobalTab()}
          {activeTab === 'user' && connected && renderUserStats()}
          {activeTab === 'myJackpots' && connected && renderMyJackpots()}
          {activeTab === 'history' && connected && renderHistory()}
          {activeTab === 'achievements' && connected && renderAchievements()}
        </div>
      )}

      {/* Toggle button when collapsed - just a visible arrow floating over stream */}
      {!isExpanded && (
        <div className="h-full w-2 flex items-center justify-center">
          <button
            onClick={onToggle}
            className="px-3 py-3 flex items-center justify-center hover:scale-110 transition-transform group ml-15 z-50 relative cursor-pointer bg-gray-800/60 rounded-lg backdrop-blur-sm"
          >
            <div className="flex items-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-white group-hover:text-yellow-300 transition-colors"
              >
                <path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978" />
                <path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978" />
                <path d="M18 9h1.5a1 1 0 0 0 0-5H18" />
                <path d="M4 22h16" />
                <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />
                <path d="M6 9H4.5a1 1 0 0 1 0-5H6" />
              </svg>
              <span className="ml-1 text-xl text-gray-400 group-hover:text-yellow-300 transition-colors">
                ›
              </span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
});
