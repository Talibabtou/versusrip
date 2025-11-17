import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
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

  // Create a single transaction with all transfer instructions
  const transaction = new Transaction();

  for (const dist of distributions) {
    const toPubkey = new PublicKey(dist.wallet);
    const lamports = Math.floor(dist.amount * 1e9); // Convert SOL to lamports

    transaction.add(
      SystemProgram.transfer({
        fromPubkey: fromKeypair.publicKey,
        toPubkey,
        lamports,
      }),
    );

    console.log(`📤 Adding transfer: ${dist.amount} SOL to ${dist.wallet}`);
  }

  try {
    const signature = await sendAndConfirmTransaction(
      connection,
      transaction,
      [fromKeypair],
      {
        commitment: 'confirmed',
      },
    );

    console.log(
      `✅ Bulk transaction successful: ${signature} (${distributions.length} transfers)`,
    );

    // Log individual transfers for clarity
    distributions.forEach((dist, index) => {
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
