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

  // Add compute budget instructions (like Oracle)
  const computeUnits = 200_000 + distributions.length * 10_000; // Base + per transfer
  const priorityFee = 1_000; // 0.000001 SOL per compute unit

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
    // Send transaction (like Oracle - without confirmation)
    const signature = await connection.sendTransaction(transaction, {
      maxRetries: 3,
      preflightCommitment: 'processed',
      skipPreflight: false, // Enable preflight to catch errors early
    });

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

    // Check for specific Solana errors
    if (errorMessage.includes('insufficient funds for rent')) {
      console.error(
        `❌ Transaction failed: One or more recipient accounts don't have enough SOL for rent`,
      );
      console.error(
        `💡 Recipients need at least ~0.002 SOL to receive transfers`,
      );
      console.error(
        `📊 Attempted distributions:`,
        distributions.map(
          (d) => `${d.amount} SOL → ${d.wallet.slice(0, 8)}...`,
        ),
      );
    } else {
      console.error(`❌ Bulk transaction failed:`, error);
    }

    throw error;
  }
}
