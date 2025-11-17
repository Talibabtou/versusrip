import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

/**
 * Send SOL to multiple recipients in a single bulk transaction
 * @param connection - Solana connection
 * @param fromKeypair - Sender keypair
 * @param distributions - Array of {wallet, amount} to send
 * @returns Single transaction signature
 */
export async function sendSolToMultiple(
  connection: Connection,
  fromKeypair: Keypair,
  distributions: Array<{ wallet: string; amount: number }>,
): Promise<string> {
  if (distributions.length === 0) {
    throw new Error('No distributions to send');
  }

  // Get recent blockhash (like Oracle)
  const { blockhash } = await connection.getLatestBlockhash('finalized');

  // Create transfer instructions
  const transferInstructions = distributions.map((dist) => {
    const toPubkey = new PublicKey(dist.wallet);
    const lamports = Math.floor(dist.amount * 1e9); // Convert SOL to lamports

    console.log(`📤 Adding transfer: ${dist.amount} SOL to ${dist.wallet}`);

    return SystemProgram.transfer({
      fromPubkey: fromKeypair.publicKey,
      toPubkey,
      lamports,
    });
  });

  // Add compute budget instructions (conservative values)
  const computeUnits = 400_000 + distributions.length * 15_000; // More conservative
  const priorityFee = 10_000; // Higher priority fee (0.00001 SOL per unit)

  console.log(
    `⚙️ [TX] Compute units: ${computeUnits}, Priority fee: ${priorityFee} microLamports`,
  );

  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFee }),
    ...transferInstructions,
  ];

  // Create versioned transaction (like Oracle)
  const message = new TransactionMessage({
    payerKey: fromKeypair.publicKey,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(message);
  transaction.sign([fromKeypair]);

  try {
    // Send transaction (try with preflight first, fallback to no preflight)
    let signature;
    try {
      console.log(`🚀 [TX] Attempting with preflight enabled...`);
      signature = await connection.sendTransaction(transaction, {
        maxRetries: 3,
        preflightCommitment: 'processed',
        skipPreflight: false,
      });
    } catch (preflightError) {
      console.log(`⚠️ [TX] Preflight failed, trying without preflight...`);
      signature = await connection.sendTransaction(transaction, {
        maxRetries: 3,
        skipPreflight: true, // Skip preflight as fallback
      });
    }

    console.log(
      `✅ Bulk transaction sent: ${signature} (${distributions.length} transfers)`,
    );

    // Log individual transfers for clarity
    distributions.forEach((dist) => {
      console.log(`  └─ ${dist.amount} SOL → ${dist.wallet.slice(0, 8)}...`);
    });

    return signature;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    console.error(`❌ Transaction failed with error: ${errorMessage}`);

    // Check for specific Solana errors
    if (errorMessage.includes('insufficient funds for rent')) {
      console.error(
        `💰 CAUSE: One or more recipient accounts would have insufficient SOL for rent after transfer`,
      );
      console.error(
        `📊 Recipients need at least ~0.00203928 SOL minimum balance`,
      );
      console.error(
        `🔍 Check these addresses:`,
        distributions.map((d) => `${d.wallet} (receiving ${d.amount} SOL)`),
      );
    } else if (errorMessage.includes('Simulation failed')) {
      console.error(
        `💰 CAUSE: Transaction simulation failed on Solana network`,
      );
      console.error(
        `🔍 This could be due to insufficient funds, invalid accounts, or network issues`,
      );
    } else {
      console.error(`❌ Unknown transaction error:`, error);
    }

    throw error;
  }
}
