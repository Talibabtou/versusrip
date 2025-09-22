import { useEffect, useState } from 'react';

import { GamePhase } from '../redux/types';

interface GifCollection {
  hype: string[];
  tension: string[];
  celebration: string[];
  mockery: string[];
}

// GIFs paths from public directory
const GIF_COLLECTIONS: GifCollection = {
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
};

export const useBackgroundGif = (
  currentPhase: GamePhase | null,
  winnerSide?: 'red' | 'blue' | null,
  hasUserWon?: boolean, // Pour détecter si l'user a gagné son pari
) => {
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  const [lastPhase, setLastPhase] = useState<GamePhase | null>(null);

  // Smart GIF selection based on context - only when phase changes
  useEffect(() => {
    if (!currentPhase || currentPhase === lastPhase) return;

    const getRandomGif = (collection: string[]) => {
      if (collection.length === 0) return null;
      const randomGif =
        collection[Math.floor(Math.random() * collection.length)];
      return randomGif; // Return the URL string directly
    };

    let newGif: string | null = null;

    switch (currentPhase) {
      case 'bet':
        // Phase BET: Hype pour encourager les paris
        newGif = getRandomGif(GIF_COLLECTIONS.hype);
        break;

      case 'match':
        // Phase MATCH: Mix de hype (début) et tension (pendant le combat)
        const matchGifs = [...GIF_COLLECTIONS.hype, ...GIF_COLLECTIONS.tension];
        newGif = getRandomGif(matchGifs);
        break;

      case 'reward':
        // Phase REWARD: Célébration si user a gagné, mockery si perdu
        if (hasUserWon === true) {
          newGif = getRandomGif(GIF_COLLECTIONS.celebration);
        } else if (hasUserWon === false) {
          newGif = getRandomGif(GIF_COLLECTIONS.mockery);
        } else {
          // User n'a pas parié ou on ne sait pas -> mix
          const rewardGifs = [
            ...GIF_COLLECTIONS.celebration,
            ...GIF_COLLECTIONS.mockery,
          ];
          newGif = getRandomGif(rewardGifs);
        }
        break;

      default:
        // Fallback: GIFs de hype
        newGif = getRandomGif(GIF_COLLECTIONS.hype);
        break;
    }

    setSelectedGif(newGif);
    setLastPhase(currentPhase);
  }, [currentPhase, winnerSide, hasUserWon, lastPhase]);

  return {
    currentGif: selectedGif,
    isLoading: false, // Plus de loading async
    collections: GIF_COLLECTIONS,
  };
};
