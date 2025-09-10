// ============================================
// 🔗 SOLTYBET V2 - COMMON TYPES
// ============================================
// Types communs, enums et utilitaires pour la DB

// ============================================
// 🆔 TYPES DE BASE
// ============================================

export type UUID = string;
export type Timestamp = Date;
export type Numeric = number; // Pour numeric(12,6)
export type Integer = number; // Pour integer
export type Boolean = boolean;
export type String = string;

// ============================================
// 🎯 ENUMS PRINCIPAUX
// ============================================

export enum BetTeam {
  RED = "red",
  BLUE = "blue",
}

export enum BetStatus {
  PENDING = "pending",
  CONFIRMED = "confirmed",
  CANCELLED = "cancelled",
  COMPLETED = "completed",
}

export enum MatchStatus {
  PENDING = "pending",
  ACTIVE = "active",
  FINISHED = "finished",
  CANCELLED = "cancelled",
}

export enum AchievementCheckType {
  USER_FIELD = "user_field",
  BET_WINS = "bet_wins",
  BET_LOSSES = "bet_losses",
  REFERRAL_COUNT = "referral_count",
  WIN_STREAK = "win_streak",
  SPECIAL = "special",
}

export enum AchievementOperator {
  GREATER_EQUAL = ">=",
  GREATER = ">",
  EQUAL = "=",
  LESS_EQUAL = "<=",
  LESS = "<",
  IS_NOT_NULL = "IS NOT NULL",
  IS_NULL = "IS NULL",
}

// ============================================
// 🔢 TYPES NUMÉRIQUES
// ============================================

export type SolAmount = Numeric; // Pour les montants en SOL
export type Percentage = Numeric; // Pour les pourcentages
export type EloRating = Numeric; // Pour le système ELO

// ============================================
// 📅 TYPES TEMPORELS
// ============================================

export type DateString = string; // Format ISO 8601
export type UnixTimestamp = number; // Timestamp Unix

// ============================================
// 🔐 TYPES DE SÉCURITÉ
// ============================================

export type WalletAddress = string; // Adresse Solana (44 caractères)
export type TransactionHash = string; // Hash de transaction (88 caractères)
export type ReferralCode = string; // Code de référence (20 caractères)

// ============================================
// 📊 TYPES DE VALIDATION
// ============================================

export type ValidationResult<T> = {
  isValid: boolean;
  data?: T;
  errors?: string[];
};
