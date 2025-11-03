import { Connection } from '@solana/web3.js';

/**
 * Gets current Solana slot with retry logic
 * @param connection - Solana connection
 * @returns Current slot number or null if failed
 */
export async function getCurrentSlot(
  connection: Connection,
): Promise<number | null> {
  const maxRetries = 5;
  const baseDelay = 100;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const slot = await connection.getSlot();
      if (slot) return slot;
    } catch (e) {
      const delay = baseDelay * Math.pow(2, attempt);
      if (attempt < maxRetries - 1)
        await new Promise((r) => setTimeout(r, delay));
    }
  }
  return null;
}
