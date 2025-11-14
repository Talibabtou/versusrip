// ============================================
// 🏗️ Versus - DATABASE MODELS
// ============================================
// Interfaces TypeScript complètes pour toutes les tables
// Basées sur le schéma réel de la DB

// ============================================
// 🔗 TYPES COMMUNS
// ============================================

export type UUID = string;
export type Timestamp = Date;
export type Numeric = number; // Pour numeric(12,6)

// ============================================
// 🎯 ENUMS
// ============================================

export enum BetTeam {
  RED = 'red',
  BLUE = 'blue',
}

export enum AchievementCheckType {
  USER_FIELD = 'user_field',
  BET_WINS = 'bet_wins',
  BET_LOSSES = 'bet_losses',
  REFERRAL_COUNT = 'referral_count',
  WIN_STREAK = 'win_streak',
  SPECIAL = 'special',
}

export enum AchievementOperator {
  GREATER_EQUAL = '>=',
  GREATER = '>',
  EQUAL = '=',
  IS_NOT_NULL = 'IS NOT NULL',
}

// ============================================
// 👤 USERS TABLE
// ============================================

export interface User {
  id: UUID;
  wallet: string; // varchar(44)
  nbBet: number; // integer, default 0
  totalVolume: Numeric; // numeric(12,6), default 0
  totalPayout: Numeric; // numeric(12,6), default 0
  totalGain: Numeric; // numeric(12,6), default 0

  // Système de référençage
  refCode?: string; // varchar(20), unique, nullable
  referralGain: Numeric; // numeric(12,6), default 0
  referrerId?: UUID; // uuid, nullable, foreign key to users.id
  refCount: number; // integer, default 0

  // Jackpot
  totalJackpot: Numeric; // numeric(12,6), default 0

  // Métadonnées
  lastLogin: Timestamp; // timestamp with time zone, default now()
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🥊 FIGHTERS TABLE
// ============================================

export interface Fighter {
  id: UUID;
  name: string; // varchar(100), unique, not null

  // Statistiques
  nbFight: number; // integer, default 0
  nbBet: number; // integer, default 0
  win: number; // integer, default 0
  lose: number; // integer, default 0
  elo: Numeric; // numeric(8,2), default 1200.00

  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🏆 MATCHES TABLE
// ============================================

export interface Match {
  id: UUID;

  // Combattants
  redFighterId: UUID; // uuid, not null, foreign key to fighters.id
  blueFighterId: UUID; // uuid, not null, foreign key to fighters.id
  winnerId?: UUID; // uuid, nullable, foreign key to fighters.id

  // Volumes et paris
  volRed: Numeric; // numeric(12,6), default 0
  volBlue: Numeric; // numeric(12,6), default 0
  nbBet: number; // integer, default 0

  // Jackpot
  jackpotId?: UUID; // uuid, nullable, foreign key to jackpot.id

  // Métadonnées
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 💰 BETS TABLE
// ============================================

export interface Bet {
  id: UUID;

  // Relations
  userId: UUID; // uuid, not null, foreign key to users.id
  matchId: UUID; // uuid, not null, foreign key to matches.id
  fighterId: UUID; // uuid, not null, foreign key to fighters.id

  // Données de pari
  team: BetTeam; // varchar(4), not null, check (team IN ('red', 'blue'))
  volume: Numeric; // numeric(12,6), not null, check (volume > 0)
  payout: Numeric; // numeric(12,6), default 0, check (payout >= 0)

  // Transactions Solana
  txIn: string; // varchar(88), not null
  txOut?: string; // varchar(88), nullable
  invalidMatch: boolean; // boolean, default false

  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🏅 ACHIEVEMENTS TABLE
// ============================================

export interface Achievement {
  id: UUID;

  // Identifiants
  key: string; // varchar(50), unique, not null
  name: string; // varchar(100), not null

  // Conditions de vérification
  checkType: AchievementCheckType; // varchar(30), not null
  checkField?: string; // varchar(30), nullable
  checkValue: Numeric; // numeric(12,6), not null
  checkOperator: AchievementOperator; // varchar(15), default '>='

  // Métadonnées
  sortOrder: number; // integer, default 0
  isActive: boolean; // boolean, default true
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🎖️ USER ACHIEVEMENTS TABLE
// ============================================

export interface UserAchievement {
  userId: UUID; // uuid, not null, foreign key to users.id
  achievementId: UUID; // uuid, not null, foreign key to achievements.id

  // Métadonnées
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🎰 JACKPOT TABLE
// ============================================

export interface Jackpot {
  id: UUID;
  jackpotNumber: number; // integer, not null, unique
  matchId: UUID; // uuid, not null, foreign key to matches.id
  amount: Numeric; // numeric(12,6), not null
  nbUsers: number; // integer, not null, default 0
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🎰 JACKPOT DISTRIBUTIONS TABLE
// ============================================

export interface JackpotDistribution {
  id: UUID;
  jackpotId: UUID; // uuid, not null, foreign key to jackpot.id
  jackpotNumber: number; // integer, not null
  userId: UUID; // uuid, not null, foreign key to users.id
  wallet: string; // varchar(44), not null
  betAmount: Numeric; // numeric(12,6), not null
  amount: Numeric; // numeric(12,6), not null
  txOut?: string; // varchar(88), nullable
  createdAt: Timestamp; // timestamp with time zone, default now()
}

// ============================================
// 🔗 INTERFACES AVEC RELATIONS
// ============================================

export interface UserWithRelations extends User {
  referrer?: User;
  referrals: User[];
  bets: Bet[];
  userAchievements: UserAchievement[];
  jackpotDistributions: JackpotDistribution[];
}

export interface FighterWithRelations extends Fighter {
  redMatches: Match[];
  blueMatches: Match[];
  wonMatches: Match[];
  bets: Bet[];
}

export interface MatchWithRelations extends Match {
  redFighter: Fighter;
  blueFighter: Fighter;
  winner?: Fighter;
  bets: Bet[];
  jackpot?: Jackpot;
}

export interface BetWithRelations extends Bet {
  user: User;
  match: Match;
  fighter: Fighter;
}

export interface AchievementWithRelations extends Achievement {
  userAchievements: UserAchievement[];
}

export interface UserAchievementWithRelations extends UserAchievement {
  user: User;
  achievement: Achievement;
}

export interface JackpotWithRelations extends Jackpot {
  match: Match;
  distributions: JackpotDistribution[];
}

export interface JackpotDistributionWithRelations extends JackpotDistribution {
  jackpot: Jackpot;
  user: User;
}

// ============================================
// 📝 TYPES POUR CRÉATION/MISE À JOUR
// ============================================

export type CreateUser = Omit<User, 'id' | 'createdAt' | 'lastLogin'>;
export type UpdateUser = Partial<Omit<User, 'id' | 'createdAt'>>;

export type CreateFighter = Omit<Fighter, 'id' | 'createdAt'>;
export type UpdateFighter = Partial<Omit<Fighter, 'id' | 'createdAt'>>;

export type CreateMatch = Omit<Match, 'id' | 'createdAt'>;
export type UpdateMatch = Partial<Omit<Match, 'id' | 'createdAt'>>;

export type CreateBet = Omit<Bet, 'id' | 'createdAt'>;
export type UpdateBet = Partial<Omit<Bet, 'id' | 'createdAt'>>;

export type CreateAchievement = Omit<Achievement, 'id' | 'createdAt'>;
export type UpdateAchievement = Partial<Omit<Achievement, 'id' | 'createdAt'>>;

export type CreateUserAchievement = Omit<UserAchievement, 'createdAt'>;
export type UpdateUserAchievement = Partial<Omit<UserAchievement, 'createdAt'>>;

export type CreateJackpot = Omit<Jackpot, 'id' | 'createdAt'>;
export type UpdateJackpot = Partial<Omit<Jackpot, 'id' | 'createdAt'>>;

export type CreateJackpotDistribution = Omit<
  JackpotDistribution,
  'id' | 'createdAt'
>;
export type UpdateJackpotDistribution = Partial<
  Omit<JackpotDistribution, 'id' | 'createdAt'>
>;
