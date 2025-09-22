import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppDispatch, RootState } from '@/redux';
import {
  fetchUserStats,
  forceRefetch,
  resetUserStats,
  selectUserStatsShouldRefetch,
} from '@/redux/slices/userStatsSlice';

import { useSimpleNotifications } from './useSimpleNotifications';

/**
 * Hook dédié UNIQUEMENT au fetch des stats utilisateur
 * À utiliser UNE SEULE FOIS dans l'app (page.tsx)
 */
export function useUserStatsFetch() {
  const { connected, publicKey } = useWallet();
  const dispatch = useDispatch<AppDispatch>();
  const { notifyWalletConnected } = useSimpleNotifications();

  // ✅ OPTIMISÉ : Utiliser des selectors optimisés
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );
  const shouldRefetch = useSelector(selectUserStatsShouldRefetch);
  const currentMatch = useSelector(
    (state: RootState) => state.match.currentMatch,
  );

  // 🆕 NOUVEAU : Écouter les changements de phase pour refetch automatique
  const currentPhase = useSelector(
    (state: RootState) => state.match.currentPhase,
  );

  // 🛡️ Protection contre les fetchs multiples
  const hasTriggeredFetch = useRef(false);
  // 🔥 NOUVEAU : Garder une trace de la dernière wallet pour détecter les changements
  const lastWalletRef = useRef<string | null>(null);
  // 🆕 NOUVEAU : Garder une trace de la dernière phase pour détecter les changements
  const lastPhaseRef = useRef<string | null>(null);
  // 🆕 NOUVEAU : Garder une trace des derniers refunds/payouts pour détecter les nouveaux
  const lastRefundsRef = useRef<Set<string>>(new Set());
  const lastPayoutsRef = useRef<Set<string>>(new Set());

  const walletString = publicKey?.toString();
  const isWalletReady = connected && !!walletString;

  // 🔥 NOUVEAU : Détecter les changements de wallet et forcer le refresh
  useEffect(() => {
    if (walletString && walletString !== lastWalletRef.current) {
      dispatch(resetUserStats());
      hasTriggeredFetch.current = false;
      lastWalletRef.current = walletString;

      // 🆕 NOUVEAU : Nettoyer les refs de refunds/payouts (plus nécessaire avec le filtrage par match en cours)
      // lastRefundsRef.current.clear()
      // lastPayoutsRef.current.clear()

      // ✅ RÉACTIVÉ : Notification de connexion wallet avec auto-suppression
      notifyWalletConnected();
    } else if (!walletString && lastWalletRef.current) {
      // Wallet déconnectée
      // ❌ SUPPRIMÉ : Pas de notification de déconnexion wallet
      lastWalletRef.current = null;

      // 🆕 NOUVEAU : Nettoyer les refs de refunds/payouts (plus nécessaire avec le filtrage par match en cours)
      // lastRefundsRef.current.clear()
      // lastPayoutsRef.current.clear()
    }
  }, [walletString, dispatch, notifyWalletConnected]);

  // 🆕 NOUVEAU : Détecter les changements de phase et forcer le refetch
  useEffect(() => {
    if (currentPhase && currentPhase !== lastPhaseRef.current) {
      if (currentPhase === 'bet') {
        dispatch(forceRefetch());
      }
      lastPhaseRef.current = currentPhase;
    }
  }, [currentPhase, dispatch]);

  // 🔄 DÉCLENCHER LE FETCH INITIAL ET GÉRER LES REFETCH
  useEffect(() => {
    if (!isWalletReady || !walletString) return;

    // 1. Fetch initial si pas de données
    if (!userStats && !hasTriggeredFetch.current) {
      hasTriggeredFetch.current = true;
      dispatch(fetchUserStats(walletString));
      return;
    }

    // 2. Refetch si demandé explicitement
    if (shouldRefetch) {
      dispatch(fetchUserStats(walletString));
    }
  }, [isWalletReady, userStats, shouldRefetch, dispatch, walletString]);

  // ❌ SUPPRIMÉ : Détection des refunds/payouts via API
  // Les notifications sont maintenant gérées uniquement par useMatchResolution (SSE)
  // pour éviter les doublons
}
