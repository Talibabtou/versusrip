import { useEffect, useState } from 'react';

/**
 * Hook pour extraire le referral code de l'URL
 * Exemple: versus.rip/USER1REFCODE → retourne "USER1REFCODE"
 */
export function useUrlReferral() {
  const [referralCode, setReferralCode] = useState<string | null>(null);

  // 🛡️ SÉCURITÉ : Validation du referral code extrait de l'URL
  const isValidReferralCode = (code: string): boolean => {
    return code.length >= 3 && code.length <= 20 && /^[A-Za-z0-9]+$/.test(code);
  };

  useEffect(() => {
    const extractReferralCode = () => {
      const path = window.location.pathname; // "/USER1REFCODE"
      const match = path.match(/^\/([a-zA-Z0-9]+)$/);

      if (match && match[1]) {
        const extractedCode = match[1];
        // 🛡️ SÉCURITÉ : Valider le code avant de l'accepter
        if (isValidReferralCode(extractedCode)) {
          setReferralCode(extractedCode); // "USER1REFCODE"
        } else {
          console.warn(
            `🔗 [URL Referral] Invalid referral code format detected: ${extractedCode}`,
          );
          setReferralCode(null); // Rejeter les codes invalides
        }
      } else {
        setReferralCode(null); // Reset si pas de code
      }
    };

    // Extraire immédiatement
    extractReferralCode();

    // Écouter les changements d'URL (pour la navigation SPA)
    const handlePopState = () => extractReferralCode();
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  return referralCode;
}
