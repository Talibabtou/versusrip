import { useGlobalStats } from "@/redux/hooks/specialized";

export function MatchHistory() {
  const { recentMatches, isLoading, error } = useGlobalStats();

  // Extraire les 10 derniers matchs avec leurs winners
  const displayMatches = recentMatches?.slice(0, 10) || [];

  return (
    <div className="flex items-center gap-4 px-4 py-2 bg-gradient-to-r from-gray-800/40 to-gray-900/40 border border-gray-600/30 rounded-xl backdrop-blur-md shadow-lg">
      {/* Latest label with direction indicator */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-300 font-semibold whitespace-nowrap">
          Latest Matches
        </span>
        {/* Direction indicator inline */}
        <span className="text-sm text-purple-400/80 font-black">━━▶</span>
      </div>

      {/* History dots or empty state */}
      <div className="flex items-center gap-2">
        {isLoading ? (
          // Loading state
          <div className="flex items-center gap-2">
            {[...Array(3)].map((_, index) => (
              <div
                key={index}
                className="relative w-4 h-4 rounded-full bg-gray-600/30 border border-gray-500/30 animate-pulse"
              >
                <div className="absolute inset-0.5 rounded-full bg-gray-500/20 animate-ping" />
              </div>
            ))}
            <span className="text-xs text-gray-400 ml-2 font-medium">
              Loading...
            </span>
          </div>
        ) : error ? (
          // Error state
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full bg-red-500/30 border border-red-400/30" />
            <span className="text-xs text-red-400 ml-2 font-medium">Error</span>
          </div>
        ) : displayMatches.length === 0 ? (
          // Empty state - show placeholder dots
          <div className="flex items-center gap-2">
            {[...Array(3)].map((_, index) => (
              <div
                key={index}
                className="relative w-4 h-4 rounded-full bg-gray-600/30 border border-gray-500/30 animate-pulse"
              >
                <div className="absolute inset-0.5 rounded-full bg-gray-500/20 animate-ping" />
              </div>
            ))}
            <span className="text-xs text-gray-400 ml-2 font-medium">
              Waiting...
            </span>
          </div>
        ) : (
          // Show actual history from API
          displayMatches.map((match, index) => {
            // Enhanced styling for winner dots
            const isRed = match.winner === "red";
            const isBlue = match.winner === "blue";
            const isCurrentMatch = !match.winner; // Match en cours = pas de winner
            const isLeftmostCurrentMatch = isCurrentMatch && index === 0; // Seule la première clignote

            let dotStyles =
              "bg-gradient-to-br from-gray-400 to-gray-600 border-gray-300/50 shadow-gray-400/30";

            if (isRed) {
              dotStyles =
                "bg-gradient-to-br from-red-400 to-red-600 border-red-300/50 shadow-red-400/30";
            } else if (isBlue) {
              dotStyles =
                "bg-gradient-to-br from-blue-400 to-blue-600 border-blue-300/50 shadow-blue-400/30";
            }

            return (
              <div
                key={`${match.id}-${index}`}
                className={`
                  w-4 h-4 rounded-full border-2 ${dotStyles}
                  transition-all duration-150 hover:scale-125 hover:shadow-lg
                  cursor-pointer
                  ${
                    isLeftmostCurrentMatch
                      ? "border-green-400 shadow-green-400/50 animate-pulse"
                      : ""
                  }
                  ${!match.winner ? "opacity-100" : ""}
                `}
                title={`${match.redFighter} vs ${match.blueFighter}${
                  match.winner
                    ? ` - ${match.winner.toUpperCase()} wins`
                    : " - Current match"
                }`}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
