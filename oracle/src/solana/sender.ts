import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

import {
  estimateComputeUnits,
  getOptimalPriorityFee,
} from '@/solana/priorityFee';
import { ComputedBet, PayoutInstruction } from '@/types';

// Batch retry configuration
const BATCH_RETRY_CONFIG = {
  maxRetries: 3,
  baseDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  urgencyLevels: ['medium', 'high', 'ultra'] as const,
};

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withBatchRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxRetries = BATCH_RETRY_CONFIG.maxRetries,
): Promise<T> {
  let lastError: any;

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

      console.log(
        `⚠️ [BATCH] ${operationName} attempt ${
          attempt + 1
        } failed, retrying in ${delay}ms: ${error}`,
      );
      await sleep(delay);
    }
  }

  throw lastError;
}

// Add transaction verification function (like frontend)
async function verifyTransaction(
  connection: Connection,
  signature: string,
  maxAttempts = 30,
): Promise<boolean> {
  let attempts = 0;

  while (attempts < maxAttempts) {
    try {
      const status = await connection.getSignatureStatus(signature, {
        searchTransactionHistory: true,
      });

      if (status.value?.confirmationStatus === 'finalized') {
        return true;
      }

      if (status.value?.err) {
        console.error(
          `❌ Transaction ${signature} failed: ${status.value.err}`,
        );
        return false;
      }

      await sleep(200);
      attempts++;
    } catch (error) {
      console.error(`❌ Error verifying transaction ${signature}: ${error}`);
      attempts++;
      await sleep(200);
    }
  }

  console.error(
    `❌ Transaction ${signature} verification timeout after ${maxAttempts} attempts`,
  );
  return false;
}

export async function processTransfers(
  connection: Connection,
  keypair: Keypair,
  instructions: PayoutInstruction[],
  type: 'refund' | 'payout',
): Promise<Record<string, string>> {
  if (instructions.length === 0) {
    return {};
  }

  console.log(`🔧 Processing ${instructions.length} ${type} transfers`);

  // Group transfers by recipient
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

  console.log(`📊 Grouped into ${optimizedTransfers.length} unique recipients`);

  // Optimal batch size for cost efficiency
  const BATCH_SIZE = 10;
  const results: Record<string, string> = {};
  const totalBatches = Math.ceil(optimizedTransfers.length / BATCH_SIZE);

  for (let i = 0; i < optimizedTransfers.length; i += BATCH_SIZE) {
    const batch = optimizedTransfers.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

    console.log(
      `📦 Processing batch ${batchNumber}/${totalBatches} (${batch.length} transfers)`,
    );

    try {
      const batchResults = await withBatchRetry(
        () =>
          processTransferBatch(
            connection,
            keypair,
            batch,
            type === 'payout' ? 'high' : 'medium',
            batchNumber,
            totalBatches,
          ),
        `Batch ${batchNumber}`,
      );
      Object.assign(results, batchResults);
    } catch (error) {
      console.log(`❌ Batch ${batchNumber} failed after retries: ${error}`);
      for (const transfer of batch) {
        results[transfer.to] = 'FAILED';
      }
    }

    // Optimal delay between batches
    if (i + BATCH_SIZE < optimizedTransfers.length) {
      await sleep(150);
    }
  }

  const successCount = Object.values(results).filter(
    (sig) => sig !== 'FAILED',
  ).length;
  const failCount = Object.values(results).filter(
    (sig) => sig === 'FAILED',
  ).length;

  console.log(
    `✅ Transfer processing complete: ${successCount} successful, ${failCount} failed`,
  );

  return results;
}

async function processTransferBatch(
  connection: Connection,
  keypair: Keypair,
  transfers: { to: string; amount: number }[],
  urgency: 'low' | 'medium' | 'high' | 'ultra',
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

  // Get optimal settings with simulation
  const priorityFee = await getOptimalPriorityFee(
    connection,
    'payout',
    urgency,
  );
  const computeUnits = await estimateComputeUnits(
    connection,
    transferInstructions,
    transfers.length * 2_000 + 15_000,
  );

  console.log(
    `🔧 [BATCH ${batchNumber}] ${transfers.length} transfers, ${computeUnits} units, ${priorityFee} microLamports`,
  );

  // Build transaction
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

  // Send and confirm
  const signature = await connection.sendTransaction(transaction, {
    maxRetries: 3,
    preflightCommitment: 'processed',
    skipPreflight: false,
  });

  console.log(`📤 [BATCH ${batchNumber}] Transaction sent: ${signature}`);

  // ✅ Just confirm, like frontend does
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

  // ✅ Start verification in background (non-blocking)
  verifyTransaction(connection, signature)
    .then((isVerified) => {
      if (isVerified) {
        console.log(
          `✅ [BATCH ${batchNumber}] Transaction verified in background: ${signature}`,
        );
      } else {
        console.error(
          `❌ [BATCH ${batchNumber}] Transaction verification failed in background: ${signature}`,
        );
      }
    })
    .catch((error) => {
      console.error(
        `❌ [BATCH ${batchNumber}] Background verification error: ${error}`,
      );
    });

  console.log(`✅ [BATCH ${batchNumber}] Transfer confirmed: ${signature}`);

  const results: Record<string, string> = {};
  for (const transfer of transfers) {
    results[transfer.to] = signature;
  }

  return results;
}

export function parsePayouts(
  bets: ComputedBet[],
  houseWallet: string,
  priorityFeeLamports = 0,
): PayoutInstruction[] {
  const instructions: PayoutInstruction[] = [];

  const totalHouseFees = bets.reduce(
    (sum, bet) => sum + (bet.house_fee || 0),
    0,
  );

  if (totalHouseFees > 0) {
    instructions.push({
      walletAddress: houseWallet,
      numSOL: totalHouseFees,
    });
  }

  for (const bet of bets) {
    if (bet.payout && bet.payout > 0) {
      instructions.push({
        walletAddress: bet.user_address,
        numSOL: bet.payout,
      });
    }

    if (bet.referrer_royalty && bet.referrer_royalty > 0) {
      instructions.push({
        walletAddress: bet.referrer_address!,
        numSOL: bet.referrer_royalty,
      });
    }
  }

  return instructions;
}

export function parseRefunds(bets: ComputedBet[]): PayoutInstruction[] {
  return bets.map((bet) => ({
    walletAddress: bet.user_address,
    numSOL: bet.initial_amount_bet,
  }));
}
