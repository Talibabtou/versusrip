import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';

import { createConsoleLogger } from '@/utils/logger';

const logger = createConsoleLogger();

// QuickNode Priority Fee API interface
interface QuickNodePriorityFees {
  context: {
    slot: number;
  };
  recommended: number;
  per_compute_unit: {
    extreme: number;
    high: number;
    medium: number;
    low: number;
    percentiles: Record<string, number>;
  };
}

// Priority levels mapping
const PRIORITY_LEVELS = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  ultra: 'extreme',
} as const;

export async function getQuickNodePriorityFees(
  connection: Connection,
  programId?: string,
): Promise<QuickNodePriorityFees | null> {
  try {
    const rpcUrl = (connection as any)._rpcEndpoint;

    if (!rpcUrl || !rpcUrl.includes('quiknode')) {
      return null;
    }

    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'qn_estimatePriorityFees',
        params: {
          last_n_blocks: 100,
          account: programId,
          api_version: 2,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(`QuickNode API error: ${data.error.message}`);
    }

    return data.result;
  } catch (error) {
    return null;
  }
}

export async function getOptimalPriorityFee(
  connection: Connection,
  type: 'gate' | 'payout',
  urgency: 'low' | 'medium' | 'high' | 'ultra' = 'medium',
): Promise<number> {
  try {
    const fees = await getQuickNodePriorityFees(connection);

    if (!fees) {
      // Fallback fees if QuickNode fails
      const fallbacks = {
        gate: { low: 5_000, medium: 10_000, high: 20_000, ultra: 50_000 },
        payout: { low: 10_000, medium: 50_000, high: 100_000, ultra: 150_000 },
      };
      const fallbackFee = fallbacks[type][urgency];
      await logger.warn(
        `⚠️ [PRIORITY] Using fallback fee: ${fallbackFee} microLamports`,
      );
      return fallbackFee;
    }

    const selectedFee = fees.per_compute_unit[PRIORITY_LEVELS[urgency]];

    await logger.info(
      `🔧 [PRIORITY] ${type} ${urgency}: ${selectedFee} microLamports (slot: ${fees.context.slot})`,
    );

    return selectedFee;
  } catch (error) {
    await logger.error(`❌ [PRIORITY] Failed to get priority fee: ${error}`);
    // Emergency fallback
    return type === 'gate' ? 50_000 : 100_000;
  }
}

// SIMULATION-BASED COMPUTE UNIT ESTIMATION
export async function estimateComputeUnits(
  connection: Connection,
  instructions: TransactionInstruction[],
  fallbackUnits: number = 200_000,
): Promise<number> {
  try {
    const { blockhash } = await connection.getLatestBlockhash('confirmed');

    // Create a test transaction for simulation
    const testInstructions = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: fallbackUnits }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 }),
      ...instructions,
    ];

    const message = new TransactionMessage({
      payerKey: new PublicKey('CUGCP8gmfmY9wk99JHVyY8HBusub5EhDFxib8G6qxku'),
      recentBlockhash: blockhash,
      instructions: testInstructions,
    }).compileToV0Message();

    const transaction = new VersionedTransaction(message);

    // Simulate the transaction
    const simulation = await connection.simulateTransaction(transaction, {
      replaceRecentBlockhash: true,
      sigVerify: false,
    });

    if (simulation.value.err) {
      await logger.warn(
        `⚠️ [COMPUTE] Simulation failed: ${JSON.stringify(
          simulation.value.err,
        )}`,
      );
      return fallbackUnits;
    }

    const estimatedUnits = simulation.value.unitsConsumed || fallbackUnits;
    const optimalUnits = Math.ceil(estimatedUnits * 1.1); // Add 10% buffer

    await logger.info(
      `🔧 [COMPUTE] Simulated transaction: ${optimalUnits} compute units`,
    );

    return Math.min(optimalUnits, 1_400_000); // Cap at Solana limit
  } catch (error) {
    await logger.warn(`⚠️ [COMPUTE] Simulation failed: ${error}`);
    return fallbackUnits;
  }
}
