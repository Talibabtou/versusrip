// ============================================
// 🎰 JACKPOT - TYPES
// ============================================

export interface JackpotConfig {
  port: number;
  backend: {
    url: string;
    token: string;
  };
  solana: {
    rpcUrl: string;
    walletPrivateKey: string;
  };
  jackpot: {
    triggerChance: number; // 1/300 = 0.003333...
  };
}

// Request from backend
export interface JackpotCheckRequest {
  matchId: string;
  winner: 'red' | 'blue';
  winners: Array<{
    wallet: string;
    betId: string;
    betAmount: number;
  }>;
  timestamp: number;
}

// Response to backend
export interface JackpotResult {
  triggered: boolean;
  matchId: string;
  jackpotAmount?: number;
  distributions?: Array<{
    wallet: string;
    amount: number;
    txOut: string;
  }>;
  timestamp: number;
}

// Internal jackpot state
export interface JackpotState {
  currentBalance: number; // SOL balance in wallet
}

