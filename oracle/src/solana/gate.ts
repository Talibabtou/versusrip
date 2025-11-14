import 'dotenv/config';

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

// Enhanced retry configuration with faster timeouts
const GATE_RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 100,
  maxDelay: 1000,
  backoffMultiplier: 2,
  confirmationTimeout: 5_000, // 5 seconds max for confirmation
  sendTimeout: 10_000, // 10 seconds max for send
};

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Confirms transaction with timeout using getSignatureStatus (faster and more reliable)
 */
async function confirmTransactionWithTimeout(
  connection: Connection,
  signature: string,
  blockhash: string,
  lastValidBlockHeight: number,
  timeoutMs: number = GATE_RETRY_CONFIG.confirmationTimeout,
): Promise<void> {
  const maxAttempts = Math.floor(timeoutMs / 500); // Check every half second
  let attempts = 0;
  let confirmed = false;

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

    await sleep(1000); // Wait 1 second between checks
    attempts++;
  }

  if (!confirmed) {
    throw new Error('Transaction confirmation timeout');
  }
}

/**
 * Sends transaction with timeout
 */
async function sendTransactionWithTimeout(
  connection: Connection,
  transaction: VersionedTransaction,
  timeoutMs: number = GATE_RETRY_CONFIG.sendTimeout,
): Promise<string> {
  const sendPromise = connection.sendTransaction(transaction, {
    maxRetries: 3,
    preflightCommitment: 'processed',
    skipPreflight: false,
  });

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Transaction send timeout')), timeoutMs),
  );

  return Promise.race([sendPromise, timeoutPromise]);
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
    const [gatePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('deposit_gate')],
      programId,
    );

    // Validate gate account with timeout
    const gateAccountPromise = connection.getAccountInfo(gatePDA);
    const gateAccountTimeout = new Promise<null>((_, reject) =>
      setTimeout(() => reject(new Error('Gate account fetch timeout')), 5_000),
    );
    const gateAccount = await Promise.race([
      gateAccountPromise,
      gateAccountTimeout,
    ]);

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

    // Get priority fee (uses recommended from cache, no urgency levels)
    const priorityFee =
      priorityOverride || (await getInstantPriorityFee(connection, 'gate'));

    const computeUnits = await estimateComputeUnits(
      connection,
      [gateIx],
      20_000,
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

    // Send with timeout
    const signature = await sendTransactionWithTimeout(
      connection,
      transaction,
      GATE_RETRY_CONFIG.sendTimeout,
    );

    // Confirm with timeout
    await confirmTransactionWithTimeout(
      connection,
      signature,
      blockhash,
      lastValidBlockHeight,
      GATE_RETRY_CONFIG.confirmationTimeout,
    );

    return signature;
  }, operationName);
}
