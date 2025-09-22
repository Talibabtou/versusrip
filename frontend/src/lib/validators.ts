/**
 * 🔒 VALIDATEURS DE SÉCURITÉ
 *
 * Pourquoi ces validateurs ?
 * 1. Protection contre les attaques par injection
 * 2. Validation des limites min/max pour éviter les débordements
 * 3. Vérification du format des données
 * 4. Protection contre les montants invalides
 */

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  value?: number;
}

export const validators = {
  /**
   * 🎯 VALIDATION DES MONTANTS DE PARI
   *
   * Pourquoi cette validation ?
   * - Minimum 0.01 SOL : Respecter les règles de votre app
   * - Maximum 1000 SOL : Éviter les attaques par débordement
   * - Format numérique : Seuls les nombres valides acceptés
   * - 6 décimales max : Correspond à votre schéma DB (precision: 12, scale: 6)
   */
  betAmount: (amount: string): ValidationResult => {
    // 1. Vérifier que c'est un nombre valide
    const num = parseFloat(amount);
    if (isNaN(num)) {
      return {
        isValid: false,
        error: 'Invalid amount - Please enter a number',
      };
    }

    // 2. Vérifier les limites de sécurité
    if (num < 0.01) {
      return {
        isValid: false,
        error: 'Minimum 0.01 SOL required',
      };
    }

    if (num > 1000) {
      return {
        isValid: false,
        error: 'Maximum 1000 SOL allowed',
      };
    }

    // 3. Vérifier le format (max 2 décimales pour les SOL)
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
      return {
        isValid: false,
        error: 'Maximum 2 decimal places allowed',
      };
    }

    // 4. Vérifier qu'il n'y a pas de caractères suspects
    if (amount.includes('e') || amount.includes('E')) {
      return {
        isValid: false,
        error: 'Scientific notation not allowed',
      };
    }

    return { isValid: true, value: num };
  },

  /**
   * 🔐 VALIDATION DES ADRESSES WALLET SOLANA
   *
   * Pourquoi cette validation ?
   * - Format Solana : Adresses de 32-44 caractères en base58
   * - Protection contre l'injection : Seuls les caractères valides acceptés
   * - Vérification de l'intégrité : Format correct obligatoire
   */
  wallet: (wallet: string): ValidationResult => {
    // Vérifier la longueur
    if (wallet.length < 32 || wallet.length > 44) {
      return {
        isValid: false,
        error: 'Invalid wallet address - Incorrect length',
      };
    }

    // Vérifier le format base58 (caractères Solana valides)
    if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(wallet)) {
      return {
        isValid: false,
        error: 'Invalid wallet address - Incorrect format',
      };
    }

    return { isValid: true };
  },

  /**
   * 🎫 VALIDATION DES CODES DE REFERRAL
   *
   * Pourquoi cette validation ?
   * - Longueur contrôlée : 3-20 caractères pour éviter les abus
   * - Caractères alphanumériques uniquement : Pas de caractères spéciaux
   * - Mots interdits : Éviter les codes réservés ou offensants
   */
  referralCode: (code: string): ValidationResult => {
    // Vérifier la longueur
    if (code.length < 3 || code.length > 20) {
      return {
        isValid: false,
        error: 'Code must be between 3 and 20 characters',
      };
    }

    // Vérifier le format alphanumérique
    if (!/^[A-Za-z0-9]+$/.test(code)) {
      return {
        isValid: false,
        error: 'Only letters and numbers are allowed',
      };
    }

    // Vérifier les mots interdits
    const forbiddenWords = [
      'admin',
      'root',
      'test',
      'null',
      'undefined',
      'api',
      'www',
      'http',
      'https',
      'ftp',
      'file',
      'data',
      'javascript',
      'script',
      'sql',
      'select',
      'insert',
      'update',
      'delete',
      'drop',
      'create',
    ];

    if (forbiddenWords.includes(code.toLowerCase())) {
      return {
        isValid: false,
        error: 'Code not allowed - Reserved word',
      };
    }

    return { isValid: true };
  },
};

/**
 * 🧹 SANITISATEURS DE DONNÉES
 *
 * Pourquoi ces sanitiseurs ?
 * - Protection XSS : Échapper les caractères dangereux
 * - Nettoyage des entrées : Supprimer les caractères non désirés
 * - Formatage uniforme : Standardiser les données
 */
export const sanitizers = {
  /**
   * Échapper les caractères dangereux pour éviter XSS
   */
  sanitizeInput: (input: string): string => {
    return input
      .replace(/[<>\"'&]/g, (match) => {
        const escape: { [key: string]: string } = {
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#x27;',
          '&': '&amp;',
        };
        return escape[match];
      })
      .trim();
  },

  /**
   * Nettoyer les montants (garder seulement chiffres et point, max 2 décimales)
   */
  sanitizeAmount: (amount: string): string => {
    return amount
      .replace(/[^0-9.]/g, '') // Garder seulement chiffres et point
      .replace(/\./g, (match, offset, string) => {
        // Garder seulement le premier point
        return string.indexOf('.') === offset ? match : '';
      })
      .replace(/\.(\d{0,2})\d*/, '.$1'); // Limiter à 2 décimales
  },

  /**
   * Nettoyer les codes de referral
   */
  sanitizeReferralCode: (code: string): string => {
    return code
      .replace(/[^A-Za-z0-9]/g, '') // Garder seulement alphanumérique
      .toUpperCase() // Convertir en majuscules
      .substring(0, 20); // Limiter à 20 caractères
  },
};
