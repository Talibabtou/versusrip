'use client';

import { sha256 } from '@noble/hashes/sha2';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import { memo, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

// 🔒 IMPORTS DE SÉCURITÉ
import { useBettingRateLimit } from '@/hooks/useRateLimit';
import { useUserBets } from '@/hooks/useUserBets';
import { logger } from '@/lib/logger';
import { sanitizers, validators } from '@/lib/validators';
import { useGameState } from '@/redux/hooks';
import {
  addBet,
  removeBet,
  setError,
  setUserBetsLoading,
  updateBetStatus,
} from '@/redux/slices/userBetsSlice';
import { RootState } from '@/redux/types';

// Constantes Solana
const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com';
const RECIPIENT_WALLET =
  process.env.NEXT_RECIPIENT_WALLET ||
  'CUGCP8gmfmY9wk99JHVyY8HBusub5EhDFxib8G6qxku';
const GATE_PROGRAM_ID =
  process.env.NEXT_GATE_PROGRAM_ID ||
  '5awMTFDmJv3EXEPstpJKD6fJ6FrLfcBw5Ek5CeutvKcM';

// Fonction utilitaire pour snake_case
const toSnakeCase = (str: string): string => {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
};

// Fonction pour générer le sighash
function sighash(nameSpace: string, ixName: string): Buffer {
  const name = toSnakeCase(ixName);
  const preimage = `${nameSpace}:${name}`;
  return Buffer.from(sha256(preimage)).slice(0, 8);
}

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

// Get QuickNode priority fees
async function getQuickNodePriorityFees(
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
  } catch {
    return null;
  }
}

// Get optimal priority fee
async function getOptimalPriorityFee(
  connection: Connection,
  urgency: 'low' | 'medium' | 'high' | 'ultra' = 'medium',
): Promise<number> {
  try {
    const fees = await getQuickNodePriorityFees(connection, GATE_PROGRAM_ID);

    if (!fees) {
      // Fallback fees if QuickNode fails
      const fallbacks = {
        low: 5_000,
        medium: 10_000,
        high: 20_000,
        ultra: 50_000,
      };
      const fallbackFee = fallbacks[urgency];

      return fallbackFee;
    }

    const selectedFee = fees.per_compute_unit[PRIORITY_LEVELS[urgency]];

    return selectedFee;
  } catch {
    return 50_000;
  }
}

// 🔍 Détection Phantom Mobile pour optimisation
const isPhantomMobile = () => {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isPhantom =
    typeof window !== 'undefined' && (window as any).phantom?.solana?.isPhantom;
  return isMobile && isPhantom;
};

export const BettingInterface = memo(function BettingInterface() {
  const { connected, publicKey, signTransaction } = useWallet();
  const { currentPhase, currentMatch } = useGameState();
  const dispatch = useDispatch();
  // Les erreurs sont affichées directement dans le composant

  // ✅ SÉLECTEURS UTILISÉS : Seulement ceux qui sont vraiment utilisés dans le code
  const isLoading = useSelector((state: RootState) => state.userBets.isLoading);
  const error = useSelector((state: RootState) => state.userBets.error);

  // ✅ UTILISER REDUX DIRECT : Plus de fetchs multiples !
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );
  const { currentMatchBets } = useUserBets(); // 🔄 NOUVEAU : Utiliser les bets filtrés
  const [isMounted, setIsMounted] = useState(false);
  const [betAmount, setBetAmount] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<'red' | 'blue' | null>(null);
  const [selectedQuickAmount, setSelectedQuickAmount] = useState<string | null>(
    null,
  );

  // Fonctions pour gérer les bets via l'API
  const placeBetOnBackend = async (betData: {
    userId: string;
    matchId: string;
    team: 'red' | 'blue';
    volume: number;
  }) => {
    try {
      const response = await fetch('/api/bets/place_bet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-wallet': publicKey?.toString() || '', // 🔐 Sécurité : Envoyer le wallet connecté
        },
        body: JSON.stringify(betData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      if (!result.success) {
        throw new Error(result.error || 'Failed to place bet');
      }

      return result.data;
    } catch (error) {
      logger.error('Error placing bet on backend', error, {
        component: 'BettingInterface',
        action: 'placeBetOnBackend',
        wallet: publicKey?.toString(),
        matchId: betData.matchId,
      });
      throw error;
    }
  };

  const confirmBetOnBackend = async (
    betId: string,
    txIn: string,
    volume: number,
  ) => {
    try {
      const response = await fetch('/api/bets/confirm_bet', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-wallet': publicKey?.toString() || '', // 🔐 Sécurité : Envoyer le wallet connecté
        },
        body: JSON.stringify({ betId, txIn, volume }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      return result.success;
    } catch (error) {
      logger.error('Error confirming bet on backend', error, {
        component: 'BettingInterface',
        action: 'confirmBetOnBackend',
        betId,
        wallet: publicKey?.toString(),
      });
      return false;
    }
  };

  const cancelBetOnBackend = async (betId: string) => {
    try {
      const response = await fetch(`/api/bets/cancel_bet/${betId}`, {
        method: 'DELETE',
        headers: {
          'x-user-wallet': publicKey?.toString() || '', // 🔐 Sécurité : Envoyer le wallet connecté
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      return result.success;
    } catch (error) {
      logger.error('Error cancelling bet on backend', error, {
        component: 'BettingInterface',
        action: 'cancelBetOnBackend',
        betId,
        wallet: publicKey?.toString(),
      });
      return false;
    }
  };

  // Enhanced Solana transaction function with optimal priority fees (no simulation)
  const launchSolanaTransaction = async (
    betId: string,
    amount: number,
    team: 'red' | 'blue',
    referrerWallet: string | null,
  ) => {
    if (!publicKey || !signTransaction) {
      throw new Error('Wallet not connected or cannot sign');
    }

    try {
      const connection = new Connection(RPC_URL, {
        commitment: isPhantomMobile() ? 'processed' : 'confirmed', // 🚀 Plus rapide sur mobile
        confirmTransactionInitialTimeout: 60000,
      });

      const amountInLamports = Math.floor(amount * 1e9);

      // 1. Create memo message
      const messageData = {
        color: team,
        referrerWallet: referrerWallet,
        b_id: betId,
      };
      const message = JSON.stringify(messageData);

      // 2. Create memo instruction
      const memoProgram = new PublicKey(
        'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
      );
      const memoInstruction = new TransactionInstruction({
        keys: [{ pubkey: publicKey, isSigner: true, isWritable: true }],
        programId: memoProgram,
        data: Buffer.from(message, 'utf-8'),
      });

      // 3. Create transfer instruction
      const recipientPublicKey = new PublicKey(RECIPIENT_WALLET);
      const transferInstruction = SystemProgram.transfer({
        fromPubkey: publicKey,
        toPubkey: recipientPublicKey,
        lamports: amountInLamports,
      });

      // 4. Create check_gate instruction
      const programId = new PublicKey(GATE_PROGRAM_ID);
      const [gatePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('deposit_gate')],
        programId,
      );
      const ixDiscriminator = sighash('global', 'check_gate');
      const checkGateIx = new TransactionInstruction({
        programId: programId,
        keys: [{ pubkey: gatePDA, isSigner: false, isWritable: false }],
        data: Buffer.concat([ixDiscriminator, Buffer.alloc(0)]),
      });

      // 5. Get optimal settings (no simulation for betting transactions)
      const { blockhash } = await connection.getLatestBlockhash();

      // Get optimal priority fee
      const priorityFee = await getOptimalPriorityFee(connection, 'ultra');

      // Use higher compute units for betting transactions to handle Memo program
      const computeUnits = 120_000; // Increased to handle Memo program consumption

      // 6. Build transaction with optimal settings
      const allInstructions = [
        ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
        ComputeBudgetProgram.setComputeUnitPrice({
          microLamports: priorityFee,
        }),
        checkGateIx,
        memoInstruction,
        transferInstruction,
      ];

      const messageV0 = new TransactionMessage({
        payerKey: publicKey,
        recentBlockhash: blockhash,
        instructions: allInstructions,
      }).compileToV0Message([]);

      // 7. Create and sign transaction
      const transactionV0 = new VersionedTransaction(messageV0);
      const signedTransaction = await signTransaction(transactionV0);

      // 8. Send and confirm transaction
      const signature = await connection.sendRawTransaction(
        signedTransaction.serialize(),
      );

      // 🔧 Use getSignatureStatus for ALL platforms (more reliable)
      let confirmed = false;
      let attempts = 0;
      const maxAttempts = 30; // 30 seconds max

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

        await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
        attempts++;
      }

      if (!confirmed) {
        throw new Error(
          'Transaction confirmation timeout - please check Solscan',
        );
      }

      // 9. Confirm bet on backend
      let confirmationSuccess = false;
      let retries = 3;

      while (!confirmationSuccess && retries > 0) {
        confirmationSuccess = await confirmBetOnBackend(
          betId,
          signature,
          amount,
        );
        if (!confirmationSuccess) {
          retries--;
          if (retries > 0) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        }
      }

      if (confirmationSuccess) {
        dispatch(
          updateBetStatus({
            betId: betId,
            status: 'confirmed',
            txIn: signature,
          }),
        );
      } else {
        // Mark as failed first
        dispatch(
          updateBetStatus({
            betId: betId,
            status: 'failed',
          }),
        );

        // Cleanup after delay
        setTimeout(async () => {
          try {
            await cancelBetOnBackend(betId);
            dispatch(removeBet(betId));
          } catch (cancelError) {
            console.error(
              'Failed to cancel bet after confirmation failure:',
              cancelError,
            );
            dispatch(removeBet(betId)); // Cleanup anyway
          }
        }, 3000);

        throw new Error(
          'Failed to confirm bet on backend after multiple attempts',
        );
      }
    } catch (error) {
      logger.error('Solana transaction failed', error, {
        component: 'BettingInterface',
        action: 'launchSolanaTransaction',
        betId,
        amount,
        team,
        wallet: publicKey?.toString(),
      });

      // Mark as failed first
      dispatch(
        updateBetStatus({
          betId: betId,
          status: 'failed',
        }),
      );

      // Cleanup after delay
      setTimeout(async () => {
        try {
          await cancelBetOnBackend(betId);
          dispatch(removeBet(betId));
        } catch (cancelError) {
          logger.error('Failed to cancel bet on backend', cancelError, {
            component: 'BettingInterface',
            action: 'launchSolanaTransaction',
            betId,
            wallet: publicKey?.toString(),
          });
          dispatch(removeBet(betId)); // Cleanup anyway
        }
      }, 3000);

      throw error;
    }
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // 🔒 SANITISATION DES MONTANTS
  const handleBetAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;

    // Sanitiser l'entrée (garder seulement chiffres et point)
    const sanitizedValue = sanitizers.sanitizeAmount(value);

    // Vérifier le format (max 2 décimales pour les SOL)
    if (sanitizedValue === '' || /^\d*\.?\d{0,2}$/.test(sanitizedValue)) {
      setBetAmount(sanitizedValue);
      // Reset quick amount selection when typing manually
      setSelectedQuickAmount(null);
    }
  };

  const handleQuickAmountSelect = (amount: string) => {
    setBetAmount(amount);
    setSelectedQuickAmount(amount);
  };

  // 🔒 RATE LIMITING POUR LES PARIS
  const { isAllowed: isRateLimitAllowed, getErrorMessage: getRateLimitError } =
    useBettingRateLimit();

  // 🔒 VALIDATION RENFORCÉE DES MONTANTS
  const isValidBetAmount = () => {
    const result = validators.betAmount(betAmount);
    return result.isValid;
  };

  // 🔒 VALIDATION DU WALLET
  const isValidWallet = () => {
    if (!publicKey) return false;
    const result = validators.wallet(publicKey.toString());
    return result.isValid;
  };

  const handleTeamSelect = (team: 'red' | 'blue') => {
    setSelectedTeam(team);
  };

  const handlePlaceBet = async () => {
    // 🔒 VÉRIFICATION DU RATE LIMITING
    if (!isRateLimitAllowed()) {
      const errorMsg = getRateLimitError();
      dispatch(setError(errorMsg || 'Trop de paris, veuillez patienter'));
      return;
    }

    // 🔒 VALIDATION RENFORCÉE
    if (
      !isValidBetAmount() ||
      !isValidWallet() ||
      !selectedTeam ||
      !connected ||
      !publicKey ||
      !currentMatch?.id
    ) {
      return;
    }

    // Vérifier qu'on a les infos utilisateur
    if (!userStats) {
      return;
    }

    const userId = userStats.id;
    const betAmountNum = parseFloat(betAmount);

    // 1. Placer le bet sur le backend
    let betResponse: any;
    try {
      dispatch(setUserBetsLoading(true));

      betResponse = await placeBetOnBackend({
        userId: userId,
        matchId: currentMatch.id,
        team: selectedTeam,
        volume: betAmountNum,
      });

      // 2. Ajouter le bet au Redux avec status 'pending'
      const newBet = {
        betId: betResponse.betId,
        matchId: betResponse.matchId,
        amount: betResponse.volume,
        team: betResponse.team,
        status: 'pending' as const,
        createdAt: betResponse.createdAt,
      };

      dispatch(addBet(newBet));

      // 3. Lancer la transaction Solana
      await launchSolanaTransaction(
        betResponse.betId,
        betAmountNum,
        selectedTeam,
        betResponse.referrerWallet,
      );

      // 4. Notifier le succès
      // notifyBetConfirmed(betAmountNum, selectedTeam); // ❌ SUPPRIMÉ

      // 5. Réinitialiser le formulaire (garder le montant pour re-parier facilement)
      // setBetAmount(""); // 🎯 GARDÉ : L'utilisateur peut re-parier le même montant
      setSelectedTeam(null);
      setSelectedQuickAmount(null);
    } catch (error) {
      logger.error('Error in bet placement', error, {
        component: 'BettingInterface',
        action: 'handlePlaceBet',
        wallet: publicKey?.toString(),
        matchId: currentMatch?.id,
        betAmount: betAmountNum,
        team: selectedTeam,
      });

      // ✅ IMPROVEMENT: Determine error type for better UX
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      let userFriendlyMessage = 'Error placing bet';

      if (errorMessage.includes('User rejected')) {
        userFriendlyMessage = 'Transaction cancelled by user';
      } else if (errorMessage.includes('Insufficient funds')) {
        userFriendlyMessage = 'Insufficient funds';
      } else if (errorMessage.includes('Network')) {
        userFriendlyMessage = 'Connection error, please try again';
      }

      dispatch(setError(userFriendlyMessage));

      // ✅ IMPROVEMENT: Complete state cleanup on error with delay
      if (betResponse?.betId) {
        // First mark as failed
        dispatch(
          updateBetStatus({
            betId: betResponse.betId,
            status: 'failed',
          }),
        );

        // Wait 3 seconds to let user see the error, then cleanup
        setTimeout(async () => {
          try {
            await cancelBetOnBackend(betResponse.betId);
            // Remove bet from Redux after cancellation
            dispatch(removeBet(betResponse.betId));
          } catch (cancelError) {
            logger.error('Failed to cancel bet after error', cancelError, {
              component: 'BettingInterface',
              action: 'handlePlaceBet',
              betId: betResponse.betId,
              wallet: publicKey?.toString(),
            });
            // ✅ Even if cancellation fails, clean local state
            dispatch(removeBet(betResponse.betId));
          }
        }, 3000); // 3 seconds delay
      }

      // ✅ IMPROVEMENT: Complete user interface reset
      setSelectedTeam(null);
      setBetAmount('');
      setSelectedQuickAmount(null);
    } finally {
      // ✅ IMPORTANT: Always unblock loading state
      dispatch(setUserBetsLoading(false));
    }
  };

  // Don't render until mounted to prevent hydration mismatch
  if (!isMounted) {
    return (
      <div className="bg-gray-900/50 rounded-lg p-4">
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {!connected ? (
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">Connect your wallet to bet</p>
        </div>
      ) : currentPhase !== 'bet' ? (
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">
            {currentPhase === null
              ? 'Loading...'
              : 'Betting is currently closed'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Main Betting Area - Horizontal Layout */}
          <div className="grid grid-cols-3 gap-4 items-center">
            {/* Red Team Button */}
            <div className="flex flex-col items-center">
              <button
                onClick={() => handleTeamSelect('red')}
                disabled={!isValidBetAmount()}
                className={`
                  relative overflow-hidden group
                  flex flex-col items-center justify-center
                  w-full h-20 rounded-lg font-semibold text-sm
                  transition-all duration-300 transform
                  ${
                    selectedTeam === 'red'
                      ? 'bg-red-600/80 border-2 border-red-400 scale-105 shadow-lg shadow-red-500/30'
                      : 'bg-red-800/40 border border-red-600/50 hover:bg-red-700/60 hover:scale-105'
                  }
                  ${
                    !isValidBetAmount()
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer'
                  }
                  disabled:hover:scale-100 disabled:hover:bg-red-800/40
                `}
              >
                {/* Futuristic glow effect */}
                <div className="absolute inset-0 bg-gradient-to-t from-red-600/20 to-transparent rounded-lg"></div>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-red-400/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>

                {/* Button content */}
                <div className="relative z-10 text-center">
                  <div className="text-red-300 text-base mb-1">RED</div>
                </div>

                {/* Selection indicator */}
                {selectedTeam === 'red' && (
                  <div className="absolute top-2 right-2">
                    <div className="w-3 h-3 bg-red-300 rounded-full animate-pulse"></div>
                  </div>
                )}
              </button>
            </div>

            {/* Bet Amount Input - Center */}
            <div className="flex flex-col items-center pt-1">
              <label className="text-sm font-bold text-white uppercase tracking-wider drop-shadow-lg whitespace-nowrap flex items-center gap-2 mb-4">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-white"
                >
                  <rect width="12" height="12" x="2" y="10" rx="2" ry="2" />
                  <path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6" />
                  <path d="M6 18h.01" />
                  <path d="M10 14h.01" />
                  <path d="M15 6h.01" />
                  <path d="M18 9h.01" />
                </svg>
                <span>Bet Amount</span>
              </label>
              <div className="relative mt-3">
                <input
                  type="text"
                  value={betAmount}
                  onChange={handleBetAmountChange}
                  placeholder="0.01"
                  min="0.01"
                  className={`w-24 h-14 bg-gray-800/70 border-2 rounded-lg text-center text-white text-lg font-mono focus:outline-none transition-all duration-200 ${
                    betAmount && !isValidBetAmount()
                      ? 'border-red-500 focus:border-red-400 focus:ring-2 focus:ring-red-400/50'
                      : betAmount || selectedQuickAmount
                        ? 'border-purple-400 ring-2 ring-purple-400/50'
                        : 'border-purple-500/50 focus:border-purple-400 focus:ring-2 focus:ring-purple-400/50'
                  }`}
                />
                <div className="absolute inset-0 rounded-lg bg-gradient-to-r from-purple-500/10 to-blue-500/10 pointer-events-none opacity-50"></div>
              </div>
              <span className="text-xs text-gray-400 font-mono mt-2">SOL</span>
              {betAmount && !isValidBetAmount() && (
                <p className="text-red-400 text-xs mt-1">Min: 0.01 SOL</p>
              )}

              {/* Random Team Button */}
              <button
                onClick={() => {
                  const randomTeam = Math.random() < 0.5 ? 'red' : 'blue';
                  setSelectedTeam(randomTeam);
                }}
                disabled={!isValidBetAmount()}
                className={`
                  px-3 py-1.5 text-xs border rounded-lg font-mono transition-all duration-150 cursor-pointer mt-2
                  transform active:scale-95 hover:scale-105 hover:shadow-lg hover:shadow-purple-500/30
                  ${
                    !isValidBetAmount()
                      ? 'opacity-50 cursor-not-allowed bg-gray-700/30 border-gray-600/30 text-gray-500'
                      : 'bg-gradient-to-r from-purple-600/60 to-pink-600/60 border-purple-400/70 text-purple-100 hover:bg-gradient-to-r hover:from-purple-500/80 hover:to-pink-500/80 hover:border-purple-300 hover:text-white active:bg-gradient-to-r active:from-purple-700/90 active:to-pink-700/90'
                  }
                `}
              >
                🎲 Random
              </button>
            </div>

            {/* Blue Team Button */}
            <div className="flex flex-col items-center">
              <button
                onClick={() => handleTeamSelect('blue')}
                disabled={!isValidBetAmount()}
                className={`
                  relative overflow-hidden group
                  flex flex-col items-center justify-center
                  w-full h-20 rounded-lg font-semibold text-sm
                  transition-all duration-300 transform
                  ${
                    selectedTeam === 'blue'
                      ? 'bg-blue-600/80 border-2 border-blue-400 scale-105 shadow-lg shadow-blue-500/30'
                      : 'bg-blue-800/40 border border-blue-600/50 hover:bg-blue-700/60 hover:scale-105'
                  }
                  ${
                    !isValidBetAmount()
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer'
                  }
                  disabled:hover:scale-100 disabled:hover:bg-blue-800/40
                `}
              >
                {/* Futuristic glow effect */}
                <div className="absolute inset-0 bg-gradient-to-t from-blue-600/20 to-transparent rounded-lg"></div>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-400/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>

                {/* Button content */}
                <div className="relative z-10 text-center">
                  <div className="text-blue-300 text-base mb-1">BLUE</div>
                </div>

                {/* Selection indicator */}
                {selectedTeam === 'blue' && (
                  <div className="absolute top-2 right-2">
                    <div className="w-3 h-3 bg-blue-300 rounded-full animate-pulse"></div>
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* Quick Amount Buttons */}
          <div className="border-t border-gray-700/50 pt-4">
            <div className="text-center mb-3">
              <span className="text-sm font-bold text-white uppercase tracking-wider inline-flex items-center gap-2">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-white"
                >
                  <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
                </svg>
                <span>Quick Amounts</span>
              </span>
            </div>
            <div className="quick-amount-container flex justify-center gap-3">
              {['0.01', '0.05', '0.1', '0.25', '0.5', '1'].map((amount) => (
                <button
                  key={amount}
                  onClick={() => handleQuickAmountSelect(amount)}
                  className={`quick-amount-button
                    px-4 py-2 text-sm border rounded-lg font-mono transition-all duration-200 hover:scale-105 cursor-pointer
                    ${
                      selectedQuickAmount === amount
                        ? 'bg-purple-600/50 border-purple-400 ring-2 ring-purple-400/50 text-purple-200'
                        : 'bg-gray-700/50 border-gray-600/50 text-gray-300 hover:bg-gray-600/50 hover:border-gray-500/70'
                    }
                  `}
                >
                  {amount}
                </button>
              ))}
            </div>
          </div>

          {/* Place Bet Button */}
          {isValidBetAmount() && selectedTeam && (
            <div className="border-t border-gray-700/50 pt-4">
              <button
                onClick={handlePlaceBet}
                disabled={isLoading}
                className={`
                  w-full relative overflow-hidden group
                  bg-gradient-to-r from-purple-600 to-indigo-600
                  hover:from-purple-700 hover:to-indigo-700
                  border border-purple-400/50
                  px-6 py-4 rounded-lg font-semibold text-white text-lg
                  transition-all duration-300 transform hover:scale-105
                  shadow-lg hover:shadow-purple-500/30
                  cursor-pointer
                  ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}
                `}
              >
                {/* Futuristic animation */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>

                <div className="relative z-10 flex items-center justify-center gap-2">
                  {isLoading ? (
                    <>
                      <span className="animate-spin">⏳</span>
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <span>🎯</span>
                      <span>
                        Bet {betAmount} SOL on {selectedTeam.toUpperCase()}
                      </span>
                    </>
                  )}
                </div>
              </button>

              {/* Error display */}
              {error && (
                <div className="mt-3 p-3 bg-red-900/30 border border-red-500/50 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-red-400">❌</span>
                    <span className="text-red-300 font-semibold text-sm">
                      Transaction Failed
                    </span>
                  </div>
                  <p className="text-red-400 text-sm text-center">
                    {error.includes('insufficient')
                      ? 'Insufficient SOL balance. Please add more SOL to your wallet.'
                      : error.includes('User rejected')
                        ? 'Transaction cancelled by user.'
                        : error.includes('0x1770') &&
                            error.includes('GateClosed')
                          ? 'Betting is currently closed. Please try again later.'
                          : error}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Current Bets Display - Optimisé pour moins de hauteur */}
          {currentMatchBets.length > 0 && (
            <div className="border-t border-gray-700/50 pt-3">
              <div className="text-center mb-2">
                <span className="text-sm font-bold text-white uppercase tracking-wider">
                  Current Bets ({currentMatchBets.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {currentMatchBets.map((bet) => (
                  <div
                    key={bet.betId}
                    className={`
                      p-2 rounded-lg border text-sm
                      ${
                        bet.status === 'pending'
                          ? 'bg-yellow-900/30 border-yellow-500/50 text-yellow-200'
                          : bet.status === 'confirmed'
                            ? 'bg-green-900/30 border-green-500/50 text-green-200'
                            : 'bg-red-900/30 border-red-500/50 text-red-200'
                      }
                    `}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="font-medium text-sm">
                          {bet.amount} SOL on {bet.team.toUpperCase()}
                        </span>
                        {bet.txIn && (
                          <span className="text-xs opacity-75">
                            - TX:
                            <a
                              href={`https://solscan.io/tx/${bet.txIn}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-300 hover:text-blue-200 underline hover:no-underline transition-colors ml-1"
                            >
                              {bet.txIn.slice(0, 6)}...{bet.txIn.slice(-6)}
                            </a>
                          </span>
                        )}
                      </div>
                      <span
                        className={`
                        px-1.5 py-0.5 rounded text-xs font-medium flex-shrink-0 ml-2
                        ${
                          bet.status === 'pending'
                            ? 'bg-yellow-600/50 text-yellow-100'
                            : bet.status === 'confirmed'
                              ? 'bg-green-600/50 text-green-100'
                              : 'bg-red-600/50 text-red-100'
                        }
                      `}
                      >
                        {bet.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
