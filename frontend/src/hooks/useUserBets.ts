import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

// ❌ SUPPRIMÉ : import { useUserData } from './useUserData';
import { RootState } from '@/redux';
import { useGameState } from '@/redux/hooks';
import {
  selectUserBets,
  setError,
  setUserBets,
  setUserBetsLoading,
} from '@/redux/slices/userBetsSlice';

import { useAutoFetchRateLimit } from './useRateLimit';

export function useUserBets() {
  const dispatch = useDispatch();
  const { publicKey } = useWallet(); // 🔐 Récupérer le wallet pour l'authentification

  // 🔒 Rate limiting pour les requêtes automatiques
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  // ✅ UTILISER REDUX DIRECT : Plus de fetchs multiples !
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );

  const { currentMatch } = useGameState();
  const userBets = useSelector(selectUserBets);
  const [isInitialized, setIsInitialized] = useState(false);

  // 🛡️ Protection contre les fetch multiples
  const [isFetching, setIsFetching] = useState(false);

  // Fonction pour récupérer les bets depuis le backend
  const fetchUserBets = useCallback(
    async (userId: string) => {
      // 🛡️ Empêcher les fetch multiples
      if (isFetching) {
        //console.log("🛡️ Fetch already in progress, skipping...");
        return;
      }

      // 🔐 Vérifier que le wallet est connecté
      if (!publicKey) {
        console.log('🔐 Wallet not connected, skipping user bets fetch...');
        return;
      }

      // 🔒 Vérifier le rate limiting avant de faire la requête
      if (!isAutoFetchAllowed()) {
        console.log('🔒 Rate limit reached for user bets fetch, skipping...');
        return;
      }

      try {
        setIsFetching(true);
        dispatch(setUserBetsLoading(true));

        // 🔄 NOUVEAU : Construire l'URL avec ou sans matchId
        let url = `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/user-bets/${userId}`;
        if (currentMatch?.id) {
          url += `?matchId=${currentMatch.id}`;
        } else {
        }

        const response = await fetch(url, {
          headers: {
            'x-user-wallet': publicKey.toString(), // 🔐 Sécurité : Envoyer le wallet connecté
          },
        });
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (result.success && result.data) {
          // Transformer les données du backend en format UserBet
          const transformedBets = result.data.map((item: any) => ({
            betId: item.bet.id,
            matchId: item.bet.matchId,
            amount: parseFloat(item.bet.volume),
            team: item.bet.team,
            status: item.bet.txIn ? 'confirmed' : 'pending',
            txIn: item.bet.txIn || undefined,
            txOut: item.bet.txOut || undefined,
            invalidMatch: item.bet.invalidMatch || false, // 🆕 AJOUT : Récupérer invalidMatch depuis l'API
            createdAt: item.bet.createdAt,
          }));

          /*console.log("✅ User bets fetched successfully:", {
            count: transformedBets.length,
            matchId: currentMatch?.id || "all matches",
          }); */
          dispatch(setUserBets(transformedBets));
        } else {
          console.error('❌ Failed to fetch user bets:', result.error);
          dispatch(setError(result.error || 'Failed to fetch user bets'));
        }
      } catch (error) {
        console.error('❌ Error fetching user bets:', error);
        dispatch(
          setError(
            error instanceof Error
              ? error.message
              : 'Failed to fetch user bets',
          ),
        );
      } finally {
        dispatch(setUserBetsLoading(false));
        setIsFetching(false); // 🛡️ Réactiver les fetch après completion
      }
    },
    [dispatch, currentMatch?.id, isFetching, publicKey, isAutoFetchAllowed],
  ); // ✅ Dépendances stabilisées

  // Effect pour initialiser les bets
  useEffect(() => {
    if (userStats?.id && !isInitialized && !isFetching) {
      //console.log("🔄 Initializing user bets for userId:", userStats.id);
      fetchUserBets(userStats.id);
      setIsInitialized(true);
    }
  }, [userStats?.id, isInitialized, isFetching]); // ❌ SUPPRIMÉ : fetchUserBets des dépendances

  // 🔄 NOUVEAU : Effect pour nettoyer les bets quand le match change
  useEffect(() => {
    if (currentMatch?.id && userBets.length > 0) {
      // Vérifier si on a des bets d'un autre match
      const betsFromOtherMatches = userBets.filter(
        (bet) => bet.matchId !== currentMatch.id,
      );

      if (betsFromOtherMatches.length > 0) {
        // Garder seulement les bets du match actuel
        const currentMatchBets = userBets.filter(
          (bet) => bet.matchId === currentMatch.id,
        );
        dispatch(setUserBets(currentMatchBets));
      }
    }
  }, [currentMatch?.id, userBets, dispatch]);

  // Effect pour gérer la déconnexion
  useEffect(() => {
    if (!userStats?.id && isInitialized) {
      dispatch(setUserBets([]));
      setIsInitialized(false);
    }
  }, [userStats?.id, isInitialized, dispatch]);

  // Fonction pour rafraîchir manuellement
  const refreshUserBets = useCallback(() => {
    if (userStats?.id && !isFetching) {
      fetchUserBets(userStats.id);
    }
  }, [userStats?.id, fetchUserBets, isFetching]); // ✅ Dépendances stabilisées

  // 🔄 NOUVEAU : Fonction pour obtenir seulement les bets du match actuel
  const getCurrentMatchBets = useCallback(() => {
    if (!currentMatch?.id) return [];
    return userBets.filter((bet) => bet.matchId === currentMatch.id);
  }, [currentMatch?.id, userBets]); // ✅ Dépendances stabilisées

  return {
    userBets,
    currentMatchBets: getCurrentMatchBets(), // 🔄 NOUVEAU : Bets filtrés par match
    refreshUserBets,
    isInitialized,
  };
}
