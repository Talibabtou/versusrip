import { JackpotConfig } from '@/types';

/**
 * Load configuration from environment variables
 */
export function loadConfig(): JackpotConfig {
  const port = parseInt(process.env.PORT || '3003', 10);
  const backendUrl = process.env.BACKEND_URL;
  const backendToken = process.env.JACKPOT_TOKEN;
  const rpcUrl = process.env.SOLANA_RPC_URL;
  const walletPrivateKey = process.env.JACKPOT_WALLET_PRIVATE_KEY;

  if (!backendUrl) {
    throw new Error('BACKEND_URL environment variable is required');
  }
  if (!backendToken) {
    throw new Error('JACKPOT_TOKEN environment variable is required');
  }
  if (!rpcUrl) {
    throw new Error('SOLANA_RPC_URL environment variable is required');
  }
  if (!walletPrivateKey) {
    throw new Error(
      'JACKPOT_WALLET_PRIVATE_KEY environment variable is required',
    );
  }

  return {
    port,
    backend: {
      url: backendUrl,
      token: backendToken,
    },
    solana: {
      rpcUrl,
      walletPrivateKey,
    },
    jackpot: {
      triggerChance: 1 / 300, // 100% chance for testing (change back to 1/300 for production)
    },
  };
}
