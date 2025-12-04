import 'dotenv/config';

import { OracleConfig } from '@/types';

/**
 * Loads and validates Oracle configuration from environment variables
 * @returns Validated Oracle configuration
 * @throws Error if required environment variables are missing
 */
export function loadConfig(): OracleConfig {
  const rpcUrl =
    process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
  const depositGateProgramId = process.env.DEPOSIT_GATE_PROGRAM_ID || '';
  const houseWallet = process.env.HOUSE_WALLET_ADDRESS || '';
  const jackpotWallet = process.env.JACKPOT_WALLET_ADDRESS || '';

  const backendUrl = process.env.BACKEND_API_URL || 'http://localhost:3001/api';
  const internalToken = process.env.ORACLE_API_KEY || '';

  const autoBettorWallet = process.env.AUTO_BETTOR_WALLET_ADDRESS || '';

  if (!depositGateProgramId) {
    throw new Error(
      'DEPOSIT_GATE_PROGRAM_ID is required for mainnet operation',
    );
  }
  if (!houseWallet) {
    throw new Error('HOUSE_WALLET_ADDRESS is required for mainnet operation');
  }
  if (!jackpotWallet) {
    throw new Error('JACKPOT_WALLET_ADDRESS is required for jackpot funding');
  }
  if (!internalToken) {
    throw new Error('ORACLE_API_KEY is required for backend communication');
  }

  return {
    rpcUrl,
    depositGateProgramId,
    houseWallet,
    jackpotWallet,
    autoBettorWallet,
    backend: {
      url: backendUrl,
      internalToken,
    },
    twitch: {
      wsUrl: process.env.TWITCH_WS_URL || 'wss://irc-ws.chat.twitch.tv:443',
      channel: process.env.TWITCH_CHANNEL || 'saltybet',
      targetRoomId: process.env.TARGET_ROOM_ID || '43201452',
      targetUserId: process.env.TARGET_USER_ID || '55853880',
    },
  };
}
