import { useEffect, useState } from "react";
import { GamePhase } from "../redux/types";

import { StaticImageData } from "next/image";

interface GifCollection {
  hype: StaticImageData[];
  tension: StaticImageData[];
  celebration: StaticImageData[];
  mockery: StaticImageData[];
}

// Import GIFs directly for Next.js
import hypeGigaRun from "../assets/gifs/hype/giga-run.gif";
import hypeBox2 from "../assets/gifs/hype/pepe-box2.gif";
import hypeDanceHallo from "../assets/gifs/hype/pepe-dance-hallo.gif";
import hypeDance from "../assets/gifs/hype/pepe-dance.gif";
import hypeDancingFull from "../assets/gifs/hype/pepe-dancing-full.gif";
import hypeDancing from "../assets/gifs/hype/pepe-dancing.gif";
import hypeGaming from "../assets/gifs/hype/pepe-gaming.gif";
import hypeGuitard from "../assets/gifs/hype/pepe-guitard.gif";
import hypeGun from "../assets/gifs/hype/pepe-gun.gif";
import hypeJam from "../assets/gifs/hype/pepe-jam.gif";
import hypeMaracas from "../assets/gifs/hype/pepe-maracas.gif";
import hypeNom from "../assets/gifs/hype/pepe-nom.gif";
import hypeNoodles from "../assets/gifs/hype/pepe-noodles.gif";
import hypeParty from "../assets/gifs/hype/pepe-party.gif";
import hypePeepo from "../assets/gifs/hype/pepe-peepo.gif";
import hypeSaber from "../assets/gifs/hype/pepe-saber.gif";
import hypeShake from "../assets/gifs/hype/pepe-shake.gif";
import hypePepeeee from "../assets/gifs/hype/pepeeee.gif";
import hypeRick from "../assets/gifs/hype/rickasley.gif";
import hypeRyu from "../assets/gifs/hype/ryu.gif";

import tensionAkuma from "../assets/gifs/tension/akuma.gif";
import tensionBlanka from "../assets/gifs/tension/blanka.gif";
import tensionChunli from "../assets/gifs/tension/chunli.gif";
import tensionDhalsim from "../assets/gifs/tension/dhalsim.gif";
import tensionHaggar from "../assets/gifs/tension/haggar.gif";
import tensionHonda from "../assets/gifs/tension/honda.gif";
import tensionBox from "../assets/gifs/tension/pepe-box.gif";
import tensionRobber from "../assets/gifs/tension/pepe-robber.gif";
import tensionMonka from "../assets/gifs/tension/steer-monka.gif";

import celebrationParty from "../assets/gifs/celebration/peepoparty.gif";
import celebrationChunky from "../assets/gifs/celebration/pepe-chunky.gif";
import celebrationCostume from "../assets/gifs/celebration/pepe-costume.gif";
import celebrationHat from "../assets/gifs/celebration/pepe-hat.gif";
import celebrationKiss from "../assets/gifs/celebration/pepe-kiss.gif";
import celebrationMoney from "../assets/gifs/celebration/pepe-money.gif";
import celebrationWizard from "../assets/gifs/celebration/pepe-wizard.gif";
import celebrationTerry from "../assets/gifs/celebration/terry.gif";

import mockeryHigh from "../assets/gifs/mockery/peepo-high.gif";
import mockeryHat from "../assets/gifs/mockery/peepohat.gif";
import mockeryScam from "../assets/gifs/mockery/pepe-scam.gif";
import mockerySkill from "../assets/gifs/mockery/pepe-skill.gif";
import mockeryTorche from "../assets/gifs/mockery/pepe-torche.gif";

const GIF_COLLECTIONS: GifCollection = {
  hype: [
    hypeGigaRun,
    hypeBox2,
    hypeDanceHallo,
    hypeDance,
    hypeDancingFull,
    hypeDancing,
    hypeGaming,
    hypeGuitard,
    hypeGun,
    hypeJam,
    hypeMaracas,
    hypeNom,
    hypeNoodles,
    hypeParty,
    hypePeepo,
    hypeSaber,
    hypeShake,
    hypePepeeee,
    hypeRick,
    hypeRyu,
  ],
  tension: [
    tensionAkuma,
    tensionBlanka,
    tensionChunli,
    tensionDhalsim,
    tensionHaggar,
    tensionHonda,
    tensionBox,
    tensionRobber,
    tensionMonka,
  ],
  celebration: [
    celebrationParty,
    celebrationChunky,
    celebrationCostume,
    celebrationHat,
    celebrationKiss,
    celebrationMoney,
    celebrationWizard,
    celebrationTerry,
  ],
  mockery: [mockeryHigh, mockeryHat, mockeryScam, mockerySkill, mockeryTorche],
};

export const useBackgroundGif = (
  currentPhase: GamePhase | null,
  winnerSide?: "red" | "blue" | null,
  hasUserWon?: boolean // Pour détecter si l'user a gagné son pari
) => {
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  const [lastPhase, setLastPhase] = useState<GamePhase | null>(null);

  // Smart GIF selection based on context - only when phase changes
  useEffect(() => {
    if (!currentPhase || currentPhase === lastPhase) return;

    const getRandomGif = (collection: StaticImageData[]) => {
      if (collection.length === 0) return null;
      const randomGif =
        collection[Math.floor(Math.random() * collection.length)];
      return randomGif.src; // Return the URL string from StaticImageData
    };

    let newGif: string | null = null;

    switch (currentPhase) {
      case "bet":
        // Phase BET: Hype pour encourager les paris
        newGif = getRandomGif(GIF_COLLECTIONS.hype);
        break;

      case "match":
        // Phase MATCH: Mix de hype (début) et tension (pendant le combat)
        const matchGifs = [...GIF_COLLECTIONS.hype, ...GIF_COLLECTIONS.tension];
        newGif = getRandomGif(matchGifs);
        break;

      case "reward":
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
