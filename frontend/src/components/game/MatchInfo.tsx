import { useSelector } from 'react-redux';

import { useGameState } from '@/redux/hooks';
import { selectJackpotBalance } from '@/redux/slices/globalStatsSlice';
import { RootState } from '@/redux/types';

export function MatchInfo() {
  const { currentPhase, currentMatch, isConnected, connectedUsers } =
    useGameState();
  const jackpotBalance = useSelector(selectJackpotBalance);

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {/* Progress Bar */}
      <div className="mb-6 px-2">
        <div className="flex gap-2">
          {/* BET Segment */}
          <div
            className={`flex-1 py-2 px-3 rounded-lg transition-all duration-500 ${
              currentPhase === 'bet'
                ? 'border-[3px] border-green-400 text-green-400 font-bold shadow-lg scale-105'
                : currentPhase === 'match' || currentPhase === 'reward'
                  ? 'border-2 border-green-400/30 text-green-400/60 opacity-70'
                  : currentPhase === null
                    ? 'border-2 border-gray-700 text-gray-400 animate-pulse'
                    : 'border-2 border-gray-800 text-gray-500'
            }`}
          >
            <div className="text-center text-xs uppercase tracking-wider">
              Betting
            </div>
          </div>

          {/* MATCH Segment */}
          <div
            className={`flex-1 py-2 px-3 rounded-lg transition-all duration-500 ${
              currentPhase === 'match'
                ? 'border-[3px] border-yellow-400 text-yellow-400 font-bold shadow-lg scale-105'
                : currentPhase === 'reward'
                  ? 'border-2 border-yellow-400/30 text-yellow-400/60 opacity-70'
                  : currentPhase === null
                    ? 'border-2 border-gray-700 text-gray-400 animate-pulse'
                    : 'border-2 border-gray-800 text-gray-500'
            }`}
          >
            <div className="text-center text-xs uppercase tracking-wider">
              Fighting
            </div>
          </div>

          {/* REWARD Segment */}
          <div
            className={`flex-1 py-2 px-3 rounded-lg transition-all duration-500 ${
              currentPhase === 'reward'
                ? 'border-[3px] border-blue-400 text-blue-400 font-bold shadow-lg scale-105'
                : currentPhase === null
                  ? 'border-2 border-gray-700 text-gray-400 animate-pulse'
                  : 'border-2 border-gray-800 text-gray-500'
            }`}
          >
            <div className="text-center text-xs uppercase tracking-wider">
              Payout
            </div>
          </div>
        </div>
      </div>

      {!currentMatch ? (
        <div className="text-center py-6 text-gray-400">
          <p>Waiting for next match...</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Fighters */}
          <div className="flex justify-between items-center py-4">
            <div className="text-center flex-1">
              <div className="text-base font-semibold text-red-400">
                {(currentMatch?.redFighter || 'Red Fighter').length > 12
                  ? (currentMatch?.redFighter || 'Red Fighter').substring(
                      0,
                      12,
                    ) + '...'
                  : currentMatch?.redFighter || 'Red Fighter'}
              </div>
            </div>
            <div className="text-xl font-bold text-gray-400 px-4">VS</div>
            <div className="text-center flex-1">
              <div className="text-base font-semibold text-blue-400">
                {(currentMatch?.blueFighter || 'Blue Fighter').length > 12
                  ? (currentMatch?.blueFighter || 'Blue Fighter').substring(
                      0,
                      12,
                    ) + '...'
                  : currentMatch?.blueFighter || 'Blue Fighter'}
              </div>
            </div>
          </div>

          {/* Match Type and Tier - Below fighters, less prominent */}
          <div className="text-center">
            <div className="text-xs text-gray-500">
              {currentMatch?.matchType
                ? currentMatch.matchType.toUpperCase()
                : 'UNKNOWN'}
              {' • '}
              {currentMatch?.tier
                ? `${currentMatch.tier} Tier`
                : 'Unknown Tier'}
            </div>
          </div>
          {currentMatch?.winnerName && (
            <div
              className={`text-center mt-3 p-2 rounded ${
                currentMatch.winnerName === 'REFUND'
                  ? 'bg-orange-900/30'
                  : 'bg-green-900/30'
              }`}
            >
              <span
                className={`font-semibold text-sm ${
                  currentMatch.winnerName === 'REFUND'
                    ? 'text-orange-400'
                    : 'text-green-400'
                }`}
              >
                {currentMatch.winnerName === 'REFUND'
                  ? '⚠️ Match Cancelled - Refunds Processing'
                  : `🏆 Winner: ${currentMatch.winnerName}`}
              </span>
            </div>
          )}

          {/* JACKPOT Section - Always visible */}
          <div className="mt-3 pt-2 pb-2">
            <div
              className="text-center cursor-help group"
              title="1/300 chance per match - 1% of all volume go straight to the Jackpot"
            >
              {/* Container horizontal avec glow effect */}
              <div className="relative inline-flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border border-yellow-500/30 rounded-full backdrop-blur-sm">
                {/* Glow background */}
                <div className="absolute inset-0 bg-gradient-to-r from-yellow-400/20 to-orange-400/20 rounded-full blur-sm group-hover:blur-md transition-all duration-300"></div>

                {/* Main content - horizontal */}
                <div className="relative flex items-center gap-2">
                  {/* Gem emojis */}
                  <span className="text-lg animate-pulse">💎</span>

                  {/* Title */}
                  <span className="text-sm text-yellow-300 font-bold tracking-wider">
                    JACKPOT
                  </span>

                  {/* Amount with golden styling */}
                  <span className="text-lg font-mono font-black bg-gradient-to-r from-yellow-300 via-yellow-200 to-yellow-300 bg-clip-text text-transparent drop-shadow-sm">
                    {jackpotBalance
                      ? Math.max(0, jackpotBalance - 0.01).toFixed(4)
                      : '0.0000'}
                  </span>

                  {/* SOL label */}
                  <span className="text-yellow-400 text-sm font-bold">SOL</span>

                  {/* Second gem */}
                  <span className="text-lg animate-pulse">💎</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
