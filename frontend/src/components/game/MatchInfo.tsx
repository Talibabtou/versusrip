import { useGameState } from '@/redux/hooks';

export function MatchInfo() {
  const { currentPhase, currentMatch, isConnected, connectedUsers } =
    useGameState();

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {/* Phase Status */}
      <div className="mb-4 p-3 bg-gray-800/50 rounded-lg">
        <div className="flex items-center justify-between">
          {/* Empty left side for balance */}
          <div className="w-16"></div>

          {/* Centered Phase Status */}
          <div className="flex items-center justify-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                currentPhase === 'bet'
                  ? 'bg-green-400'
                  : currentPhase === 'match'
                    ? 'bg-yellow-400'
                    : currentPhase === 'reward'
                      ? 'bg-blue-400'
                      : currentPhase === null
                        ? 'bg-orange-400'
                        : 'bg-gray-400'
              }`}
            ></div>
            <span
              className={`text-sm font-semibold ${
                currentPhase === 'bet'
                  ? 'text-green-400'
                  : currentPhase === 'match'
                    ? 'text-yellow-400'
                    : currentPhase === 'reward'
                      ? 'text-blue-400'
                      : currentPhase === null
                        ? 'text-orange-400'
                        : 'text-gray-400'
              }`}
            >
              {currentPhase === 'bet'
                ? 'BETTING OPEN'
                : currentPhase === 'match'
                  ? 'FIGHTING'
                  : currentPhase === 'reward'
                    ? 'PAYOUTS'
                    : currentPhase === null
                      ? '🔄 LOADING...'
                      : '⏸️ WAITING'}
            </span>
          </div>

          {/* Connected Users Counter - Right side, same width as left for perfect centering */}
          <div className="w-16 flex justify-end">
            <div className="relative group">
              <div className="flex items-center gap-1 cursor-help">
                <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse"></div>
                <span className="text-xs text-gray-400 font-normal">
                  {connectedUsers}
                </span>
              </div>

              {/* Tooltip */}
              <div className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap">
                {connectedUsers} {connectedUsers === 1 ? 'user' : 'users'}{' '}
                connected
                {/* Tooltip arrow */}
                <div className="absolute top-full right-2 w-0 h-0 border-l-2 border-r-2 border-t-2 border-l-transparent border-r-transparent border-t-gray-900"></div>
              </div>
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
          {/* Match Type and Tier - Centered above VS */}
          <div className="text-center">
            <div
              className={`text-sm font-semibold ${
                currentMatch?.matchType?.toLowerCase() === 'matchmaking'
                  ? 'text-green-400'
                  : currentMatch?.matchType?.toLowerCase() === 'exhibition'
                    ? 'text-purple-400'
                    : currentMatch?.matchType?.toLowerCase() === 'tournament'
                      ? 'text-yellow-400'
                      : 'text-gray-400'
              }`}
            >
              {currentMatch?.matchType
                ? currentMatch.matchType.toUpperCase()
                : 'UNKNOWN'}
            </div>
            <div className="text-xs text-gray-400">
              {currentMatch?.tier
                ? `${currentMatch.tier} Tier`
                : 'Unknown Tier'}
            </div>
          </div>

          {/* Fighters */}
          <div className="flex justify-between items-center">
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
        </div>
      )}
    </div>
  );
}
