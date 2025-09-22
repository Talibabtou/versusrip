import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useState } from 'react';

import { useAutoFetchRateLimit } from './useRateLimit';

// ============================================
// 🔗 TYPES POUR LES REFERRALS
// ============================================

interface CreateReferralCodeRequest {
  wallet: string;
  code: string;
}

interface CreateReferralCodeResponse {
  success: boolean;
  data?: {
    code: string;
    message: string;
  };
  error?: string;
}

interface SetReferrerRequest {
  wallet: string;
  referrerCode: string;
}

interface SetReferrerResponse {
  success: boolean;
  data?: {
    referrerId: string;
    referrerWallet: string;
    message: string;
  };
  error?: string;
}

interface CheckReferralCodeResponse {
  success: boolean;
  data?: {
    code: string;
    ownerWallet: string;
    referralCount: number;
    totalEarnings: number;
    message: string;
  };
  error?: string;
}

// ============================================
// 🎯 VALIDATION HARMONISÉE AVEC LE BACKEND
// ============================================

// Même regex que le backend : ^[A-Za-z0-9]+$
const REFERRAL_CODE_REGEX = /^[A-Za-z0-9]+$/;

// Même conditions que le backend
export function isValidReferralCode(code: string): boolean {
  return (
    code.length >= 3 && code.length <= 20 && REFERRAL_CODE_REGEX.test(code)
  );
}

// ============================================
// 🚀 HOOK PRINCIPAL
// ============================================

export function useReferral() {
  const { connected, publicKey } = useWallet();

  // 🔒 Rate limiting pour les requêtes automatiques
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  // États de chargement pour chaque opération
  const [isCreatingCode, setIsCreatingCode] = useState(false);
  const [isSettingReferrer, setIsSettingReferrer] = useState(false);
  const [isCheckingCode, setIsCheckingCode] = useState(false);

  // États d'erreur
  const [createError, setCreateError] = useState<string | null>(null);
  const [setReferrerError, setSetReferrerError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  // États de succès
  const [createSuccess, setCreateSuccess] = useState(false);
  const [setReferrerSuccess, setSetReferrerSuccess] = useState(false);

  // ============================================
  // 🎯 CRÉER UN CODE DE REFERRAL
  // ============================================

  const createReferralCode = useCallback(
    async (code: string) => {
      if (!connected || !publicKey) {
        setCreateError('Wallet not connected');
        return null;
      }

      // 🔗 HARMONISÉ : Même validation que le backend
      if (!isValidReferralCode(code)) {
        setCreateError(
          'Code must be 3-20 characters, letters and numbers only',
        );
        return null;
      }

      // 🔒 Vérifier le rate limiting avant de faire la requête
      if (!isAutoFetchAllowed()) {
        setCreateError('Rate limit reached, please wait before creating code');
        return null;
      }

      try {
        setIsCreatingCode(true);
        setCreateError(null);
        setCreateSuccess(false);

        const response = await fetch(
          `${
            process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
          }/api/referral/create-code`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-user-wallet': publicKey.toString(), // 🔐 Sécurité : Envoyer le wallet pour l'authentification
            },
            body: JSON.stringify({
              wallet: publicKey.toString(),
              code: code, // 🔗 RESPECTER LA CASE EXACTE !
            }),
          },
        );

        const result: CreateReferralCodeResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Failed to create referral code');
        }

        setCreateSuccess(true);

        // Reset success after 3 seconds
        setTimeout(() => setCreateSuccess(false), 3000);

        return result.data;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        setCreateError(errorMessage);
        console.error('❌ Error creating referral code:', error);

        // ✅ IMPROVEMENT: Clearer error messages
        if (errorMessage.includes('already exists')) {
          setCreateError('This code already exists, please choose another one');
        } else if (errorMessage.includes('Network')) {
          setCreateError('Connection error, please try again');
        } else if (errorMessage.includes('Rate limit')) {
          setCreateError('Too many attempts, please wait');
        }

        return null;
      } finally {
        // ✅ IMPORTANT: Always unblock loading state
        setIsCreatingCode(false);
      }
    },
    [connected, publicKey],
  );

  // ============================================
  // 🔗 DÉFINIR UN REFERRER
  // ============================================

  const setReferrer = useCallback(
    async (referrerCode: string) => {
      if (!connected || !publicKey) {
        setSetReferrerError('Wallet not connected');
        return null;
      }

      // 🔗 HARMONISÉ : Même validation que le backend
      if (!isValidReferralCode(referrerCode)) {
        setSetReferrerError(
          'Code must be 3-20 characters, letters and numbers only',
        );
        return null;
      }

      // 🔒 Vérifier le rate limiting avant de faire la requête
      if (!isAutoFetchAllowed()) {
        setSetReferrerError(
          'Rate limit reached, please wait before setting referrer',
        );
        return null;
      }

      try {
        setIsSettingReferrer(true);
        setSetReferrerError(null);
        setSetReferrerSuccess(false);

        //console.log("🔗 Setting referrer with code:", referrerCode);

        const response = await fetch(
          `${
            process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
          }/api/referral/set-referrer`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-user-wallet': publicKey.toString(), // 🔐 Sécurité : Envoyer le wallet pour l'authentification
            },
            body: JSON.stringify({
              wallet: publicKey.toString(),
              referrerCode: referrerCode, // 🔗 RESPECTER LA CASE EXACTE !
            }),
          },
        );

        const result: SetReferrerResponse = await response.json();
        //console.log("📡 Set referrer response:", result);

        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Failed to set referrer');
        }

        setSetReferrerSuccess(true);

        // Reset success after 3 seconds
        setTimeout(() => setSetReferrerSuccess(false), 3000);

        return result.data;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        setSetReferrerError(errorMessage);
        console.error('❌ Error setting referrer:', error);
        return null;
      } finally {
        setIsSettingReferrer(false);
      }
    },
    [connected, publicKey],
  );

  // ============================================
  // 🔍 VÉRIFIER UN CODE DE REFERRAL
  // ============================================

  const checkReferralCode = useCallback(async (code: string) => {
    // 🔗 HARMONISÉ : Même validation que le backend
    if (!isValidReferralCode(code)) {
      setCheckError('Code must be 3-20 characters, letters and numbers only');
      return null;
    }

    // 🔒 Vérifier le rate limiting avant de faire la requête
    if (!isAutoFetchAllowed()) {
      setCheckError('Rate limit reached, please wait before checking code');
      return null;
    }

    try {
      setIsCheckingCode(true);
      setCheckError(null);

      //console.log("🔍 Checking referral code:", code);

      const response = await fetch(
        `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/referral/check-code/${code}`,
      ); // 🔗 RESPECTER LA CASE EXACTE !
      const result: CheckReferralCodeResponse = await response.json();

      // 🔥 NOUVEAU LOGIQUE : 404 + success: false = Code DISPONIBLE !
      if (response.status === 404 && !result.success) {
        return null; // null = code disponible (pas d'erreur)
      }

      // Si on a une vraie erreur (pas 404)
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to check referral code');
      }

      // Si on arrive ici, le code EXISTE (déjà pris)
      //console.log("❌ Referral code already exists:", result.data?.code);
      return result.data;
    } catch (error) {
      // 🔥 NOUVEAU : Ne pas logger les 404 comme des erreurs
      if (error instanceof Error && error.message.includes('404')) {
        return null;
      }

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      setCheckError(errorMessage);
      console.error('❌ Error checking referral code:', error);

      // ✅ IMPROVEMENT: Clearer error messages
      if (errorMessage.includes('Network')) {
        setCheckError('Connection error, please try again');
      } else if (errorMessage.includes('Rate limit')) {
        setCheckError('Too many attempts, please wait');
      }

      return null;
    } finally {
      // ✅ IMPORTANT: Always unblock loading state
      setIsCheckingCode(false);
    }
  }, []);

  // ============================================
  // 🧹 UTILITIES
  // ============================================

  const clearErrors = useCallback(() => {
    setCreateError(null);
    setSetReferrerError(null);
    setCheckError(null);
  }, []);

  const resetStates = useCallback(() => {
    setCreateSuccess(false);
    setSetReferrerSuccess(false);
    clearErrors();
  }, [clearErrors]);

  // ============================================
  // 📤 HOOK RETURN
  // ============================================

  return {
    // Actions
    createReferralCode,
    setReferrer,
    checkReferralCode,

    // États de chargement
    isCreatingCode,
    isSettingReferrer,
    isCheckingCode,

    // États d'erreur
    createError,
    setReferrerError,
    checkError,

    // États de succès
    createSuccess,
    setReferrerSuccess,

    // Utilities
    clearErrors,
    resetStates,
    isValidReferralCode, // 🔗 EXPOSE VALIDATION FUNCTION

    // Wallet state
    isConnected: connected,
    walletAddress: publicKey?.toString(),
  };
}
