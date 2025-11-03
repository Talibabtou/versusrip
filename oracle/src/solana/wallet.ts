import { Keypair } from '@solana/web3.js';
import fs from 'fs';
import path from 'path';

/**
 * Loads keypair from environment variable (Railway) or file path (local)
 * @returns Loaded keypair
 * @throws Error if keypair cannot be loaded
 */
export function loadKeypairFromEnv(): Keypair {
  // Try to load from environment variable first (Railway)
  const walletJson = process.env.DEPOSIT_GATE_JSON;
  if (walletJson) {
    try {
      const keyJson = JSON.parse(walletJson);
      const secret = Uint8Array.from(keyJson);
      return Keypair.fromSecretKey(secret);
    } catch (error) {
      throw new Error(`Failed to parse DEPOSIT_GATE_JSON: ${error}`);
    }
  }

  // Fallback to file path (local development)
  const walletPath = process.env.ORACLE_WALLET_PATH;
  if (!walletPath) {
    throw new Error(
      'Neither DEPOSIT_GATE_JSON nor ORACLE_WALLET_PATH is set. Provide either the JSON array or the path to your wallet keypair file.',
    );
  }

  try {
    const fullPath = path.resolve(walletPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Wallet file not found at: ${fullPath}`);
    }

    const keyData = fs.readFileSync(fullPath, 'utf-8');
    const keyJson = JSON.parse(keyData);
    const secret = Uint8Array.from(keyJson);
    return Keypair.fromSecretKey(secret);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in wallet file: ${walletPath}`);
    }
    throw new Error(`Failed to load wallet from ${walletPath}: ${error}`);
  }
}
