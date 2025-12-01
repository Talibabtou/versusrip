'use client';

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import { ChatPanel } from '@/components/chat/Trollbox';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { BettingInterface } from '@/components/game/BettingInterface';
import { MatchInfo } from '@/components/game/MatchInfo';
import { OddsDisplay } from '@/components/game/OddsDisplay';
import { StreamPlayer } from '@/components/game/StreamPlayer';
import { BackgroundGif } from '@/components/ui/BackgroundGif';
import { RootState } from '@/redux';
import { useGameState } from '@/redux/hooks';

// Lazy load heavy components
const Leaderboard = lazy(() =>
  import('@/components/game/Leaderboard').then((mod) => ({
    default: mod.Leaderboard,
  })),
);
const ReferralSection = lazy(() =>
  import('@/components/referral/ReferralSection').then((mod) => ({
    default: mod.ReferralSection,
  })),
);
const HowToPlaySection = lazy(() =>
  import('@/components/ui/HowToPlaySection').then((mod) => ({
    default: mod.HowToPlaySection,
  })),
);

// Loading fallback component
const ComponentLoader = () => (
  <div className="flex items-center justify-center p-4">
    <div className="w-6 h-6 border-2 border-gray-600 border-t-gray-400 rounded-full animate-spin" />
  </div>
);

export function GameLayout() {
  const [isLeaderboardExpanded, setIsLeaderboardExpanded] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const { currentPhase, connectedUsers } = useGameState();

  // Track chat messages for new message detection
  const chatMessages = useSelector((state: RootState) => state.chat.messages);
  const lastMessageTimestampRef = useRef<number>(0);

  // Detect new messages when chat is closed
  useEffect(() => {
    if (chatMessages.length > 0) {
      const latestMessage = chatMessages[chatMessages.length - 1];
      if (latestMessage.timestamp > lastMessageTimestampRef.current) {
        // Only mark as new if chat is closed
        if (!isChatOpen) {
          setHasNewMessages(true);
        }
        lastMessageTimestampRef.current = latestMessage.timestamp;
      }
    }
  }, [chatMessages, isChatOpen]);

  // Reset new messages indicator when chat opens
  useEffect(() => {
    if (isChatOpen) {
      setHasNewMessages(false);
    }
  }, [isChatOpen]);

  // Memoize the toggle function to prevent unnecessary re-renders
  const toggleLeaderboard = useCallback(() => {
    setIsLeaderboardExpanded((prev) => !prev);
  }, []);

  return (
    <main className="flex-1 flex flex-col lg:landscape:flex-row min-h-0 relative lg:landscape:overflow-hidden">
      {/* Background GIF - Contextual based on game phase */}
      <BackgroundGif opacity={0.25} />

      {/* Combined Trollbox + Connected Users widget - Fixed bottom right */}
      <div className="fixed bottom-4 right-4 z-50">
        <div className="relative">
          {/* Combined pill: chat icon + green dot + user count */}
          <button
            type="button"
            onClick={() => setIsChatOpen((v) => !v)}
            className="relative flex items-center gap-2 bg-gray-900/90 backdrop-blur-sm border border-gray-700 rounded-full px-3 py-1.5 shadow-lg cursor-pointer"
            style={
              hasNewMessages
                ? {
                    filter: 'drop-shadow(0 0 8px rgba(250, 204, 21, 0.6))',
                    animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
                  }
                : {}
            }
          >
            {/* Chat icon */}
            <span className="text-sm">💬</span>
            {/* Connected users */}
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 lg:landscape:w-2 lg:landscape:h-2 rounded-full bg-green-400 animate-pulse" />
              <span className="font-semibold text-xs lg:text-sm text-white">
                {connectedUsers}
              </span>
            </div>
          </button>

          {/* Tooltip on hover for user count */}
          <div className="absolute bottom-full right-0 mb-2 px-3 py-1.5 bg-gray-900 text-white text-xs rounded shadow-lg opacity-0 hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap">
            {connectedUsers}{' '}
            {connectedUsers === 1 ? 'online player' : 'online players'}
          </div>

          {/* Chat panel positioned relative to this widget */}
          <ChatPanel isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
        </div>
      </div>
      {/* Desktop Landscape: Leaderboard as overlay */}
      <div className="hidden lg:landscape:block absolute left-0 top-0 bottom-0 z-20">
        <div
          className={`h-full transition-all duration-300 ${
            isLeaderboardExpanded ? 'w-96' : 'w-2'
          }`}
        >
          <div className="h-full">
            <ErrorBoundary componentName="Leaderboard">
              <Suspense fallback={<ComponentLoader />}>
                <Leaderboard
                  isExpanded={isLeaderboardExpanded}
                  onToggle={toggleLeaderboard}
                  isMobile={false}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Center - Stream Section */}
      <div className="flex-1 lg:h-full flex-shrink-0">
        <div className="h-full p-4">
          <div className="bg-gray-900/50 rounded-lg h-full flex flex-col">
            <div className="flex-1 p-4 min-h-0">
              <div className="w-full h-full">
                <ErrorBoundary componentName="StreamPlayer">
                  <StreamPlayer />
                </ErrorBoundary>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side - Game Components (desktop landscape only) */}
      <div className="hidden lg:landscape:block lg:landscape:w-135 lg:landscape:h-full flex-shrink-0">
        <div className="h-full p-4 space-y-4 overflow-y-auto scrollbar-hide">
          {/* Group related game info components together */}
          <ErrorBoundary componentName="GameInfoSection">
            <MatchInfo />
            {/* Only show BettingInterface during bet phase */}
            {currentPhase === 'bet' && <BettingInterface />}
            <OddsDisplay />
          </ErrorBoundary>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Game Components */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 space-y-4">
          {/* Group related game info components together */}
          <ErrorBoundary componentName="GameInfoSection">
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
          </ErrorBoundary>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Leaderboard at the bottom */}
      <div className="lg:landscape:hidden w-full h-[32rem] flex-shrink-0">
        <div className="h-full p-4">
          <ErrorBoundary componentName="Leaderboard">
            <Suspense fallback={<ComponentLoader />}>
              <Leaderboard
                isExpanded={true}
                onToggle={() => {}}
                isMobile={true}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: Referral Section at the very bottom */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 border-t border-gray-800 bg-gray-900/30">
          <div className="flex justify-center">
            <ErrorBoundary componentName="ReferralSection">
              <Suspense fallback={<ComponentLoader />}>
                <ReferralSection />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* All Non-Desktop-Landscape: How To Play Section at the very bottom */}
      <div className="lg:landscape:hidden w-full flex-shrink-0">
        <div className="p-4 border-t border-gray-800 bg-gray-900/30">
          <div className="flex justify-center">
            <ErrorBoundary componentName="HowToPlaySection">
              <Suspense fallback={<ComponentLoader />}>
                <HowToPlaySection />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </div>
    </main>
  );
}
