/**
 * 🚦 RATE LIMITING HOOK
 *
 * Pourquoi ce hook ?
 * 1. Protection contre le spam de paris
 * 2. Prévention des attaques par déni de service
 * 3. Limitation des requêtes pour éviter la surcharge
 * 4. Protection de l'expérience utilisateur
 */

import { useCallback, useRef } from 'react';

interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

interface RateLimitResult {
  isAllowed: () => boolean;
  remainingRequests: number;
  resetTime: number;
}

export const useRateLimit = (options: RateLimitOptions): RateLimitResult => {
  const { maxRequests, windowMs } = options;
  const requests = useRef<number[]>([]);
  const lastReset = useRef<number>(Date.now());

  const isAllowed = useCallback(() => {
    const now = Date.now();

    // Nettoyer les requêtes anciennes
    requests.current = requests.current.filter((time) => now - time < windowMs);

    // Vérifier si on peut faire une nouvelle requête
    if (requests.current.length >= maxRequests) {
      return false;
    }

    // Ajouter la nouvelle requête
    requests.current.push(now);
    return true;
  }, [maxRequests, windowMs]);

  const remainingRequests = Math.max(0, maxRequests - requests.current.length);
  const resetTime = lastReset.current + windowMs;

  return {
    isAllowed,
    remainingRequests,
    resetTime,
  };
};

/**
 * 🎯 RATE LIMITING SPÉCIALISÉ POUR LES ACTIONS UTILISATEUR
 *
 * Configuration recommandée :
 * - 10 actions par minute : Place bet, confirm bet, delete bet (ACTIONS UTILISATEUR)
 * - 200 actions par heure : Limite globale (ACTIONS UTILISATEUR)
 * - 1 action par 3 secondes : Éviter les clics rapides (ACTIONS UTILISATEUR)
 *
 * Note: Les requêtes automatiques (fetch stats, SSE, etc.) ne sont PAS limitées
 */
export const useBettingRateLimit = () => {
  const shortTerm = useRateLimit({ maxRequests: 1, windowMs: 3000 }); // 1 action par 3 secondes
  const mediumTerm = useRateLimit({ maxRequests: 10, windowMs: 60000 }); // 10 actions par minute
  const longTerm = useRateLimit({ maxRequests: 200, windowMs: 3600000 }); // 200 actions par heure

  const isAllowed = useCallback(() => {
    return (
      shortTerm.isAllowed() && mediumTerm.isAllowed() && longTerm.isAllowed()
    );
  }, [shortTerm, mediumTerm, longTerm]);

  const getErrorMessage = useCallback(() => {
    if (!shortTerm.isAllowed()) {
      return 'Please wait 3 seconds before making another action';
    }
    if (!mediumTerm.isAllowed()) {
      return 'Rate limit of 10 actions per minute reached';
    }
    if (!longTerm.isAllowed()) {
      return 'Rate limit of 200 actions per hour reached';
    }
    return null;
  }, [shortTerm, mediumTerm, longTerm]);

  return {
    isAllowed,
    getErrorMessage,
    remainingRequests: Math.min(
      shortTerm.remainingRequests,
      mediumTerm.remainingRequests,
      longTerm.remainingRequests,
    ),
  };
};

/**
 * 🔄 RATE LIMITING POUR LES REQUÊTES AUTOMATIQUES
 *
 * Configuration plus permissive pour les requêtes automatiques :
 * - 100 requêtes par minute : Fetch stats, user data, etc.
 * - 1000 requêtes par heure : Limite globale pour les requêtes automatiques
 */
export const useAutoFetchRateLimit = () => {
  const shortTerm = useRateLimit({ maxRequests: 100, windowMs: 60000 }); // 100 req par minute
  const longTerm = useRateLimit({ maxRequests: 1000, windowMs: 3600000 }); // 1000 req par heure

  const isAllowed = useCallback(() => {
    return shortTerm.isAllowed() && longTerm.isAllowed();
  }, [shortTerm, longTerm]);

  return {
    isAllowed,
    remainingRequests: Math.min(
      shortTerm.remainingRequests,
      longTerm.remainingRequests,
    ),
  };
};
