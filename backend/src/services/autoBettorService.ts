import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const AUTO_BET_AMOUNT = 0.01; // 0.01 SOL per side
const RPC_URL =
  process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const RECIPIENT_WALLET =
  process.env.RECIPIENT_WALLET || 'CUGCP8gmfmY9wk99JHVyY8HBusub5EhDFxib8G6qxku';
const GATE_PROGRAM_ID =
  process.env.GATE_PROGRAM_ID || '5awMTFDmJv3EXEPstpJKD6fJ6FrLfcBw5Ek5CeutvKcM';

// Gate retry configuration
const GATE_RETRY_CONFIG = {
  maxRetries: 5,
  baseDelay: 1000, // Start with 1 second
  maxDelay: 10000, // Max 10 seconds
  backoffMultiplier: 2,
  initialDelay: 2000, // Wait 2 seconds before first attempt
};

// Backend API URL (for internal calls)
const BACKEND_API_URL =
  process.env.BACKEND_API_URL ||
  `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 3001}`;

interface PlaceBetAPIResponse {
  success: boolean;
  data: {
    betId: string;
    userId: string;
    matchId: string;
    team: 'red' | 'blue';
    volume: number;
    createdAt: string;
    referrerWallet: string | null;
  } | null;
  error?: string;
}

interface ConfirmBetAPIResponse {
  success: boolean;
  data: {
    betId: string;
    txIn: string;
    volume: number;
    updatedAt: string;
  } | null;
  error?: string;
}

interface CancelBetAPIResponse {
  success: boolean;
  data: {
    betId: string;
    message: string;
  } | null;
  error?: string;
}

// Utility function for snake_case
const toSnakeCase = (str: string): string => {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
};

// Function to generate sighash
function sighash(nameSpace: string, ixName: string): Buffer {
  const name = toSnakeCase(ixName);
  const preimage = `${nameSpace}:${name}`;
  return Buffer.from(sha256(preimage)).slice(0, 8);
}

function sha256(input: string): Uint8Array {
  return createHash('sha256').update(input).digest();
}

// Get optimal priority fee (simplified version)
async function getOptimalPriorityFee(
  connection: Connection,
  level: 'ultra' = 'ultra',
): Promise<number> {
  try {
    const fee = await connection.getRecentPrioritizationFees();
    if (fee && fee.length > 0) {
      const sorted = fee.map((f) => f.prioritizationFee).sort((a, b) => b - a);
      const index = level === 'ultra' ? 0 : Math.floor(sorted.length / 2);
      return Math.max(sorted[index] || 50000, 50000);
    }
  } catch (error) {
    console.error('Error getting priority fee:', error);
  }
  return 50000; // Default fallback
}

// Check if error is GateClosed
function isGateClosedError(error: unknown): boolean {
  if (error instanceof Error) {
    const errorMessage = error.message.toLowerCase();
    const errorString = JSON.stringify(error).toLowerCase();
    return (
      errorMessage.includes('gateclosed') ||
      errorMessage.includes('0x1770') ||
      errorString.includes('gateclosed') ||
      errorString.includes('0x1770')
    );
  }
  return false;
}

// Sleep helper
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class AutoBettorService {
  private keypair: Keypair | null = null;
  private autoBettorWalletAddress: string | null = null;
  private autoBettorUserId: string | null = null;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    const walletAddress = process.env.AUTO_BETTOR_WALLET_ADDRESS;

    if (!walletAddress) {
      console.warn(
        '⚠️ Auto-bettor not configured: AUTO_BETTOR_WALLET_ADDRESS required',
      );
      return;
    }

    try {
      let secretKey: Uint8Array;

      // Try to load from environment variable first (Railway)
      const autobetJson = process.env.AUTOBET_JSON;
      if (autobetJson) {
        try {
          const keyJson = JSON.parse(autobetJson);
          if (Array.isArray(keyJson) && keyJson.length === 64) {
            secretKey = Uint8Array.from(keyJson);
          } else {
            throw new Error('Invalid JSON array format - must be 64 numbers');
          }
        } catch (error) {
          throw new Error(`Failed to parse AUTOBET_JSON: ${error}`);
        }
      } else {
        // Fallback to file path (local development)
        const walletPath = process.env.AUTO_BETTOR_WALLET_PATH;
        if (!walletPath) {
          throw new Error(
            'Neither AUTOBET_JSON nor AUTO_BETTOR_WALLET_PATH is set. Provide either the JSON array or the path to your wallet keypair file.',
          );
        }

        try {
          const fullPath = path.resolve(walletPath);
          if (!fs.existsSync(fullPath)) {
            throw new Error(`Wallet file not found at: ${fullPath}`);
          }

          const keyData = fs.readFileSync(fullPath, 'utf-8');
          const keyJson = JSON.parse(keyData);
          if (Array.isArray(keyJson) && keyJson.length === 64) {
            secretKey = Uint8Array.from(keyJson);
          } else {
            throw new Error('Invalid JSON array format - must be 64 numbers');
          }
        } catch (error) {
          if (error instanceof SyntaxError) {
            throw new Error(`Invalid JSON in wallet file: ${walletPath}`);
          }
          throw new Error(`Failed to load wallet from ${walletPath}: ${error}`);
        }
      }

      this.keypair = Keypair.fromSecretKey(secretKey);

      // Verify wallet address matches
      if (this.keypair.publicKey.toBase58() !== walletAddress) {
        throw new Error('Wallet address does not match private key');
      }

      this.autoBettorWalletAddress = walletAddress;

      // Get or create auto-bettor user via API
      this.autoBettorUserId =
        await this.getOrCreateAutoBettorUser(walletAddress);

      this.initialized = true;
      console.log(
        `✅ Auto-bettor initialized: ${walletAddress} (user: ${this.autoBettorUserId})`,
      );
    } catch (error) {
      console.error('❌ Failed to initialize auto-bettor:', error);
      throw error;
    }
  }

  private async getOrCreateAutoBettorUser(
    walletAddress: string,
  ): Promise<string> {
    // Use API to get/create user (or direct DB access for initialization only)
    // For now, we'll use direct DB access during initialization
    // In production, you might want to use the users API endpoint
    const { db } = await import('../config/database');
    const { users } = await import('../db/schema');
    const { eq } = await import('drizzle-orm');

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.wallet, walletAddress))
      .limit(1);

    if (existingUser.length > 0) {
      return existingUser[0].id;
    }

    const [newUser] = await db
      .insert(users)
      .values({
        wallet: walletAddress,
        nbBet: 0,
        totalVolume: '0',
        totalPayout: '0',
        totalGain: '0',
        referralGain: '0',
        refCode: null,
        referrerId: null,
        refCount: 0,
        totalJackpot: '0',
      })
      .returning({ id: users.id });

    return newUser.id;
  }

  async placeAutoBets(matchId: string): Promise<void> {
    if (
      !this.initialized ||
      !this.keypair ||
      !this.autoBettorUserId ||
      !this.autoBettorWalletAddress
    ) {
      console.warn('⚠️ Auto-bettor not initialized, skipping bets');
      return;
    }

    try {
      // Get match info via API or direct DB access
      const { db } = await import('../config/database');
      const { matches } = await import('../db/schema');
      const { eq } = await import('drizzle-orm');

      const match = await db
        .select({
          id: matches.id,
          redFighterId: matches.redFighterId,
          blueFighterId: matches.blueFighterId,
          winnerId: matches.winnerId,
        })
        .from(matches)
        .where(eq(matches.id, matchId))
        .limit(1);

      if (match.length === 0) {
        throw new Error(`Match ${matchId} not found`);
      }

      if (match[0].winnerId) {
        console.warn(
          `⚠️ Match ${matchId} already finished, skipping auto-bets`,
        );
        return;
      }

      // Wait a bit for gate to open before attempting bets
      await sleep(GATE_RETRY_CONFIG.initialDelay);

      // Place bets on both sides
      await Promise.all([
        this.placeSingleBet(matchId, 'red', match[0].redFighterId),
        this.placeSingleBet(matchId, 'blue', match[0].blueFighterId),
      ]);

      console.log(`✅ Auto-bettor placed bets for match ${matchId}`);
    } catch (error) {
      console.error(`❌ Auto-bettor failed for match ${matchId}:`, error);
      // Don't throw - just log and continue
    }
  }

  private async placeBetViaAPI(
    matchId: string,
    team: 'red' | 'blue',
    volume: number,
  ): Promise<{ betId: string; referrerWallet: string | null }> {
    if (!this.autoBettorUserId || !this.autoBettorWalletAddress) {
      throw new Error('Auto-bettor not initialized');
    }

    const response = await fetch(`${BACKEND_API_URL}/api/bets/place_bet`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-wallet': this.autoBettorWalletAddress,
      },
      body: JSON.stringify({
        userId: this.autoBettorUserId,
        matchId: matchId,
        team: team,
        volume: volume,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Place bet API failed: ${response.status} - ${errorText}`,
      );
    }

    const result = (await response.json()) as PlaceBetAPIResponse;
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to place bet via API');
    }

    return {
      betId: result.data.betId,
      referrerWallet: result.data.referrerWallet,
    };
  }

  private async confirmBetViaAPI(
    betId: string,
    txIn: string,
    volume: number,
  ): Promise<boolean> {
    if (!this.autoBettorWalletAddress) {
      throw new Error('Auto-bettor not initialized');
    }

    const response = await fetch(`${BACKEND_API_URL}/api/bets/confirm_bet`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-wallet': this.autoBettorWalletAddress,
      },
      body: JSON.stringify({
        betId: betId,
        txIn: txIn,
        volume: volume,
      }),
    });

    if (!response.ok) {
      return false;
    }

    const result = (await response.json()) as ConfirmBetAPIResponse;
    return result.success === true;
  }

  private async cancelBetViaAPI(betId: string): Promise<boolean> {
    if (!this.autoBettorWalletAddress) {
      throw new Error('Auto-bettor not initialized');
    }

    const response = await fetch(
      `${BACKEND_API_URL}/api/bets/cancel_bet/${betId}`,
      {
        method: 'DELETE',
        headers: {
          'x-user-wallet': this.autoBettorWalletAddress,
        },
      },
    );

    if (!response.ok) {
      return false;
    }

    const result = (await response.json()) as CancelBetAPIResponse;
    return result.success === true;
  }

  private async placeSingleBet(
    matchId: string,
    team: 'red' | 'blue',
    _fighterId: string,
  ): Promise<void> {
    if (
      !this.keypair ||
      !this.autoBettorUserId ||
      !this.autoBettorWalletAddress
    )
      return;

    let betId: string | null = null;
    let transactionSucceeded = false;
    let txSignature: string | null = null;

    try {
      // 1. Place bet via API (creates bet in DB, updates user stats)
      const betResponse = await this.placeBetViaAPI(
        matchId,
        team,
        AUTO_BET_AMOUNT,
      );
      betId = betResponse.betId;

      // 2. Send Solana transaction with retry logic for GateClosed errors
      txSignature = await this.sendSolanaTransactionWithRetry(
        betId,
        AUTO_BET_AMOUNT,
        team,
      );
      transactionSucceeded = true;

      // 3. Confirm bet via API (with retries like frontend)
      let confirmationSuccess = false;
      let retries = 3;

      while (!confirmationSuccess && retries > 0) {
        confirmationSuccess = await this.confirmBetViaAPI(
          betId,
          txSignature,
          AUTO_BET_AMOUNT,
        );
        if (!confirmationSuccess) {
          retries--;
          if (retries > 0) {
            console.warn(
              `⚠️ Confirm bet failed for ${betId}, retrying... (${retries} attempts left)`,
            );
            await sleep(2000);
          } else {
            console.error(`❌ Failed to confirm bet ${betId} after 3 attempts`);
          }
        }
      }

      if (!confirmationSuccess) {
        console.warn(
          `⚠️ Bet ${betId} transaction succeeded but confirmation failed after retries. Oracle will process it.`,
        );
      }
    } catch (error) {
      console.error(
        `❌ Failed to place auto-bet ${team} for match ${matchId}:`,
        error,
      );

      // Only cleanup if transaction never succeeded
      if (betId && !transactionSucceeded) {
        try {
          await this.cancelBetViaAPI(betId);
          console.log(
            `✅ Cleaned up failed bet ${betId} (transaction never sent)`,
          );
        } catch (cleanupError) {
          console.error('Failed to cleanup failed bet:', cleanupError);
        }
      } else if (betId && transactionSucceeded && txSignature) {
        console.warn(
          `⚠️ Bet ${betId} transaction succeeded (${txSignature}) but process failed. Oracle will process it.`,
        );
      }
    }
  }

  private async sendSolanaTransactionWithRetry(
    betId: string,
    amount: number,
    team: 'red' | 'blue',
  ): Promise<string> {
    let lastError: unknown;

    for (let attempt = 0; attempt < GATE_RETRY_CONFIG.maxRetries; attempt++) {
      try {
        return await this.sendSolanaTransaction(betId, amount, team);
      } catch (error) {
        lastError = error;

        // Only retry on GateClosed errors
        if (isGateClosedError(error)) {
          if (attempt === GATE_RETRY_CONFIG.maxRetries - 1) {
            throw new Error(
              `Gate closed: Transaction failed after ${GATE_RETRY_CONFIG.maxRetries} attempts. Gate may not be open yet.`,
            );
          }

          const delay = Math.min(
            GATE_RETRY_CONFIG.baseDelay *
              Math.pow(GATE_RETRY_CONFIG.backoffMultiplier, attempt),
            GATE_RETRY_CONFIG.maxDelay,
          );

          console.warn(
            `⚠️ Gate closed for bet ${betId} (attempt ${attempt + 1}/${GATE_RETRY_CONFIG.maxRetries}), retrying in ${delay}ms...`,
          );
          await sleep(delay);
        } else {
          // For non-GateClosed errors, throw immediately
          throw error;
        }
      }
    }

    throw lastError;
  }

  private async sendSolanaTransaction(
    betId: string,
    amount: number,
    team: 'red' | 'blue',
  ): Promise<string> {
    if (!this.keypair) throw new Error('Keypair not initialized');

    const connection = new Connection(RPC_URL, {
      commitment: 'confirmed',
      confirmTransactionInitialTimeout: 60000,
    });

    const amountInLamports = Math.floor(amount * 1e9);
    const publicKey = this.keypair.publicKey;

    // 1. Create memo message
    const messageData = {
      color: team,
      referrerWallet: null,
      b_id: betId,
    };
    const message = JSON.stringify(messageData);

    // 2. Create memo instruction
    const memoProgram = new PublicKey(
      'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
    );
    const memoInstruction = new TransactionInstruction({
      keys: [{ pubkey: publicKey, isSigner: true, isWritable: true }],
      programId: memoProgram,
      data: Buffer.from(message, 'utf-8'),
    });

    // 3. Create transfer instruction
    const recipientPublicKey = new PublicKey(RECIPIENT_WALLET);
    const transferInstruction = SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: recipientPublicKey,
      lamports: amountInLamports,
    });

    // 4. Create check_gate instruction
    const programId = new PublicKey(GATE_PROGRAM_ID);
    const [gatePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('deposit_gate')],
      programId,
    );
    const ixDiscriminator = sighash('global', 'check_gate');
    const checkGateIx = new TransactionInstruction({
      programId: programId,
      keys: [{ pubkey: gatePDA, isSigner: false, isWritable: false }],
      data: Buffer.concat([ixDiscriminator, Buffer.alloc(0)]),
    });

    // 5. Get blockhash and priority fee
    const { blockhash } = await connection.getLatestBlockhash();
    const priorityFee = await getOptimalPriorityFee(connection, 'ultra');
    const computeUnits = 120_000;

    // 6. Build transaction
    const allInstructions = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
      ComputeBudgetProgram.setComputeUnitPrice({
        microLamports: priorityFee,
      }),
      checkGateIx,
      memoInstruction,
      transferInstruction,
    ];

    const messageV0 = new TransactionMessage({
      payerKey: publicKey,
      recentBlockhash: blockhash,
      instructions: allInstructions,
    }).compileToV0Message([]);

    // 7. Sign and send transaction
    const transactionV0 = new VersionedTransaction(messageV0);
    transactionV0.sign([this.keypair]);

    const signature = await connection.sendRawTransaction(
      transactionV0.serialize(),
    );

    // 8. Wait for confirmation
    let confirmed = false;
    let attempts = 0;
    const maxAttempts = 30;

    while (!confirmed && attempts < maxAttempts) {
      const status = await connection.getSignatureStatus(signature);
      if (status.value) {
        if (status.value.err) {
          throw new Error(
            `Transaction failed: ${JSON.stringify(status.value.err)}`,
          );
        }
        if (
          status.value.confirmationStatus === 'confirmed' ||
          status.value.confirmationStatus === 'finalized'
        ) {
          confirmed = true;
          break;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
      attempts++;
    }

    if (!confirmed) {
      throw new Error('Transaction confirmation timeout');
    }

    return signature;
  }
}

export const autoBettorService = new AutoBettorService();
