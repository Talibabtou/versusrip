import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';

/**
 * Load keypair from environment variable
 */
export function loadKeypairFromEnv(): Keypair {
  const privateKey = process.env.JACKPOT_WALLET_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error(
      'JACKPOT_WALLET_PRIVATE_KEY environment variable is required',
    );
  }

  try {
    // Try base58 decode first (Solana format)
    const decoded = bs58.decode(privateKey);
    return Keypair.fromSecretKey(decoded);
  } catch {
    // Try JSON array format
    try {
      const keyArray = JSON.parse(privateKey);
      return Keypair.fromSecretKey(new Uint8Array(keyArray));
    } catch {
      throw new Error('Invalid JACKPOT_WALLET_PRIVATE_KEY format');
    }
  }
}

/**
 * Get wallet balance in SOL
 */
export async function getWalletBalance(
  connection: Connection,
  wallet: PublicKey,
): Promise<number> {
  const balance = await connection.getBalance(wallet);
  return balance / 1e9; // Convert lamports to SOL
}
