import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';

import { RootState } from '@/redux';

import { useReferral } from './useReferral';
import { useUrlReferral } from './useUrlReferral';

/**
 * Hook pour LIRE les données utilisateur (sans fetch)
 * Le fetch est géré par useUserStatsFetch dans page.tsx
 */
export function useUserData() {
  const { connected, publicKey } = useWallet();

  // ✅ OPTIMISÉ : Utiliser des selectors optimisés
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );
  const isLoading = useSelector(
    (state: RootState) => state.userStats.isLoading,
  );
  const error = useSelector((state: RootState) => state.userStats.error);

  // 🔗 NOUVEAU : Hook pour détecter le referral code dans l'URL
  const urlReferralCode = useUrlReferral(); // "USER1REFCODE"
  const { setReferrer } = useReferral();

  // 🔗 NOUVEAU : Ref pour s'assurer que l'auto-referral n'est déclenché qu'une seule fois
  const hasAutoReferralBeenAttempted = useRef(false);

  const walletString = publicKey?.toString();
  const isWalletReady = connected && !!walletString;

  // 🔗 NOUVEAU : Auto-appliquer le referral code de l'URL
  useEffect(() => {
    // Quand user se connecte ET qu'il n'a pas de referrer ET qu'il y a un code dans l'URL
    // ET que l'auto-referral n'a pas encore été tenté pour cette session
    if (
      userStats &&
      !userStats.referrerId &&
      urlReferralCode &&
      walletString &&
      !hasAutoReferralBeenAttempted.current
    ) {
      // 🔗 SÉCURITÉ : Le code est déjà validé dans useUrlReferral, on peut faire confiance
      /*console.log(
        `🔗 [URL Referral] Auto-applying referral code: ${urlReferralCode}`
      );*/
      setReferrer(urlReferralCode); // setReferrer prend seulement le referrerCode
      hasAutoReferralBeenAttempted.current = true; // Marquer comme tenté
    }
  }, [userStats, urlReferralCode, walletString, setReferrer]);

  return { userStats, isLoading, error };
}
