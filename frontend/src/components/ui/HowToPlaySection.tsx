'use client';

export function HowToPlaySection() {
  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {/* Section Title */}
      <div className="text-center mb-4">
        <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
          <span>🎮</span>
          <span>How to Play</span>
        </h2>
        <p className="text-gray-400 text-xs mt-1">
          Red vs Blue. Pick your winner, place your bet.
        </p>
      </div>

      {/* Match Types */}
      <div className="space-y-4">
        <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
          <span>🏟️</span>
          <span>Match Types</span>
        </h3>

        {/* Matchmaking */}
        <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-green-400">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm">🎯</span>
            <span className="font-semibold text-green-400 text-sm">
              Matchmaking
            </span>
          </div>
          <p className="text-gray-300 text-xs leading-relaxed">
            The most fair format: two fighters from the same tier compete in a
            Best of 3.
          </p>
        </div>

        {/* Exhibition */}
        <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-purple-400">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm">🎪</span>
            <span className="font-semibold text-purple-400 text-sm">
              Exhibition
            </span>
          </div>
          <p className="text-gray-300 text-xs leading-relaxed mb-2">
            Special requested matches that can be unbalanced:
          </p>
          <ul className="text-gray-400 text-xs space-y-1 ml-3">
            <li>• Formats: 1v1, 2v2, 3v3, 1v2, 1v3, 2v3</li>
            <li>• Victory condition: Best of 3 or Best of 5</li>
          </ul>
        </div>

        {/* Tournament */}
        <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-yellow-400">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm">🏆</span>
            <span className="font-semibold text-yellow-400 text-sm">
              Tournament
            </span>
          </div>
          <p className="text-gray-300 text-xs leading-relaxed mb-2">
            Fighters from one tier compete in a tournament:
          </p>
          <ul className="text-gray-400 text-xs space-y-1 ml-3">
            <li>• Regular matches: Best of 3 or Best of 5</li>
            <li>• Finals: Best of 9</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
