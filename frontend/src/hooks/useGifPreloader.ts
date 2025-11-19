import { useEffect, useRef } from 'react';

import { gifCacheService } from '@/services/gifCacheService';

interface GifCollection {
  hype: string[];
  tension: string[];
  celebration: string[];
  mockery: string[];
}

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

const preloadGif = (src: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      gifCacheService.markAsCached(src);
      resolve();
    };
    img.onerror = reject;
    img.src = src;
  });
};

export const useGifPreloader = () => {
  const preloadedRef = useRef<Set<string>>(new Set());
  const isPreloadingRef = useRef(false);

  useEffect(() => {
    if (isPreloadingRef.current || typeof window === 'undefined') return;
    isPreloadingRef.current = true;

    gifCacheService.initCache();
    const cachedUrls = gifCacheService.getCachedUrls();

    const allGifs = [
      ...GIF_COLLECTIONS.hype,
      ...GIF_COLLECTIONS.tension,
      ...GIF_COLLECTIONS.celebration,
      ...GIF_COLLECTIONS.mockery,
    ];

    const preloadBatch = async () => {
      const uncachedGifs = allGifs.filter((gif) => !cachedUrls.has(gif));

      if (uncachedGifs.length === 0) {
        preloadedRef.current = new Set(allGifs);
        return;
      }

      const batchSize = 3;
      for (let i = 0; i < uncachedGifs.length; i += batchSize) {
        const batch = uncachedGifs.slice(i, i + batchSize);
        await Promise.allSettled(
          batch.map((gif) => {
            if (!preloadedRef.current.has(gif)) {
              preloadedRef.current.add(gif);
              return preloadGif(gif);
            }
            return Promise.resolve();
          }),
        );
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      allGifs.forEach((gif) => preloadedRef.current.add(gif));
    };

    preloadBatch();
  }, []);

  return { preloaded: preloadedRef.current };
};
