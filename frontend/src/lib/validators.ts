/**
 * Security validators and sanitizers
 * Protection against injection attacks, overflow, and invalid data formats
 */

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  value?: number;
}

export const validators = {
  /**
   * Validate bet amount
   * - Minimum: 0.01 SOL
   * - Maximum: 1000 SOL
   * - Format: Numbers only, max 2 decimal places
   */
  betAmount: (amount: string): ValidationResult => {
    const num = parseFloat(amount);
    if (isNaN(num)) {
      return {
        isValid: false,
        error: 'Invalid amount - Please enter a number',
      };
    }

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

    if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
      return {
        isValid: false,
        error: 'Maximum 2 decimal places allowed',
      };
    }

    if (amount.includes('e') || amount.includes('E')) {
      return {
        isValid: false,
        error: 'Scientific notation not allowed',
      };
    }

    return { isValid: true, value: num };
  },

  /**
   * Validate Solana wallet address
   * - Length: 32-44 characters
   * - Format: Base58 encoding
   */
  wallet: (wallet: string): ValidationResult => {
    if (wallet.length < 32 || wallet.length > 44) {
      return {
        isValid: false,
        error: 'Invalid wallet address - Incorrect length',
      };
    }

    if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(wallet)) {
      return {
        isValid: false,
        error: 'Invalid wallet address - Incorrect format',
      };
    }

    return { isValid: true };
  },

  /**
   * Validate referral code
   * - Length: 3-20 characters
   * - Format: Alphanumeric only
   * - Reserved words blocked
   */
  referralCode: (code: string): ValidationResult => {
    if (code.length < 3 || code.length > 20) {
      return {
        isValid: false,
        error: 'Code must be between 3 and 20 characters',
      };
    }

    if (!/^[A-Za-z0-9]+$/.test(code)) {
      return {
        isValid: false,
        error: 'Only letters and numbers are allowed',
      };
    }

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
 * Data sanitizers for XSS protection and input normalization
 */
export const sanitizers = {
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

  sanitizeAmount: (amount: string): string => {
    return amount
      .replace(/[^0-9.]/g, '')
      .replace(/\./g, (match, offset, string) => {
        return string.indexOf('.') === offset ? match : '';
      })
      .replace(/\.(\d{0,2})\d*/, '.$1');
  },

  sanitizeReferralCode: (code: string): string => {
    return code
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .substring(0, 20);
  },
};
