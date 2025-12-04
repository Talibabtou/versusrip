import 'dotenv/config';

import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

import { ComputedBet, PayoutInstruction } from '@/types';

import { estimateComputeUnits, getOptimalPriorityFee } from './priorityFee';

// Batch retry configuration
const BATCH_RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
};

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries batch operations with exponential backoff
 * @param operation - Operation to retry
 * @param operationName - Name for error messages
 * @param maxRetries - Maximum retry attempts
 * @returns Result of successful operation
 */
async function withBatchRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxRetries = BATCH_RETRY_CONFIG.maxRetries,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (attempt === maxRetries - 1) {
        throw new Error(
          `${operationName} failed after ${maxRetries} attempts: ${error}`,
        );
      }

      const delay = Math.min(
        BATCH_RETRY_CONFIG.baseDelay *
          Math.pow(BATCH_RETRY_CONFIG.backoffMultiplier, attempt),
        BATCH_RETRY_CONFIG.maxDelay,
      );

      await sleep(delay);
    }
  }

  throw lastError;
}

/**
 * Processes multiple transfers in batches with retry logic
 * @param connection - Solana connection
 * @param keypair - Keypair to sign transactions
 * @param instructions - Array of transfer instructions
 * @param type - Type of transfer: 'refund' or 'payout'
 * @returns Map of recipient address to transaction signature
 */
export async function processTransfers(
  connection: Connection,
  keypair: Keypair,
  instructions: PayoutInstruction[],
  type: 'refund' | 'payout',
): Promise<Record<string, string>> {
  if (instructions.length === 0) {
    return {};
  }

  // Group transfers by recipient to combine multiple transfers to same address
  const groupedTransfers = new Map<string, number>();
  for (const instruction of instructions) {
    const current = groupedTransfers.get(instruction.walletAddress) || 0;
    groupedTransfers.set(
      instruction.walletAddress,
      current + instruction.numSOL,
    );
  }

  const optimizedTransfers: { to: string; amount: number }[] = [];
  for (const [recipient, totalAmount] of groupedTransfers) {
    optimizedTransfers.push({ to: recipient, amount: totalAmount });
  }

  const BATCH_SIZE = 10;
  const results: Record<string, string> = {};

  for (let i = 0; i < optimizedTransfers.length; i += BATCH_SIZE) {
    const batch = optimizedTransfers.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

    try {
      const batchResults = await withBatchRetry(
        () =>
          processTransferBatch(
            connection,
            keypair,
            batch,
            batchNumber,
            Math.ceil(optimizedTransfers.length / BATCH_SIZE),
          ),
        `Batch ${batchNumber}`,
      );
      Object.assign(results, batchResults);
    } catch (error) {
      for (const transfer of batch) {
        results[transfer.to] = 'FAILED';
      }
    }

    if (i + BATCH_SIZE < optimizedTransfers.length) {
      await sleep(150);
    }
  }

  return results;
}

/**
 * Processes a single batch of transfers
 * @param connection - Solana connection
 * @param keypair - Keypair to sign transaction
 * @param transfers - Array of transfers in this batch
 * @param batchNumber - Current batch number (for logging)
 * @param totalBatches - Total number of batches
 * @returns Map of recipient address to transaction signature
 */
async function processTransferBatch(
  connection: Connection,
  keypair: Keypair,
  transfers: { to: string; amount: number }[],
  batchNumber: number,
  totalBatches: number,
): Promise<Record<string, string>> {
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash('confirmed');

  // Build transfer instructions
  const transferInstructions = transfers.map((transfer) =>
    SystemProgram.transfer({
      fromPubkey: keypair.publicKey,
      toPubkey: new PublicKey(transfer.to),
      lamports: Math.floor(transfer.amount * 1e9),
    }),
  );

  // Get priority fee (uses recommended from cache, no urgency levels)
  const priorityFee = await getOptimalPriorityFee(connection, 'payout');
  const computeUnits = await estimateComputeUnits(
    connection,
    transferInstructions,
    transfers.length * 2_000 + 15_000,
  );

  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFee }),
    ...transferInstructions,
  ];

  const message = new TransactionMessage({
    payerKey: keypair.publicKey,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(message);
  transaction.sign([keypair]);

  const signature = await connection.sendTransaction(transaction, {
    maxRetries: 3,
    preflightCommitment: 'processed',
    skipPreflight: false,
  });

  const results: Record<string, string> = {};
  for (const transfer of transfers) {
    results[transfer.to] = signature;
  }

  return results;
}

/**
 * Parses bets into payout instructions including house fees, jackpot funding, and referrer royalties
 * @param bets - Array of computed bets with payout amounts
 * @param houseWallet - House wallet address for fee collection
 * @param jackpotWallet - Jackpot wallet address for 1% funding
 * @param priorityFeeLamports - Optional priority fee override
 * @returns Array of payout instructions
 */
export function parsePayouts(
  bets: ComputedBet[],
  houseWallet: string,
  jackpotWallet: string,
  priorityFeeLamports = 0,
): PayoutInstruction[] {
  const instructions: PayoutInstruction[] = [];

  // Calculate total gross amount (before house fees)
  const totalPayoutsNet = bets.reduce((sum, bet) => sum + (bet.payout || 0), 0);
  const totalHouseFees = bets.reduce(
    (sum, bet) => sum + (bet.house_fee || 0),
    0,
  );
  const totalGross = totalPayoutsNet + totalHouseFees;

  // Check if this is an invalid match (all bets have house_fee = 0)
  // Invalid matches should not have jackpot or house fees
  const isInvalidMatch =
    bets.length > 0 &&
    totalHouseFees === 0 &&
    bets.every((bet) => (bet.house_fee || 0) === 0);

  // Only calculate and add fees for valid matches
  if (!isInvalidMatch) {
    // Calculate jackpot amount (1% of total gross, like house fees)
    const jackpotAmount = Number((totalGross * 0.01).toFixed(6));

    // Add jackpot transfer if amount > 0
    if (jackpotAmount > 0) {
      instructions.push({
        walletAddress: jackpotWallet,
        numSOL: jackpotAmount,
      });
    }

    if (totalHouseFees > 0) {
      instructions.push({
        walletAddress: houseWallet,
        numSOL: totalHouseFees,
      });
    }

    // Calculate jackpot deduction per bet proportionally
    const jackpotDeductionTotal = jackpotAmount;
    const totalPayoutsBeforeJackpot = totalGross - totalHouseFees; // This is totalPayoutsNet

    for (const bet of bets) {
      if (bet.payout && bet.payout > 0) {
        // Deduct jackpot proportionally from each payout
        const jackpotDeduction = Number(
          (
            (bet.payout / totalPayoutsBeforeJackpot) *
            jackpotDeductionTotal
          ).toFixed(6),
        );
        const finalPayout = Number((bet.payout - jackpotDeduction).toFixed(6));

        // 🔧 FIX : Update bet.payout to reflect jackpot deduction for backend consistency
        bet.payout = finalPayout;

        if (finalPayout > 0) {
          instructions.push({
            walletAddress: bet.user_address,
            numSOL: finalPayout,
          });
        }
      }

      if (bet.referrer_royalty && bet.referrer_royalty > 0) {
        instructions.push({
          walletAddress: bet.referrer_address!,
          numSOL: bet.referrer_royalty,
        });
      }
    }
  } else {
    // Invalid match: just refund bets without any fees or jackpot deductions
    for (const bet of bets) {
      if (bet.payout && bet.payout > 0) {
        instructions.push({
          walletAddress: bet.user_address,
          numSOL: bet.payout,
        });
      }
    }
  }

  return instructions;
}

/**
 * Parses bets into refund instructions (returns initial bet amounts)
 * @param bets - Array of bets to refund
 * @returns Array of refund instructions
 */
export function parseRefunds(bets: ComputedBet[]): PayoutInstruction[] {
  return bets.map((bet) => ({
    walletAddress: bet.user_address,
    numSOL: bet.initial_amount_bet,
  }));
}
