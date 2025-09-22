'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';

import { useReferral } from '@/hooks/useReferral';
import { useUserData } from '@/hooks/useUserData';
import { AppDispatch } from '@/redux';
import { forceRefetch } from '@/redux/slices/userStatsSlice';

const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com';
const REFERRAL_FEE_ADDRESS = 'BNqToVas8sJDyHXY7ehyMQNK9pPpdbFq7yrzAj58BEPc';
const REFERRAL_FEE_AMOUNT = 0.1 * LAMPORTS_PER_SOL; // 0.1 SOL en lamports

export function ReferralSection() {
  const { connected, publicKey, signTransaction } = useWallet();
  const dispatch = useDispatch<AppDispatch>();

  // 🔗 NOUVEAU : Utiliser useUserData qui gère déjà tout !
  const { userStats, isLoading } = useUserData();

  // 🔗 NOUVEAU : Hook referral pour les vraies routes !
  const {
    setReferrer,
    isSettingReferrer,
    setReferrerError,
    setReferrerSuccess,
    clearErrors,
    isValidReferralCode, // 🔗 HARMONISÉ : Validation du hook
    checkReferralCode, // 🔗 NOUVEAU : Nouvelle fonction pour vérifier le code
    createReferralCode: createReferralCodeHook, // 🔗 NOUVEAU : Renommé pour éviter le conflit
  } = useReferral();

  const [enteredReferrerCode, setEnteredReferrerCode] = useState('');
  const [customReferralCode, setCustomReferralCode] = useState('');
  const [isCreatingCode, setIsCreatingCode] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [localReferrerSuccess, setLocalReferrerSuccess] = useState(false);
  const [lastSuccessfulReferrerCode, setLastSuccessfulReferrerCode] = useState<
    string | null
  >(null);
  const [localRefCodeSuccess, setLocalRefCodeSuccess] = useState(false);
  const [lastSuccessfulRefCode, setLastSuccessfulRefCode] = useState<
    string | null
  >(null);

  // 🔗 NOUVEAU : Fonction pour détecter le code référent depuis l'URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const refCode = searchParams.get('ref');
      if (refCode && refCode.trim()) {
        setEnteredReferrerCode(refCode.trim());
      }
    }
  }, []);

  // 🔗 Reset des erreurs lors des changements de champs
  useEffect(() => {
    clearErrors();
    setCreateError(null);
    setLocalReferrerSuccess(false);
    setLocalRefCodeSuccess(false);
  }, [enteredReferrerCode, customReferralCode, clearErrors]);

  // 🔗 HARMONISÉ : Utiliser la validation du hook (COPIÉ EXACTEMENT de ReferralDropdown)
  const isValidCustomCode = () => {
    return isValidReferralCode(customReferralCode);
  };

  // 🔗 Fonction pour créer un code référent (COPIÉ EXACTEMENT de ReferralDropdown)
  const handleCreateReferralCode = async () => {
    if (!customReferralCode.trim() || customReferralCode.length < 3) return;

    try {
      setIsCreatingCode(true);
      clearErrors();
      setCreateError(null);

      // 🔍 ÉTAPE 1 : Vérifier si le code existe déjà
      const checkResult = await checkReferralCode(customReferralCode);

      // 🔗 CORRECTION : Si checkResult existe, le code est DÉJÀ pris !
      if (checkResult) {
        // Le code existe déjà !
        setCreateError(
          'This referral code is already taken. Please choose another one.',
        );
        return;
      }

      // 🔗 ÉTAPE 2 : Transaction Solana OBLIGATOIRE (0.1 SOL pour créer un code)
      let transactionSignature: string;
      try {
        transactionSignature = await launchSolanaTransaction();
        console.log('✅ Solana transaction confirmed:', transactionSignature);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        console.error('❌ Solana transaction failed:', errorMessage);
        setCreateError(`Solana transaction failed: ${errorMessage}`);
        return;
      }

      // 🔗 NOUVEAU : Transaction Solana validée, maintenant on appelle la route backend !
      console.log('✅ Solana transaction confirmed, calling backend...');

      // Sauvegarder le code avant de l'envoyer au backend
      const codeToCreate = customReferralCode;

      // Appeler la route backend pour créer le code
      const createResult = await createReferralCodeHook(codeToCreate);

      if (createResult) {
        // Marquer le succès local pour l'UI immédiate (APRÈS le backend)
        setLocalRefCodeSuccess(true);
        setLastSuccessfulRefCode(codeToCreate);

        // Reset le form immédiatement
        setCustomReferralCode('');

        // 1. Premier refetch immédiat (FORCÉ pour bypass le cache !)
        dispatch(forceRefetch());
      } else {
        console.log('❌ Backend referral code creation failed');
        setCreateError(
          'Failed to create referral code on backend. Please try again.',
        );
      }
    } catch (error) {
      console.error('❌ Error in referral code creation:', error);
      setCreateError(
        'An error occurred while creating the referral code. Please try again.',
      );
    } finally {
      setIsCreatingCode(false);
    }
  };

  // 🔗 NOUVEAU : Submit referrer code avec le vrai hook ! (COPIÉ EXACTEMENT de ReferralDropdown)
  const submitReferrerCode = async () => {
    if (!enteredReferrerCode.trim()) return;

    //console.log("🔗 Submitting referrer code:", enteredReferrerCode);

    // Appeler la vraie route backend !
    const result = await setReferrer(enteredReferrerCode);

    if (result) {
      //console.log("✅ Referrer set successfully, updating UI...");

      // Reset le form immédiatement
      setEnteredReferrerCode('');

      // Marquer le succès local pour l'UI immédiate
      setLocalReferrerSuccess(true);
      setLastSuccessfulReferrerCode(enteredReferrerCode);

      // Forcer le refetch des stats utilisateur (FORCÉ pour bypass le cache !)
      dispatch(forceRefetch());

      // Clear les erreurs après succès
      clearErrors();
    } else {
      console.log('❌ Failed to set referrer');
    }
  };

  // Copy referral link to clipboard
  const copyReferralLink = async () => {
    const refCode = userStats?.refCode || lastSuccessfulRefCode;
    if (!refCode) return;

    const referralLink = `https://solty.bet/${refCode}`;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  // 🔗 NOUVEAU : Fonction pour lancer la vraie transaction Solana (COPIÉ EXACTEMENT)
  const launchSolanaTransaction = async (): Promise<string> => {
    if (!publicKey || !signTransaction) {
      throw new Error('Wallet not connected or cannot sign transactions');
    }

    try {
      // 1. Créer la connexion Solana
      const connection = new Connection(RPC_URL, 'confirmed');

      // 2. Vérifier le solde de l'utilisateur
      const balance = await connection.getBalance(publicKey);

      if (balance < REFERRAL_FEE_AMOUNT) {
        throw new Error(
          `Insufficient balance. You need at least 0.1 SOL, but you have ${(
            balance / LAMPORTS_PER_SOL
          ).toFixed(4)} SOL`,
        );
      }

      // 3. Créer la transaction
      const transaction = new Transaction();

      // Ajouter l'instruction de transfert
      transaction.add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new PublicKey(REFERRAL_FEE_ADDRESS),
          lamports: REFERRAL_FEE_AMOUNT,
        }),
      );

      // 4. Obtenir le dernier blockhash
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      // 5. Signer la transaction
      const signedTransaction = await signTransaction(transaction);

      // 6. Envoyer la transaction
      const signature = await connection.sendRawTransaction(
        signedTransaction.serialize(),
      );

      // 7. Attendre la confirmation
      const confirmation = await connection.confirmTransaction(
        signature,
        'confirmed',
      );

      if (confirmation.value.err) {
        throw new Error('Transaction failed to confirm');
      }

      return signature;
    } catch (error) {
      console.error('❌ Solana transaction failed:', error);
      throw error;
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="bg-gray-900/50 rounded-lg p-4">
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">Loading referral data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {/* Section Title */}
      <div className="text-center mb-4">
        <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
          <span>🤝</span>
          <span>Referral System</span>
        </h2>
        <p className="text-gray-400 text-xs mt-1">
          Share: Earn 1% • Join: Save 1% fees!
        </p>
      </div>

      {!connected ? (
        <div className="text-center py-4">
          <p className="text-gray-400 text-sm mb-2">
            Connect your wallet to use referrals
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Create/Show Referral Code Section */}
          <div className="border-b border-gray-700 pb-4">
            <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
              <span>📢</span>
              <span>Share & Earn</span>
            </h3>

            {!(userStats?.refCode || localRefCodeSuccess) ? (
              <div className="space-y-3">
                <p className="text-gray-400 text-xs">
                  Create your custom code and earn 1% of every SOL your friends
                  bet
                </p>
                <p className="text-yellow-400 text-xs font-medium">
                  💰 Creation fee: 0.1 SOL (one-time payment)
                </p>

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customReferralCode}
                      onChange={(e) => {
                        const value = e.target.value;
                        // 🔗 HARMONISÉ : Permettre lettres + chiffres uniquement
                        const alphanumericOnly = value.replace(
                          /[^A-Za-z0-9]/g,
                          '',
                        );
                        setCustomReferralCode(alphanumericOnly);
                      }}
                      placeholder="YOUR-CODE"
                      className={`flex-1 bg-gray-700/50 border rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 focus:outline-none font-mono transition-all duration-200 ${
                        customReferralCode && !isValidCustomCode()
                          ? 'border-red-500 focus:border-red-400 focus:ring-1 focus:ring-red-400'
                          : 'border-gray-600 focus:border-purple-400 focus:ring-1 focus:ring-purple-400'
                      }`}
                      maxLength={20} // 🔗 HARMONISÉ : 20 caractères max
                    />
                    <button
                      onClick={handleCreateReferralCode}
                      disabled={!isValidCustomCode() || isCreatingCode}
                      className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 whitespace-nowrap"
                    >
                      {isCreatingCode ? 'Creating...' : 'Create'}
                    </button>
                  </div>

                  {customReferralCode && !isValidCustomCode() && (
                    <p className="text-red-400 text-xs">
                      Code must be 3-20 characters (letters and numbers only)
                    </p>
                  )}

                  {createError && (
                    <p className="text-red-400 text-xs">{createError}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-green-900/30 border border-green-500/50 rounded-lg p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1">
                      <p className="text-green-300 text-sm font-medium">
                        Your Code:{' '}
                        <span className="font-mono">
                          {userStats?.refCode || lastSuccessfulRefCode}
                        </span>
                      </p>
                      <p className="text-green-400 text-xs mt-1">
                        Earnings:{' '}
                        {userStats?.referralGain?.toFixed(4) || '0.0000'} SOL
                      </p>
                    </div>
                    <button
                      onClick={copyReferralLink}
                      className={`px-3 py-1 rounded text-xs font-medium transition-all duration-200 ${
                        copySuccess
                          ? 'bg-green-600 text-white'
                          : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                      }`}
                    >
                      {copySuccess ? 'Copied!' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                {localRefCodeSuccess && (
                  <div className="text-center">
                    <p className="text-green-400 text-xs">
                      ✅ Referral code created successfully!
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Set Referrer Section */}
          {!userStats?.referrerId && !localReferrerSuccess && (
            <div className="space-y-3">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                <span>🎟️</span>
                <span>Join with Code</span>
              </h3>

              <p className="text-gray-400 text-xs">
                Enter someone's referral code to save 1% on betting fees
              </p>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={enteredReferrerCode}
                    onChange={(e) => {
                      const value = e.target.value;
                      // 🔗 HARMONISÉ : Permettre lettres + chiffres uniquement
                      const alphanumericOnly = value.replace(
                        /[^A-Za-z0-9]/g,
                        '',
                      );
                      setEnteredReferrerCode(alphanumericOnly);
                    }}
                    placeholder="FRIEND-CODE"
                    className={`flex-1 bg-gray-700/50 border rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 focus:outline-none font-mono transition-all duration-200 ${
                      enteredReferrerCode &&
                      !isValidReferralCode(enteredReferrerCode)
                        ? 'border-red-500 focus:border-red-400 focus:ring-1 focus:ring-red-400'
                        : 'border-gray-600 focus:border-blue-400 focus:ring-1 focus:ring-blue-400'
                    }`}
                    maxLength={20} // 🔗 HARMONISÉ : 20 caractères max
                  />
                  <button
                    onClick={submitReferrerCode}
                    disabled={
                      !enteredReferrerCode ||
                      !isValidReferralCode(enteredReferrerCode) ||
                      isSettingReferrer
                    }
                    className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 whitespace-nowrap"
                  >
                    {isSettingReferrer ? 'Joining...' : 'Join'}
                  </button>
                </div>

                {enteredReferrerCode &&
                  !isValidReferralCode(enteredReferrerCode) && (
                    <p className="text-red-400 text-xs">
                      Invalid referral code format
                    </p>
                  )}

                {setReferrerError && (
                  <p className="text-red-400 text-xs">{setReferrerError}</p>
                )}
              </div>
            </div>
          )}

          {/* Success Messages */}
          {(userStats?.referrerId || localReferrerSuccess) && (
            <div className="bg-blue-900/30 border border-blue-500/50 rounded-lg p-3">
              <p className="text-blue-300 text-sm">
                ✅ You're earning 1% fee discount on all bets!
              </p>
              {localReferrerSuccess && lastSuccessfulReferrerCode && (
                <p className="text-blue-400 text-xs mt-1">
                  Joined with code: {lastSuccessfulReferrerCode}
                </p>
              )}
            </div>
          )}

          {setReferrerSuccess && (
            <div className="text-center">
              <p className="text-green-400 text-xs">
                ✅ Referrer set successfully!
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
