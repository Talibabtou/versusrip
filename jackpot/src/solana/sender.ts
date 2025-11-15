import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';

/**
 * Send SOL to multiple recipients
 * @param connection - Solana connection
 * @param fromKeypair - Sender keypair
 * @param distributions - Array of {wallet, amount} to send
 * @returns Array of transaction signatures
 */
export async function sendSolToMultiple(
  connection: Connection,
  fromKeypair: Keypair,
  distributions: Array<{ wallet: string; amount: number }>,
): Promise<string[]> {
  const txSignatures: string[] = [];

  // Send transactions sequentially to avoid nonce issues
  for (const dist of distributions) {
    try {
      const toPubkey = new PublicKey(dist.wallet);
      const lamports = Math.floor(dist.amount * 1e9); // Convert SOL to lamports

      const transaction = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: fromKeypair.publicKey,
          toPubkey,
          lamports,
        }),
      );

      const signature = await sendAndConfirmTransaction(
        connection,
        transaction,
        [fromKeypair],
        {
          commitment: 'confirmed',
        },
      );

      txSignatures.push(signature);
      console.log(
        `✅ Sent ${dist.amount} SOL to ${dist.wallet} (tx: ${signature})`,
      );
    } catch (error) {
      console.error(
        `❌ Failed to send ${dist.amount} SOL to ${dist.wallet}:`,
        error,
      );
      throw error;
    }
  }

  return txSignatures;
}

