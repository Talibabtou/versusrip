import { Keypair } from "@solana/web3.js";
import fs from "fs";
import path from "path";

export function loadKeypairFromEnv(): Keypair {
  const walletPath = process.env.ORACLE_WALLET_PATH;
  if (!walletPath) {
    throw new Error(
      "ORACLE_WALLET_PATH not set. Provide the path to your wallet keypair file."
    );
  }

  try {
    const fullPath = path.resolve(walletPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Wallet file not found at: ${fullPath}`);
    }

    const keyData = fs.readFileSync(fullPath, "utf-8");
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
