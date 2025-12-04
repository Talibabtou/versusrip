export type Team = 'red' | 'blue';
export type MatchPhase = 'open' | 'locked' | 'wins';

// Core betting types
export interface RawBet {
  bet_id: string | null;
  user_address: string;
  initial_amount_bet: number;
  team: Team;
  referrer_address: string | null;
  tx_signature: string;
}

export interface ComputedBet extends RawBet {
  amount_bet: number;
  contribution_rate?: number;
  payout?: number;
  referrer_royalty?: number;
  house_fee?: number;
  valid_hash?: string | null;
}

export interface BaseInstruction {
  walletAddress: string;
  numSOL: number;
}

// Change from interface to type alias
export type PayoutInstruction = BaseInstruction;

// Configuration types
export interface OracleConfig {
  rpcUrl: string;
  depositGateProgramId: string;
  houseWallet: string;
  jackpotWallet: string;
  autoBettorWallet: string;
  priorityFeeLamports?: number;
  backend: {
    url: string;
    internalToken: string;
  };
  twitch: {
    wsUrl: string;
    channel: string;
    targetRoomId: string;
    targetUserId: string;
  };
}

// Validation types
export interface BaseValidationResult {
  isValid: boolean;
  reason?: string;
}

export interface MatchValidationResult extends BaseValidationResult {
  expectedPayouts: number;
  totalPool: number;
}

export interface ReferralValidationResult {
  hasReferrals: boolean;
  referralCount: number;
  totalReferralFees: number;
}

export interface RateValidationResult extends BaseValidationResult {
  minRate: number;
  maxRate: number;
}

export interface PayoutValidation {
  match: MatchValidationResult;
  referrals: ReferralValidationResult;
  rates: RateValidationResult;
}

// Database types
export interface BetResult {
  userId: string;
  matchId: string;
  fighterId: string;
  team: Team;
  volume: number;
  payout: number;
  txIn: string;
  txOut?: string;
  referrerAddress?: string;
  referrerRoyalty?: number;
  houseFee?: number;
  invalidMatch: boolean;
}

export interface MatchData {
  id?: string;
  redFighter?: string;
  blueFighter?: string;
  phase: string;
  startSlot?: number;
  endSlot?: number;
  isInvalid?: boolean;
}

// Backend API types
export interface BackendConfig {
  baseUrl: string;
  internalToken: string;
}

export interface UserStats {
  totalVolume: number;
  totalPayout: number;
  totalGain: number;
  referralGain: number;
}

export interface MatchStats {
  totalVolume: number;
  redTeamVolume: number;
  blueTeamVolume: number;
  redTeamBets: number;
  blueTeamBets: number;
  referralCount: number;
  referralVolume: number;
}

export interface MatchTiming {
  startTime: Date;
  endTime?: Date;
  duration?: number; // in seconds
  bettingOpenSlot: number;
  bettingCloseSlot: number;
  payoutSlot?: number;
}

export interface MatchResult {
  winner: Team | null;
  winnerName?: string;
  isInvalid?: boolean;
  totalPayouts: number;
  totalHouseFees: number;
  totalReferralRoyalties: number;
}

export interface MemoData {
  color: 'red' | 'blue';
  b_id: string;
  referrerWallet?: string;
}

export interface ErrorContext {
  timestamp: Date;
  phase: string;
  error: string;
  context?: unknown;
}

export interface MatchResultBet {
  betId: string;
  payout: number;
  txOut: string | null;
  referrerRoyalty: number;
}

export interface UnresolvedBet {
  bet: ComputedBet;
  phase: MatchPhase;
  timestamp: Date;
  retryCount: number;
  lastRetry?: Date;
  error?: string;
}

export interface BetResolution {
  betId: string;
  userAddress: string;
  resolutionType: 'payout' | 'refund' | 'invalid';
  amount: number;
  transactionHash?: string;
  timestamp: Date;
  success: boolean;
}
