'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { useUserBets } from '@/hooks/useUserBets';
import { useGameState } from '@/redux/hooks';
import { selectCurrentMatchVolumes } from '@/redux/slices/matchSlice';

export function OddsDisplay() {
  const { currentPhase, currentMatch, referral } = useGameState();
  const [isMounted, setIsMounted] = useState(false);

  // 🔄 NOUVEAU : Récupérer les volumes depuis Redux
  const currentMatchVolumes = useSelector(selectCurrentMatchVolumes);

  // 🔄 NOUVEAU : Récupérer les bets filtrés du match actuel
  const { currentMatchBets } = useUserBets();

  // House fee based on referral status
  const houseFee = referral.hasReferrer ? 0.96 : 0.95; // 4% if has referrer, 5% otherwise
  const feePercentage = referral.hasReferrer ? 4 : 5;

  // 🔄 NOUVEAU : Calcul des vraies cotes basé sur les volumes réels
  const calculateRealOdds = () => {
    if (!currentMatchVolumes) {
      // Pas encore de volumes - cotes équilibrées
      return { red: 1.0, blue: 1.0 };
    }

    const totalVolume =
      currentMatchVolumes.volRed + currentMatchVolumes.volBlue;

    if (totalVolume === 0) {
      // Pas encore de bets - cotes équilibrées
      return { red: 1.0, blue: 1.0 };
    }

    // 🔧 CORRECTION : Éviter les divisions par zéro qui donnent Infinity
    let redOdds = 1.0;
    let blueOdds = 1.0;

    if (currentMatchVolumes.volRed > 0) {
      redOdds = totalVolume / currentMatchVolumes.volRed;
    }

    if (currentMatchVolumes.volBlue > 0) {
      blueOdds = totalVolume / currentMatchVolumes.volBlue;
    }

    // Retourner les cotes brutes (sans house fee)
    return {
      red: Number(redOdds.toFixed(6)),
      blue: Number(blueOdds.toFixed(6)),
    };
  };

  // 🔄 NOUVEAU : Plus besoin de SSE ici, Redux s'en occupe !

  // 🔄 NOUVEAU : Récupérer les bets de l'utilisateur pour ce match
  const getUserBetsForCurrentMatch = () => {
    if (!currentMatch?.id || !currentMatchBets.length) return [];

    // currentMatchBets est déjà filtré par match, on peut le retourner directement
    return currentMatchBets.filter((bet) => bet.status === 'confirmed');
  };

  // 🔄 MODIFIÉ : Utiliser les vraies données au lieu des placeholders
  const getPhaseData = () => {
    const realOdds = calculateRealOdds();

    return {
      odds: realOdds,
      volumes: {
        red: currentMatchVolumes?.volRed || 0,
        blue: currentMatchVolumes?.volBlue || 0,
      },
    };
  };

  // 🔄 MODIFIÉ : Détecter si le match est invalide (volume insuffisant OU paris avec invalidMatch = true)
  const isMatchInvalid = () => {
    // 1. Vérifier les volumes actuels
    if (
      currentMatchVolumes &&
      (currentMatchVolumes.volRed === 0 || currentMatchVolumes.volBlue === 0)
    ) {
      return true;
    }

    // 2. 🔥 NOUVEAU : Vérifier si l'utilisateur a des paris avec invalidMatch = true pour ce match
    const userBetsForMatch = getUserBetsForCurrentMatch();
    if (userBetsForMatch.length > 0) {
      // Vérifier si au moins un pari a invalidMatch = true
      const hasInvalidMatchBets = userBetsForMatch.some(
        (bet) => bet.invalidMatch === true,
      );
      if (hasInvalidMatchBets) {
        return true;
      }
    }

    return false;
  };

  // Determine winning team based on winnerName
  const getWinningTeam = () => {
    if (!currentMatch?.winnerName) return null;

    // Check for refund scenario
    if (currentMatch.winnerName === 'REFUND') return 'refund';

    // 🎯 SIMPLE : Si winnerName === blueFighter → BLUE, sinon RED
    return currentMatch.winnerName === currentMatch.blueFighter
      ? 'blue'
      : 'red';
  };

  const { odds: mockOdds, volumes: mockVolumes } = getPhaseData();

  // 🔄 MODIFIÉ : Calculer les gains réels basés sur les vraies cotes
  const calculateExpectedGains = (betAmount: number, odds: number) => {
    const expectedWin = Number((betAmount * odds * houseFee).toFixed(6));
    const netProfit = Number((expectedWin - betAmount).toFixed(6));
    return { expectedWin, netProfit };
  };

  // 🔄 NOUVEAU : Calculer les gains réels pour un bet spécifique
  const calculateRealGainsForBet = (bet: any) => {
    const realOdds = bet.team === 'red' ? mockOdds.red : mockOdds.blue;
    return calculateExpectedGains(bet.amount, realOdds);
  };

  const calculatePercentages = () => {
    const total = mockVolumes.red + mockVolumes.blue;
    if (total === 0) {
      // No bets yet - no distribution
      return { redPercent: 0, bluePercent: 0 };
    }

    // 🔧 NOUVEAU : Gérer les cas où une seule couleur a du volume
    if (mockVolumes.red === 0) {
      return { redPercent: 0, bluePercent: 100 };
    }
    if (mockVolumes.blue === 0) {
      return { redPercent: 100, bluePercent: 0 };
    }

    // Les deux couleurs ont du volume - calcul normal
    const redPercent = Math.round((mockVolumes.red / total) * 100);
    const bluePercent = Math.round((mockVolumes.blue / total) * 100);
    return { redPercent, bluePercent };
  };

  const formatVolume = (volume: number) => {
    if (volume === 0) {
      return '0 SOL';
    }
    if (volume >= 1000) {
      return `${(volume / 1000).toFixed(1)}K SOL`;
    }
    return `${volume.toFixed(3)} SOL`;
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Don't render until mounted to prevent hydration mismatch
  if (!isMounted) {
    return (
      <div className="bg-gray-900/50 rounded-lg p-4">
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">Loading odds...</p>
        </div>
      </div>
    );
  }

  // Don't show if no current match
  if (!currentMatch) {
    return null;
  }

  const { redPercent, bluePercent } = calculatePercentages();

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      <div className="space-y-4">
        {/* Current Odds Display - Toujours visible en phase bet, ou si l'utilisateur a parié */}
        {(currentPhase === 'bet' ||
          getUserBetsForCurrentMatch().length > 0 ||
          !isMatchInvalid()) && (
          <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-600/50">
            <div className="text-center mb-3">
              {currentPhase === 'bet' &&
              (mockVolumes.red === 0 || mockVolumes.blue === 0) ? (
                <div className="text-center">
                  <div className="text-xl font-bold text-gray-400 mb-1">
                    Waiting for bets
                  </div>
                  {mockVolumes.red === 0 && mockVolumes.blue === 0 ? null : (
                    <div
                      className={`text-sm font-medium ${
                        mockVolumes.red === 0 ? 'text-red-400' : 'text-blue-400'
                      }`}
                    >
                      on {mockVolumes.red === 0 ? 'Red' : 'Blue'}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center gap-4 text-2xl font-bold">
                  <span className="text-red-400">
                    {mockOdds.red.toFixed(1)}
                  </span>
                  <span className="text-gray-400">:</span>
                  <span className="text-blue-400">
                    {mockOdds.blue.toFixed(1)}
                  </span>
                </div>
              )}
            </div>

            {/* Betting Volumes with Progress Bars */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-gray-400">
                <span>RED Volume</span>
                <span>BLUE Volume</span>
              </div>

              {/* Volume Progress Bars */}
              <div className="flex items-center gap-2">
                {/* Red Volume Bar */}
                <div className="flex-1 bg-gray-700 rounded-full h-3 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-red-400 rounded-full transition-all duration-500"
                    style={{ width: `${redPercent}%` }}
                  ></div>
                </div>

                <span className="text-xs text-gray-400 w-8 text-center">
                  {redPercent}%
                </span>
                <span className="text-xs text-gray-400 w-8 text-center">
                  {bluePercent}%
                </span>

                {/* Blue Volume Bar */}
                <div className="flex-1 bg-gray-700 rounded-full h-3 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-blue-600 to-blue-400 rounded-full transition-all duration-500 ml-auto"
                    style={{ width: `${bluePercent}%` }}
                  ></div>
                </div>
              </div>

              {/* Volume Amounts */}
              <div className="flex justify-between text-xs">
                <span className="text-red-400 font-mono">
                  {formatVolume(mockVolumes.red)}
                </span>
                <span className="text-blue-400 font-mono">
                  {formatVolume(mockVolumes.blue)}
                </span>
              </div>

              {/* Total Match Stats */}
              <div className="border-t border-gray-600/30 pt-2 mt-3">
                <div className="flex justify-between items-center text-xs">
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Total Volume:</span>
                    <span className="text-white font-mono font-semibold">
                      {formatVolume(mockVolumes.red + mockVolumes.blue)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Total Bets:</span>
                    <span className="text-white font-mono font-semibold">
                      {currentMatchVolumes?.nbBet || 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Expected Gains Scenarios - Show during match and reward phases ONLY if user has bets AND NOT refund */}
        {(currentPhase === 'match' || currentPhase === 'reward') &&
          getUserBetsForCurrentMatch().length > 0 &&
          getWinningTeam() !== 'refund' &&
          (() => {
            const winningTeam = getWinningTeam();
            const isRewardPhase = currentPhase === 'reward';
            const isRefund = winningTeam === 'refund';

            return (
              <div
                className={`${
                  isRefund
                    ? 'rounded-lg p-4 border-2 bg-gradient-to-br from-black via-orange-950 to-amber-950 border-orange-400 shadow-xl shadow-orange-500/40'
                    : 'space-y-4'
                }`}
              >
                <div className="text-center">
                  <div className="flex items-center justify-center gap-2 mb-3">
                    {isRefund ? (
                      <span className="text-xl">🔄</span>
                    ) : (
                      <img
                        src="/icons/solana-sol-logo.svg"
                        alt="Solana"
                        className="w-5 h-5"
                      />
                    )}
                    {!isMatchInvalid() && (
                      <h3
                        className={`text-sm font-semibold ${
                          isRefund ? 'text-orange-300' : 'text-purple-300'
                        }`}
                      >
                        {isRefund
                          ? 'Refund Processing'
                          : isRewardPhase
                            ? 'Final Payouts'
                            : 'Expected Gains'}
                      </h3>
                    )}
                  </div>

                  {/* Winner/Refund Banner - Only in reward phase */}
                  {isRewardPhase && winningTeam && (
                    <div
                      className={`mb-4 p-2 rounded-lg border-2 animate-pulse ${
                        isRefund
                          ? 'bg-gradient-to-r from-orange-800 to-amber-700 border-orange-400 text-orange-100 shadow-lg shadow-orange-500/50'
                          : winningTeam === 'red'
                            ? 'bg-red-900/40 border-red-400 text-red-300'
                            : 'bg-blue-900/40 border-blue-400 text-blue-300'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <span className="text-lg">
                          {isRefund ? '⚠️' : '🏆'}
                        </span>
                        <span className="font-bold">
                          {isRefund
                            ? 'MATCH CANCELLED - ALL BETS REFUNDED'
                            : `${winningTeam.toUpperCase()} WINS! - ${
                                currentMatch?.winnerName
                              }`}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {/* 🔄 NOUVEAU : Afficher les bets groupés par équipe SEULEMENT si match valide */}
                    {!isMatchInvalid() &&
                      (() => {
                        const userBetsForMatch = getUserBetsForCurrentMatch();

                        // Grouper les bets par équipe
                        const betsByTeam = {
                          red: userBetsForMatch.filter(
                            (bet) => bet.team === 'red',
                          ),
                          blue: userBetsForMatch.filter(
                            (bet) => bet.team === 'blue',
                          ),
                        };

                        // 🔄 NOUVEAU : Trier les équipes pour mettre la gagnante en premier
                        const sortedTeams = Object.entries(betsByTeam)
                          .filter(([team, bets]) => bets.length > 0) // Seulement les équipes avec des bets
                          .sort(([teamA, betsA], [teamB, betsB]) => {
                            // Si on est en phase reward, mettre la gagnante en premier
                            if (isRewardPhase && winningTeam) {
                              if (teamA === winningTeam) return -1; // Gagnante en premier
                              if (teamB === winningTeam) return 1; // Perdante en second
                            }
                            // Sinon, ordre normal (red puis blue)
                            return teamA === 'red' ? -1 : 1;
                          });

                        // Afficher les équipes dans l'ordre trié
                        return sortedTeams
                          .map(([team, bets]) => {
                            // Calculer le total des bets sur cette équipe avec précision
                            const totalAmount = Number(
                              bets
                                .reduce((sum, bet) => sum + bet.amount, 0)
                                .toFixed(6),
                            );
                            const gains = calculateExpectedGains(
                              totalAmount,
                              team === 'red' ? mockOdds.red : mockOdds.blue,
                            );
                            const isWinningTeam =
                              winningTeam === team && winningTeam !== 'refund';

                            /* 🔍 DEBUG : Voir ce qui se passe
                        console.log('🔍 DEBUG Expected Gains:', {
                          team,
                          winningTeam,
                          isWinningTeam,
                          currentPhase,
                          isRewardPhase
                        }); */

                            // 🔧 CORRECTION : Mapping des classes par équipe
                            const teamClasses = {
                              red: {
                                bg: isRefund
                                  ? 'bg-gradient-to-br from-orange-800 to-amber-700 shadow-lg shadow-orange-500/40 animate-pulse'
                                  : isRewardPhase && isWinningTeam
                                    ? 'bg-transparent transform scale-105 shadow-lg shadow-red-500/30 animate-pulse'
                                    : isRewardPhase && !isWinningTeam
                                      ? 'bg-transparent opacity-50 blur-sm'
                                      : 'bg-transparent',
                                border: isRefund
                                  ? 'border-orange-400 border-2'
                                  : isRewardPhase && isWinningTeam
                                    ? 'border-red-500 border-2'
                                    : isRewardPhase && !isWinningTeam
                                      ? 'border-red-500/50 border-2'
                                      : 'border-red-500 border-2',
                                text: isRefund
                                  ? 'text-orange-100 font-bold drop-shadow-md'
                                  : isRewardPhase && !isWinningTeam
                                    ? 'text-red-400/50'
                                    : 'text-red-400',
                              },
                              blue: {
                                bg: isRefund
                                  ? 'bg-gradient-to-br from-orange-800 to-amber-700 shadow-lg shadow-orange-500/40 animate-pulse'
                                  : isRewardPhase && isWinningTeam
                                    ? 'bg-transparent transform scale-105 shadow-lg shadow-blue-500/30 animate-pulse'
                                    : isRewardPhase && !isWinningTeam
                                      ? 'bg-transparent opacity-50 blur-sm'
                                      : 'bg-transparent',
                                border: isRefund
                                  ? 'border-orange-400 border-2'
                                  : isRewardPhase && isWinningTeam
                                    ? 'border-blue-500 border-2'
                                    : isRewardPhase && !isWinningTeam
                                      ? 'border-blue-500/50 border-2'
                                      : 'border-blue-500 border-2',
                                text: isRefund
                                  ? 'text-orange-100 font-bold drop-shadow-md'
                                  : isRewardPhase && !isWinningTeam
                                    ? 'text-blue-400/50'
                                    : 'text-blue-400',
                              },
                            };

                            const currentTeamClasses =
                              teamClasses[team as keyof typeof teamClasses];

                            return (
                              <div
                                key={team}
                                className={`rounded-lg p-3 border transition-all duration-500 ${currentTeamClasses.bg} ${currentTeamClasses.border}`}
                              >
                                <div className="space-y-2">
                                  <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-400">
                                      {isRewardPhase
                                        ? `Bet on ${team.toUpperCase()}:`
                                        : `Bet on ${team.toUpperCase()}:`}
                                    </span>
                                    <span
                                      className={`font-mono ${currentTeamClasses.text}`}
                                    >
                                      {totalAmount.toFixed(4)} SOL
                                    </span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-400">
                                      {isRefund
                                        ? '🔄 Refunded:'
                                        : isRewardPhase && isWinningTeam
                                          ? '🎉 Payout:'
                                          : isRewardPhase && !isWinningTeam
                                            ? '❌ Lost:'
                                            : 'Expected win:'}
                                    </span>
                                    <span
                                      className={`font-mono font-bold ${
                                        isRefund
                                          ? 'text-orange-300 text-lg'
                                          : isRewardPhase && isWinningTeam
                                            ? 'text-green-300 text-lg'
                                            : isRewardPhase && !isWinningTeam
                                              ? 'text-red-400/70 line-through'
                                              : 'text-green-400'
                                      }`}
                                    >
                                      {isRefund
                                        ? `${totalAmount.toFixed(4)} SOL`
                                        : isRewardPhase && !isWinningTeam
                                          ? '0.0000 SOL'
                                          : `${gains.expectedWin.toFixed(4)} SOL`}
                                    </span>
                                  </div>
                                  <div className="border-t border-gray-600/30 pt-2">
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-gray-500">
                                        Net result:
                                      </span>
                                      <span
                                        className={`font-mono ${
                                          isRefund
                                            ? 'text-orange-300 font-bold'
                                            : isRewardPhase && isWinningTeam
                                              ? 'text-green-300 font-bold text-lg'
                                              : isRewardPhase && !isWinningTeam
                                                ? 'text-red-400/70'
                                                : 'text-green-300'
                                        }`}
                                      >
                                        {isRefund
                                          ? '±0.0000 SOL'
                                          : isRewardPhase && !isWinningTeam
                                            ? `-${totalAmount.toFixed(4)} SOL`
                                            : `+${gains.netProfit.toFixed(4)} SOL`}
                                      </span>
                                    </div>
                                  </div>

                                  {/* 🔄 NOUVEAU : Afficher le détail des bets si plusieurs */}
                                  {bets.length > 1 && (
                                    <div className="text-xs text-gray-500 pt-2 border-t border-gray-600/30">
                                      <span>
                                        Multiple bets:{' '}
                                        {bets
                                          .map(
                                            (bet) =>
                                              `${Number(
                                                bet.amount.toFixed(6),
                                              ).toFixed(4)} SOL`,
                                          )
                                          .join(' + ')}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })
                          .filter(Boolean); // Enlever les null
                      })()}

                    {/* 🔄 NOUVEAU : Section REFUND pour matches invalides */}
                    {(currentPhase === 'match' || currentPhase === 'reward') &&
                      isMatchInvalid() &&
                      getUserBetsForCurrentMatch().length > 0 &&
                      (() => {
                        const userBetsForMatch = getUserBetsForCurrentMatch();
                        const totalRefundAmount = Number(
                          userBetsForMatch
                            .reduce((sum, bet) => sum + bet.amount, 0)
                            .toFixed(6),
                        );

                        return (
                          <div className="rounded-lg p-4 border-2 bg-transparent border-orange-400 shadow-lg shadow-orange-500/30 animate-pulse">
                            <div className="text-center">
                              <div className="flex items-center justify-center gap-2 mb-3">
                                <span className="text-xl animate-bounce">
                                  🔄
                                </span>
                                <h3 className="text-sm font-semibold text-orange-200 drop-shadow-lg">
                                  Match Cancelled - All Bets Refunded
                                </h3>
                              </div>

                              <div className="space-y-3">
                                <div className="rounded-lg p-3 border-2 bg-transparent border-orange-400 shadow-inner shadow-orange-600/40">
                                  <div className="space-y-2">
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-orange-100">
                                        Total bets:
                                      </span>
                                      <span className="font-mono text-orange-200 font-bold drop-shadow-md">
                                        {totalRefundAmount.toFixed(4)} SOL
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-orange-100">
                                        🔄 Refunded:
                                      </span>
                                      <span className="font-mono font-bold text-orange-100 text-lg drop-shadow-lg">
                                        {totalRefundAmount.toFixed(4)} SOL
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-xs text-orange-200 italic text-center pt-2 border-t-2 border-orange-400/50">
                                  ⚠️ Insufficient volume on one side - All bets
                                  returned
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                    {/* Formula Display */}
                    {!isRewardPhase && !isRefund && (
                      <div className="text-xs text-gray-500 italic text-center pt-2 border-t border-gray-600">
                        {referral.hasReferrer ? (
                          <span className="text-green-400">
                            Formula: Bet × Odds × 0.96 (4% house fee - thanks
                            for using a ref code!)
                          </span>
                        ) : (
                          `Formula: Bet × Odds × 0.95 (5% house fee)`
                        )}
                      </div>
                    )}

                    {/* Refund Explanation */}
                    {isRefund && (
                      <div className="text-xs text-orange-200 italic text-center pt-2 border-t-2 border-orange-400/50 bg-gradient-to-r from-transparent via-orange-600/20 to-transparent">
                        ⚠️ Insufficient volume on one side - All bets returned
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* Live Update Indicator */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 bg-gray-800/50 rounded-full px-3 py-1">
            <div
              className={`w-1.5 h-1.5 rounded-full ${
                isMatchInvalid() ? 'bg-red-400' : 'bg-green-400'
              } ${currentPhase === 'bet' ? 'animate-pulse' : ''}`}
            ></div>
            <span className="text-xs text-gray-400">
              {isMatchInvalid() && currentPhase === 'match'
                ? '⚠️ Not enough Bets this match'
                : currentPhase === 'bet'
                  ? 'Odds updating live'
                  : currentPhase === 'match'
                    ? 'Odds locked'
                    : 'Match completed'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
