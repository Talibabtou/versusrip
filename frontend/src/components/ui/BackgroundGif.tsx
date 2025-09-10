import React, { useState } from "react";
import { useBackgroundGif } from "../../hooks/useBackgroundGif";
import { useGameState } from "../../redux/hooks";

interface BackgroundGifProps {
  opacity?: number;
  className?: string;
}

export const BackgroundGif: React.FC<BackgroundGifProps> = ({
  opacity = 0.15,
  className = "",
}) => {
  const { currentPhase, currentMatch } = useGameState();
  const [isHidden, setIsHidden] = useState(false);
  const [isHovering, setIsHovering] = useState(false);

  // Determine winner side
  const winnerSide =
    currentMatch?.winnerName === currentMatch?.redFighter
      ? "red"
      : currentMatch?.winnerName === currentMatch?.blueFighter
      ? "blue"
      : null;

  // TODO: Plus tard, on ajoutera la logique pour déterminer si l'user a gagné
  // Pour l'instant, on passe undefined
  const hasUserWon = undefined;

  const { currentGif } = useBackgroundGif(currentPhase, winnerSide, hasUserWon);

  if (!currentGif || isHidden) {
    return null;
  }

  const handleClose = () => {
    setIsHidden(true);
  };

  return (
    <div
      className={`
        fixed bottom-4 left-4 pointer-events-auto z-10 
        hidden lg:block
        ${className}
      `}
      style={{ opacity: opacity * 2.5 }} // Plus visible
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      <div className="relative">
        <img
          src={currentGif}
          alt="Contextual animation"
          className="
            w-40 h-40 object-contain
            transition-opacity duration-1000 ease-in-out
            rounded-lg
          "
          style={{
            filter: "brightness(1.1)",
          }}
        />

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
