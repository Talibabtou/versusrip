'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';

import { useReferral } from '@/hooks/useReferral';
import { useUserData } from '@/hooks/useUserData';
import { AppDispatch } from '@/redux';
import { forceRefetch } from '@/redux/slices/userStatsSlice';

export function ReferralDropdown() {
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

  const [isOpen, setIsOpen] = useState(false);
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
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 🔗 NOUVEAU : Configuration Solana
  const SOLANA_RPC_URL =
    process.env.NEXT_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com'; // Utiliser la variable d'environnement
  const REFERRAL_FEE_ADDRESS = 'BNqToVas8sJDyHXY7ehyMQNK9pPpdbFq7yrzAj58BEPc';
  const REFERRAL_FEE_AMOUNT = 0.1 * LAMPORTS_PER_SOL; // 0.1 SOL en lamports

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // 🔗 NOUVEAU : Reset le form après succès
  useEffect(() => {
    if (setReferrerSuccess) {
      //console.log("🎉 Referrer success detected, updating UI...");

      // Reset le form
      setEnteredReferrerCode('');
      clearErrors();

      // Forcer le refetch des stats utilisateur de manière asynchrone
      setTimeout(() => {
        dispatch(forceRefetch());
      }, 0);
    }
  }, [setReferrerSuccess, clearErrors, dispatch]);

  // 🔗 NOUVEAU : Reset l'état local quand les vraies données arrivent
  useEffect(() => {
    if (userStats?.referrerId && localReferrerSuccess) {
      //console.log("🎉 Real data arrived, clearing local success state");
      setLocalReferrerSuccess(false);
      setLastSuccessfulReferrerCode(null);
    }
  }, [userStats?.referrerId, localReferrerSuccess]);

  // 🔗 NOUVEAU : Reset l'état local pour le code de referral quand les vraies données arrivent
  useEffect(() => {
    if (userStats?.refCode && localRefCodeSuccess) {
      setLocalRefCodeSuccess(false);
      setLastSuccessfulRefCode(null);
    }
  }, [userStats?.refCode, localRefCodeSuccess]);

  // 🔗 NOUVEAU : Fonction pour lancer la vraie transaction Solana
  const launchSolanaTransaction = async (): Promise<string> => {
    if (!publicKey || !signTransaction) {
      throw new Error('Wallet not connected or cannot sign transactions');
    }

    try {
      // 1. Créer la connexion Solana
      const connection = new Connection(SOLANA_RPC_URL, 'confirmed');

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

  // 🔗 NOUVEAU : Fonction locale pour créer le code de referral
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
      //console.log("✅ Solana transaction confirmed, calling backend...");

      // Sauvegarder le code avant de l'envoyer au backend
      const codeToCreate = customReferralCode;

      // Appeler la route backend pour créer le code
      const createResult = await createReferralCodeHook(codeToCreate);

      if (createResult) {
        // Marquer le succès local pour l'UI immédiate (APRÈS la tx Solana + backend)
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
        // Note: On ne met pas à jour l'UI car le backend a échoué
        // Même si la transaction Solana a réussi, on ne peut pas créer le code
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

  // 🔗 HARMONISÉ : Utiliser la validation du hook
  const isValidCustomCode = () => {
    return isValidReferralCode(customReferralCode);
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

  // 🔗 NOUVEAU : Submit referrer code avec le vrai hook !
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

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-white"
        >
          <path d="m11 17 2 2a1 1 0 1 0 3-3" />
          <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
          <path d="m21 3 1 11h-2" />
          <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
          <path d="M3 4h8" />
        </svg>
        <span>Referral</span>
        <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Referral Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-300 hover:text-purple-400 transition-colors duration-200 cursor-pointer"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-white"
        >
          <path d="m11 17 2 2a1 1 0 1 0 3-3" />
          <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
          <path d="m21 3 1 11h-2" />
          <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
          <path d="M3 4h8" />
        </svg>
        <span>Referral</span>
        <svg
          className={`w-4 h-4 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Dropdown Content */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 w-96 bg-gray-800 border border-gray-600 rounded-lg shadow-lg z-50 p-4 ${
            !connected ? 'left-[-100%]' : 'left-0'
          }`}
        >
          {!connected ? (
            <div className="text-center py-4">
              <p className="text-gray-400 text-sm mb-2">
                Connect your wallet to use referrals
              </p>
              <div className="text-purple-400 text-xs">
                🤝 Share: Earn 1% • Join: Save 1% fees!
              </div>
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
                      Create your custom code and earn 1% of every SOL your
                      friends bet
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
                          className="
                            relative overflow-hidden group
                            bg-gradient-to-r from-purple-600 to-indigo-600
                            hover:from-purple-700 hover:to-indigo-700
                            disabled:from-purple-600/50 disabled:to-indigo-600/50
                            border border-purple-400/50
                            px-4 py-2 rounded-lg font-semibold text-white text-sm
                            transition-all duration-300 transform hover:scale-105
                            shadow-lg hover:shadow-purple-500/30
                            cursor-pointer disabled:cursor-not-allowed
                          "
                        >
                          {/* Futuristic animation */}
                          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>

                          <div className="relative z-10">
                            {isCreatingCode ? (
                              <span className="flex items-center justify-center gap-1">
                                <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                Creating...
                              </span>
                            ) : (
                              <span className="flex items-center justify-center gap-1">
                                <span>📢</span>
                                <span>Create</span>
                              </span>
                            )}
                          </div>
                        </button>
                      </div>

                      {customReferralCode && !isValidCustomCode() && (
                        <p className="text-red-400 text-xs">
                          🔗 Code must be 3-20 characters, letters and numbers
                          only
                        </p>
                      )}

                      {createError && (
                        <p className="text-red-400 text-xs">{createError}</p>
                      )}

                      <div className="text-xs text-gray-500 italic">
                        💡 Choose a memorable code (3-20 characters, letters &
                        numbers only)
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-gray-700/50 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-gray-400">
                          Your Code:
                        </span>
                        <span className="text-purple-400 font-mono font-bold">
                          {userStats?.refCode || lastSuccessfulRefCode}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-400">
                          Share Link:
                        </span>
                        <button
                          onClick={copyReferralLink}
                          className="text-xs text-purple-400 hover:text-purple-300 transition-colors duration-200 cursor-pointer"
                        >
                          {copySuccess ? '✅ Copied!' : '📋 Copy'}
                        </button>
                      </div>
                      <div className="text-xs text-gray-500 mt-1 break-all">
                        versus.rip/{userStats?.refCode || lastSuccessfulRefCode}
                      </div>
                    </div>
                    <div className="text-xs text-gray-400 italic">
                      💰 Earn 1% of your referrals' betting volume!
                    </div>
                  </div>
                )}
              </div>

              {/* Enter Referrer Code Section */}
              <div>
                <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
                  <span>🔗</span>
                  <span>Join via Referral</span>
                  {userStats?.referrerId && (
                    <span className="text-green-400 text-xs">✅</span>
                  )}
                </h3>

                {userStats?.referrerId || localReferrerSuccess ? (
                  <div className="bg-green-900/20 border border-green-600/30 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-400">
                        Your Referrer:
                      </span>
                      <span className="text-green-400 font-mono font-bold">
                        {userStats?.referrerCode ||
                          lastSuccessfulReferrerCode ||
                          'Unknown Code'}
                      </span>
                    </div>
                    <div className="text-xs text-green-400 italic">
                      🎁 You're enjoying 3% fees instead of 4%!
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* 🔗 NOUVEAU : Affichage des erreurs et succès */}
                    {setReferrerError && (
                      <div className="bg-red-900/20 border border-red-600/30 rounded-lg p-3">
                        <p className="text-red-400 text-xs">
                          {setReferrerError}
                        </p>
                        <button
                          onClick={clearErrors}
                          className="text-red-300 hover:text-red-200 text-xs mt-1"
                        >
                          ✕ Clear
                        </button>
                      </div>
                    )}

                    {setReferrerSuccess && (
                      <div className="bg-green-900/20 border border-green-600/30 rounded-lg p-3">
                        <p className="text-green-400 text-xs">
                          ✅ Referrer set successfully!
                        </p>
                      </div>
                    )}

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
                        placeholder="ENTER CODE"
                        className="flex-1 bg-gray-700/50 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400 font-mono"
                        maxLength={20} // 🔗 HARMONISÉ : 20 caractères max
                      />
                      <button
                        onClick={submitReferrerCode}
                        disabled={
                          !enteredReferrerCode.trim() || isSettingReferrer
                        }
                        className="
                        relative overflow-hidden group
                        bg-gradient-to-r from-blue-600 to-cyan-600
                        hover:from-blue-700 hover:to-cyan-700
                        disabled:from-blue-600/50 disabled:to-cyan-600/50
                        border border-blue-400/50
                        px-4 py-2 rounded-lg font-semibold text-white text-sm
                        transition-all duration-300 transform hover:scale-105
                        shadow-lg hover:shadow-blue-500/30
                        cursor-pointer disabled:cursor-not-allowed
                      "
                      >
                        {/* Futuristic animation */}
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>

                        <div className="relative z-10 flex items-center justify-center gap-1">
                          {isSettingReferrer ? (
                            <>
                              <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                              <span>Joining...</span>
                            </>
                          ) : (
                            <>
                              <span>🔗</span>
                              <span>Join</span>
                            </>
                          )}
                        </div>
                      </button>
                    </div>
                    <div className="text-xs text-gray-400 italic">
                      🎁 Get 1% reduced fees on all your bets!
                    </div>
                  </div>
                )}
              </div>

              {/* Stats Section - Show real referral stats */}
              {userStats && (
                <div className="border-t border-gray-700 pt-4">
                  <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
                    <span>📊</span>
                    <span>Your Referral Stats</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-gray-700/30 rounded-lg p-2">
                      <div className="text-gray-400">People Referred</div>
                      <div className="text-white font-semibold">
                        {userStats.refCount}
                      </div>
                    </div>
                    <div className="bg-gray-700/30 rounded-lg p-2">
                      <div className="text-gray-400">Referral Earnings</div>
                      <div className="text-green-400 font-semibold">
                        {userStats.referralGain.toFixed(4)} SOL
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
