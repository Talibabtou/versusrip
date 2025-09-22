import { useCallback, useState } from 'react';

import { BettingInterface } from '@/components/game/BettingInterface';
import { Leaderboard } from '@/components/game/Leaderboard';
import { MatchInfo } from '@/components/game/MatchInfo';
import { OddsDisplay } from '@/components/game/OddsDisplay';
import { StreamPlayer } from '@/components/game/StreamPlayer';
import { ReferralSection } from '@/components/referral/ReferralSection';
import { BackgroundGif } from '@/components/ui/BackgroundGif';
import { HowToPlaySection } from '@/components/ui/HowToPlaySection';
import { useGameState } from '@/redux/hooks';

export function GameLayout() {
  const [isLeaderboardExpanded, setIsLeaderboardExpanded] = useState(false);
  const { currentPhase } = useGameState();

  // Memoize the toggle function to prevent unnecessary re-renders
  const toggleLeaderboard = useCallback(() => {
    setIsLeaderboardExpanded((prev) => !prev);
  }, []);

  return (
    <main className="flex-1 flex flex-col lg:landscape:flex-row min-h-0 relative">
      {/* Background GIF - Contextual based on game phase */}
      <BackgroundGif opacity={0.25} />
      {/* Desktop Landscape: Leaderboard as overlay */}
      <div className="hidden lg:landscape:block absolute left-0 top-0 bottom-0 z-20">
        <div
          className={`h-full transition-all duration-300 ${
            isLeaderboardExpanded ? 'w-96' : 'w-2'
          }`}
        >
          <div className="h-full">
            <Leaderboard
              isExpanded={isLeaderboardExpanded}
              onToggle={toggleLeaderboard}
              isMobile={false}
            />
          </div>
        </div>
      </div>

      {/* Center - Stream Section */}
      <div className="flex-1 lg:h-full flex-shrink-0">
        <div className="h-full p-4">
          <div className="bg-gray-900/50 rounded-lg h-full flex flex-col">
            <div className="flex-1 p-4 min-h-0">
              <div className="w-full h-full flex items-center justify-center">
                <div className="w-full h-full max-w-4xl">
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-full h-full max-w-4xl">
                      <StreamPlayer />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side - Game Components (desktop landscape only) */}
      <div className="hidden lg:landscape:block lg:landscape:w-135 lg:landscape:h-full flex-shrink-0">
        <div className="h-full p-4 space-y-4 overflow-y-auto">
          <MatchInfo />
          {/* Only show BettingInterface during bet phase */}
          {currentPhase === 'bet' && <BettingInterface />}
          <OddsDisplay />
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Game Components */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 space-y-4">
          <div className="flex flex-col lg:portrait:flex-row gap-4">
            <div className="flex-1">
              <MatchInfo />
            </div>
            <div className="flex-1">
              <OddsDisplay />
            </div>
            {currentPhase === 'bet' && (
              <div className="flex-1">
                <BettingInterface />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Leaderboard at the bottom */}
      <div className="lg:landscape:hidden w-full h-[32rem] flex-shrink-0">
        <div className="h-full p-4">
          <Leaderboard isExpanded={true} onToggle={() => {}} isMobile={true} />
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Referral Section at the very bottom */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 border-t border-gray-800 bg-gray-900/30">
          <div className="flex justify-center">
            <ReferralSection />
          </div>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: How To Play Section at the very bottom */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 border-t border-gray-800 bg-gray-900/30">
          <div className="flex justify-center">
            <HowToPlaySection />
          </div>
        </div>
      </div>
    </main>
  );
}
