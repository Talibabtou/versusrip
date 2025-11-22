import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import { useBackgroundGif } from '../../hooks/useBackgroundGif';
import { RootState } from '../../redux';
import { useGameState } from '../../redux/hooks';

interface BackgroundGifProps {
  opacity?: number;
  className?: string;
}

export const BackgroundGif: React.FC<BackgroundGifProps> = ({
  opacity = 0.15,
  className = '',
}) => {
  const { currentPhase, currentMatch } = useGameState();
  const [isHidden, setIsHidden] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  // Determine winner side - MEMOIZED
  const winnerSide = useMemo(() => {
    if (!currentMatch?.winnerName) return null;
    if (currentMatch.winnerName === currentMatch.redFighter) return 'red';
    if (currentMatch.winnerName === currentMatch.blueFighter) return 'blue';
    return null;
  }, [
    currentMatch?.winnerName,
    currentMatch?.redFighter,
    currentMatch?.blueFighter,
  ]);

  // Memoized selector to prevent unnecessary rerenders
  const allUserBets = useSelector(
    (state: RootState) => state.userBets.userBets,
  );

  const userBets = useMemo(() => {
    if (!currentMatch?.id) return [];
    return allUserBets.filter((bet) => bet.matchId === currentMatch.id);
  }, [allUserBets, currentMatch?.id]);

  // Determine if user has won their bets - MEMOIZED
  const hasUserWon = useMemo(() => {
    // No bets = user didn't bet
    if (userBets.length === 0) return undefined;

    // No winner yet = too early to determine
    if (!winnerSide) return undefined;

    // Check if user has any winning bets
    const winningBets = userBets.filter(
      (bet) => bet.team === winnerSide && bet.status === 'confirmed',
    );

    // Has confirmed winning bets = user won
    if (winningBets.length > 0) return true;

    // Has confirmed bets but none won = user lost
    const confirmedBets = userBets.filter((bet) => bet.status === 'confirmed');
    if (confirmedBets.length > 0) return false;

    // Only pending bets = too early to determine
    return undefined;
  }, [userBets, winnerSide]);

  const { currentGif } = useBackgroundGif(currentPhase, winnerSide, hasUserWon);
  const previousGifRef = useRef<string | null>(null);

  // Handlers must be defined before any conditional returns (Rules of Hooks)
  const handleClose = useCallback(() => {
    setIsHidden(true);
  }, []);

  const handleMouseEnter = useCallback(() => {
    setIsHovering(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovering(false);
  }, []);

  // Only reset imageLoaded when GIF actually changes (not on every render)
  useEffect(() => {
    if (currentGif) {
      if (currentGif !== previousGifRef.current) {
        setImageLoaded(false);
        setImageError(false);
        previousGifRef.current = currentGif;
      }
    } else {
      // Reset when GIF is cleared
      if (previousGifRef.current) {
        previousGifRef.current = null;
        setImageLoaded(false);
        setImageError(false);
      }
    }
  }, [currentGif]);

  // Early return AFTER all hooks
  if (!currentGif || isHidden) {
    return null;
  }

  return (
    <div
      className={`
        fixed bottom-4 left-4 pointer-events-auto z-10 
        hidden lg:block
        ${className}
      `}
      style={{ opacity: opacity * 2.5 }} // Plus visible
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative">
        {!imageLoaded && !imageError && (
          <div className="w-40 h-40 bg-gray-800/50 rounded-lg animate-pulse" />
        )}
        {!imageError && currentGif && (
          <img
            key={currentGif}
            src={currentGif}
            alt="Contextual animation"
            width={160}
            height={160}
            className={`
            w-40 h-40 object-contain
            transition-opacity duration-1000 ease-in-out
            rounded-lg
            ${imageLoaded ? 'opacity-100' : 'opacity-0'}
          `}
            style={{
              filter: 'brightness(1.1)',
            }}
            onLoad={() => setImageLoaded(true)}
            onError={() => {
              setImageError(true);
              setImageLoaded(true);
            }}
          />
        )}

        {/* Close button on hover */}
        {isHovering && (
          <button
            onClick={handleClose}
            className="
              absolute -top-2 -right-2 
              w-6 h-6 bg-red-600 hover:bg-red-700 
              text-white text-xs font-bold
              rounded-full border-2 border-white
              flex items-center justify-center
              transition-all duration-200
              shadow-lg cursor-pointer
            "
            title="PLZ STOP"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
};
