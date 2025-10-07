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
        <div className="flex items-center gap-1 transition-all duration-200 hover:scale-110 cursor-pointer">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-white group-hover:text-purple-400 transition-colors"
          >
            <line x1="6" x2="10" y1="11" y2="11" />
            <line x1="8" x2="8" y1="9" y2="13" />
            <line x1="15" x2="15.01" y1="12" y2="12" />
            <line x1="18" x2="18.01" y1="10" y2="10" />
            <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z" />
          </svg>
          <span className="text-white text-sm font-bold group-hover:text-purple-400 transition-colors">
            ?
          </span>
        </div>
      </div>

      {/* Tooltip */}
      {isVisible && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-[10000]">
          <div className="bg-gray-900 border border-cyan-400/30 rounded-lg shadow-2xl p-4 sm:p-5 lg:p-6 w-[90vw] max-w-sm lg:w-96 animate-in fade-in-0 zoom-in-95 duration-200">
            {/* Arrow */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-gray-900 border-l border-t border-cyan-400/30 rotate-45"></div>

            {/* Content */}
            <div className="relative z-10">
              {/* Title */}
              <h3 className="text-lg sm:text-xl font-bold text-white text-center mb-3 sm:mb-4">
                How to Play
              </h3>

              {/* Intro */}
              <div className="mb-3 sm:mb-4 pb-3 border-b border-gray-700">
                <ul className="text-gray-300 text-xs sm:text-sm leading-tight sm:leading-relaxed space-y-1">
                  <li className="font-bold flex items-center gap-2">
                    <span className="text-gray-400">-</span>
                    <span>Red vs Blue</span>
                  </li>
                  <li className="font-bold flex items-center gap-2">
                    <span className="text-gray-400">-</span>
                    <span>Pick your Figther</span>
                  </li>
                  <li className="font-bold flex items-center gap-2">
                    <span className="text-gray-400">-</span>
                    <span>Place your Bet</span>
                  </li>
                </ul>
              </div>

              {/* Global subtitle for match types (below intro separator) */}
              <div className="text-center text-[11px] sm:text-xs uppercase tracking-wide text-gray-500 mb-2 sm:mb-3">
                Match type
              </div>

              {/* Match Types */}
              <div className="space-y-3 sm:space-y-4">
                {/* Matchmaking */}
                <div className="bg-gray-800/50 rounded-lg p-2.5 sm:p-3 border-l-4 border-green-400">
                  <div className="flex items-center gap-2 mb-1 sm:mb-1.5">
                    <span className="text-lg">🎯</span>
                    <span className="font-semibold text-green-400 text-sm">
                      Matchmaking
                    </span>
                  </div>

                  <p className="text-gray-300 text-xs sm:text-sm leading-relaxed">
                    The most fair format: two fighters from the same tier
                    compete in a Best of 3.
                  </p>
                </div>

                {/* Exhibition */}
                <div className="bg-gray-800/50 rounded-lg p-2.5 sm:p-3 border-l-4 border-purple-400">
                  <div className="flex items-center gap-2 mb-1 sm:mb-1.5">
                    <span className="text-lg">🎪</span>
                    <span className="font-semibold text-purple-400 text-sm">
                      Exhibition
                    </span>
                  </div>

                  <p className="text-gray-300 text-xs sm:text-sm leading-relaxed mb-1.5 sm:mb-2">
                    Special requested matches that can be unbalanced:
                  </p>
                  <ul className="text-gray-400 text-[11px] sm:text-xs space-y-1 ml-4">
                    <li>• Formats: 1v1, 2v2, 3v3, 1v2, 1v3, 2v3</li>
                    <li>• Victory condition: Best of 3 or Best of 5</li>
                  </ul>
                </div>

                {/* Tournament */}
                <div className="bg-gray-800/50 rounded-lg p-2.5 sm:p-3 border-l-4 border-yellow-400">
                  <div className="flex items-center gap-2 mb-1 sm:mb-1.5">
                    <span className="text-lg">🏆</span>
                    <span className="font-semibold text-yellow-400 text-sm">
                      Tournament
                    </span>
                  </div>

                  <p className="text-gray-300 text-xs sm:text-sm leading-relaxed mb-1.5 sm:mb-2">
                    Fighters from one tier compete in a tournament:
                  </p>
                  <ul className="text-gray-400 text-[11px] sm:text-xs space-y-1 ml-4">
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
