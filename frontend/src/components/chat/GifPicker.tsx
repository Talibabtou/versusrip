'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface GifPickerProps {
  onSelectGif: (gifPath: string) => void;
  onClose: () => void;
}

const GIF_CATEGORIES = {
  hype: [
    '/gifs/hype/giga-run.gif',
    '/gifs/hype/marcelomunareto6.gif',
    '/gifs/hype/peepo-police.gif',
    '/gifs/hype/peepo-wicked-steer-steer.gif',
    '/gifs/hype/pepe-box2.gif',
    '/gifs/hype/pepe-dance-hallo.gif',
    '/gifs/hype/pepe-dance.gif',
    '/gifs/hype/pepe-dancing-full.gif',
    '/gifs/hype/pepe-dancing.gif',
    '/gifs/hype/pepe-gaming.gif',
    '/gifs/hype/pepe-guitard.gif',
    '/gifs/hype/pepe-gun.gif',
    '/gifs/hype/pepe-jam.gif',
    '/gifs/hype/pepe-maracas.gif',
    '/gifs/hype/pepe-nom.gif',
    '/gifs/hype/pepe-noodles.gif',
    '/gifs/hype/pepe-party.gif',
    '/gifs/hype/pepe-peepo.gif',
    '/gifs/hype/pepe-saber.gif',
    '/gifs/hype/pepe-shake.gif',
    '/gifs/hype/pepe-the-frog-pepe.gif',
    '/gifs/hype/pepeeee.gif',
    '/gifs/hype/pepepeepo.gif',
    '/gifs/hype/pepepepe.gif',
    '/gifs/hype/rickasley.gif',
    '/gifs/hype/ryu.gif',
    '/gifs/hype/so-cute-7tv.gif',
  ],
  tension: [
    '/gifs/tension/akuma.gif',
    '/gifs/tension/blanka.gif',
    '/gifs/tension/chunli.gif',
    '/gifs/tension/creepy-smile.gif',
    '/gifs/tension/dhalsim.gif',
    '/gifs/tension/haggar.gif',
    '/gifs/tension/honda.gif',
    '/gifs/tension/pepe-box.gif',
    '/gifs/tension/pepe-pepe-the-frog (1).gif',
    '/gifs/tension/pepe-robber.gif',
    '/gifs/tension/pepemuehehehe-pepeevil.gif',
    '/gifs/tension/steer-monka.gif',
  ],
  celebration: [
    '/gifs/celebration/peepoparty.gif',
    '/gifs/celebration/pepe-chunky.gif',
    '/gifs/celebration/pepe-costume.gif',
    '/gifs/celebration/pepe-hack-hack.gif',
    '/gifs/celebration/pepe-hat.gif',
    '/gifs/celebration/pepe-kiss.gif',
    '/gifs/celebration/pepe-money.gif',
    '/gifs/celebration/pepe-wizard.gif',
    '/gifs/celebration/pepe.gif',
    '/gifs/celebration/pepeagain.gif',
    '/gifs/celebration/terry.gif',
  ],
  mockery: [
    '/gifs/mockery/flexo4.gif',
    '/gifs/mockery/mad-pepe.gif',
    '/gifs/mockery/peepo-high.gif',
    '/gifs/mockery/peepohat.gif',
    '/gifs/mockery/peeposadsip.gif',
    '/gifs/mockery/pepe-peepo.gif',
    '/gifs/mockery/pepe-pepe-the-frog.gif',
    '/gifs/mockery/pepe-point-ppoint.gif',
    '/gifs/mockery/pepe-scam.gif',
    '/gifs/mockery/pepe-skill.gif',
    '/gifs/mockery/pepe-the-frog-helicopter.gif',
    '/gifs/mockery/pepe-torche.gif',
    '/gifs/mockery/rain-alone.gif',
  ],
} as const;

export function GifPicker({ onSelectGif, onClose }: GifPickerProps) {
  const [mounted, setMounted] = useState(false);
  const [chatBoxPosition, setChatBoxPosition] = useState({
    bottom: 0,
    right: 0,
  });

  // Combine all GIFs from all categories
  const allGifs = Object.values(GIF_CATEGORIES).flat();

  useEffect(() => {
    setMounted(true);

    // Find the chat input container and calculate its position
    const updatePosition = () => {
      const chatInputContainer = document.querySelector(
        '[data-chat-input-container]',
      );
      if (chatInputContainer) {
        const rect = chatInputContainer.getBoundingClientRect();
        setChatBoxPosition({
          bottom: window.innerHeight - rect.top + 5, // 5px above the input
          right: window.innerWidth - rect.right,
        });
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);

    return () => {
      setMounted(false);
      window.removeEventListener('resize', updatePosition);
    };
  }, []);

  const gifPickerContent = (
    <div
      className="fixed bg-gray-900/95 backdrop-blur-sm border border-gray-700 rounded-lg shadow-xl p-3 z-[100] min-w-96 max-w-[32rem]"
      style={{
        bottom: `${chatBoxPosition.bottom + 10}px`,
        right: `${chatBoxPosition.right}px`,
      }}
    >
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-sm font-semibold text-gray-200">Choose a GIF</h3>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white transition-colors text-sm"
        >
          ✕
        </button>
      </div>

      {/* GIF grid - all GIFs at once */}
      <div className="grid grid-cols-5 gap-2 max-h-96 overflow-y-auto chat-scrollbar">
        {allGifs.map((gifPath, index) => (
          <button
            key={`gif-${index}`}
            onClick={() => onSelectGif(gifPath)}
            className="w-16 h-16 bg-gray-800 rounded border border-gray-600 hover:border-blue-500 transition-colors overflow-hidden group"
            title={`Select GIF`}
          >
            <img
              src={gifPath}
              alt="GIF"
              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </div>
  );

  if (!mounted) {
    return null;
  }

  // Render using portal to document body to escape the chat panel's z-index context
  return createPortal(gifPickerContent, document.body);
}
