'use client';

import { useState } from 'react';

export function HowToPlayTooltip() {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      {/* Help Icon */}
      <div
        className="group cursor-pointer"
        onMouseEnter={() => setIsVisible(true)}
        onMouseLeave={() => setIsVisible(false)}
      >
        <div className="flex items-center justify-center text-cyan-400 text-2xl hover:text-cyan-300 transition-all duration-200 hover:scale-125 cursor-pointer drop-shadow-lg hover:drop-shadow-xl">
          🎮
        </div>
      </div>

      {/* Tooltip */}
      {isVisible && (
        <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2 z-[10000]">
          <div className="bg-gray-900 border border-cyan-400/30 rounded-lg shadow-2xl p-6 w-96 max-w-sm animate-in fade-in-0 zoom-in-95 duration-200">
            {/* Arrow */}
            <div className="absolute -top-2 left-1/2 transform -translate-x-1/2 w-4 h-4 bg-gray-900 border-l border-t border-cyan-400/30 rotate-45"></div>

            {/* Content */}
            <div className="relative z-10">
              {/* Title */}
              <h3 className="text-xl font-bold text-white text-center mb-4">
                How to Play
              </h3>

              {/* Intro */}
              <div className="mb-4 pb-3 border-b border-gray-700">
                <div className="text-gray-300 text-sm leading-relaxed space-y-1">
                  <p className="font-bold">Red vs Blue.</p>
                  <p className="font-bold">Pick your Figther.</p>
                  <p className="font-bold">Place your bet.</p>
                </div>
              </div>

              {/* Match Types */}
              <div className="space-y-4">
                {/* Matchmaking */}
                <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-green-400">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">🎯</span>
                    <span className="font-semibold text-green-400">
                      Matchmaking
                    </span>
                  </div>
                  <p className="text-gray-300 text-sm leading-relaxed">
                    The most fair format: two fighters from the same tier
                    compete in a Best of 3.
                  </p>
                </div>

                {/* Exhibition */}
                <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-purple-400">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">🎪</span>
                    <span className="font-semibold text-purple-400">
                      Exhibition
                    </span>
                  </div>
                  <p className="text-gray-300 text-sm leading-relaxed mb-2">
                    Special requested matches that can be unbalanced:
                  </p>
                  <ul className="text-gray-400 text-xs space-y-1 ml-4">
                    <li>• Formats: 1v1, 2v2, 3v3, 1v2, 1v3, 2v3</li>
                    <li>• Victory condition: Best of 3 or Best of 5</li>
                  </ul>
                </div>

                {/* Tournament */}
                <div className="bg-gray-800/50 rounded-lg p-3 border-l-4 border-yellow-400">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">🏆</span>
                    <span className="font-semibold text-yellow-400">
                      Tournament
                    </span>
                  </div>
                  <p className="text-gray-300 text-sm leading-relaxed mb-2">
                    Fighters from one tier compete in a tournament:
                  </p>
                  <ul className="text-gray-400 text-xs space-y-1 ml-4">
                    <li>• Regular matches: Best of 3 or Best of 5</li>
                    <li>• Finals: Best of 9</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
