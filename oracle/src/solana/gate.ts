import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

import { estimateComputeUnits, getInstantPriorityFee } from './priorityFee';

const INSTRUCTION_DISCRIMINATORS = {
  set_gate: [160, 18, 221, 241, 119, 196, 121, 6],
  check_gate: [135, 192, 95, 70, 166, 45, 207, 41],
} as const;

// Smart retry configuration
const GATE_RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 100,
  maxDelay: 1000,
  backoffMultiplier: 2,
  urgencyLevels: ['medium', 'high', 'ultra'] as const,
};

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries gate operations with exponential backoff
 * @param operation - Operation to retry (receives attempt number)
 * @param operationName - Name for logging
 * @param maxRetries - Maximum retry attempts
 * @returns Result of successful operation
 */
async function withGateRetry<T>(
  operation: (attempt: number) => Promise<T>,
  operationName: string,
  maxRetries = GATE_RETRY_CONFIG.maxRetries,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation(attempt); // Pass attempt to operation
    } catch (error) {
      lastError = error;

      if (attempt === maxRetries - 1) {
        throw new Error(
          `${operationName} failed after ${maxRetries} attempts: ${error}`,
        );
      }

      const delay = Math.min(
        GATE_RETRY_CONFIG.baseDelay *
          Math.pow(GATE_RETRY_CONFIG.backoffMultiplier, attempt),
        GATE_RETRY_CONFIG.maxDelay,
      );

      console.log(
        `⚠️ [GATE] ${operationName} attempt ${
          attempt + 1
        } failed, retrying in ${delay}ms: ${error}`,
      );
      await sleep(delay);
    }
  }

  throw lastError;
}

/**
 * Sets the gate state (open/closed) on Solana
 * @param connection - Solana connection
 * @param programId - Deposit gate program ID
 * @param oraclePubkey - Oracle public key
 * @param signers - Array of keypairs to sign transaction
 * @param open - true to open gate, false to close
 * @param priorityOverride - Optional priority fee override
 * @returns Transaction signature
 */
export async function setGateState(
  connection: Connection,
  programId: PublicKey,
  oraclePubkey: PublicKey,
  signers: Keypair[],
  open: boolean,
  priorityOverride?: number,
): Promise<string> {
  const operationName = open ? 'open gate' : 'close gate';

  return withGateRetry(async (attempt) => {
    // Receive attempt parameter
    const [gatePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('deposit_gate')],
      programId,
    );

    // Validate gate account
    const gateAccount = await connection.getAccountInfo(gatePDA);
    if (!gateAccount) {
      throw new Error('Gate account not found');
    }

    // Validate oracle authorization
    const oracleOffset = 9;
    const authorizedOracle = new PublicKey(
      gateAccount.data.subarray(oracleOffset, oracleOffset + 32),
    );

    if (!authorizedOracle.equals(oraclePubkey)) {
      throw new Error(
        `Oracle not authorized. Expected: ${authorizedOracle.toBase58()}, Got: ${oraclePubkey.toBase58()}`,
      );
    }

    // Build gate instruction
    const data = Buffer.concat([
      Buffer.from(INSTRUCTION_DISCRIMINATORS.set_gate),
      Buffer.from([open ? 1 : 0]),
    ]);

    const gateIx = new TransactionInstruction({
      keys: [
        { pubkey: gatePDA, isSigner: false, isWritable: true },
        { pubkey: oraclePubkey, isSigner: true, isWritable: false },
      ],
      programId,
      data,
    });

    // Get optimal settings with simulation
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash('confirmed');

    // Use escalating urgency for retries
    const urgency =
      GATE_RETRY_CONFIG.urgencyLevels[
        Math.min(attempt, GATE_RETRY_CONFIG.urgencyLevels.length - 1)
      ];
    const priorityFee =
      priorityOverride || getInstantPriorityFee(connection, 'gate', urgency); // Fast instant call!

    const computeUnits = await estimateComputeUnits(
      connection,
      [gateIx],
      20_000, // Fallback for gate operations
    );

    // Build transaction
    const instructions = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFee }),
      gateIx,
    ];

    const message = new TransactionMessage({
      payerKey: oraclePubkey,
      recentBlockhash: blockhash,
      instructions,
    }).compileToV0Message();

    const transaction = new VersionedTransaction(message);
    transaction.sign(signers);

    // Send and confirm
    const signature = await connection.sendTransaction(transaction, {
      maxRetries: 3,
      preflightCommitment: 'processed',
      skipPreflight: false,
    });

    const confirmation = await connection.confirmTransaction({
      blockhash,
      lastValidBlockHeight,
      signature,
    });

    if (confirmation.value.err) {
      throw new Error(
        `Transaction failed: ${JSON.stringify(confirmation.value.err)}`,
      );
    }

    return signature;
  }, operationName);
}
