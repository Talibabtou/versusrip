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

import { AppDispatch } from '@/redux';
import { forceRefetch } from '@/redux/slices/userStatsSlice';

import { useReferral } from './useReferral';
import { useUserData } from './useUserData';

const SOLANA_RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com';
const REFERRAL_FEE_ADDRESS = 'BNqToVas8sJDyHXY7ehyMQNK9pPpdbFq7yrzAj58BEPc';
const REFERRAL_FEE_AMOUNT = 0.1 * LAMPORTS_PER_SOL;

/**
 * Shared hook for referral form logic
 * Extracted from ReferralDropdown and ReferralSection to avoid duplication
 */
export function useReferralForm() {
  const { connected, publicKey, signTransaction } = useWallet();
  const dispatch = useDispatch<AppDispatch>();
  const { userStats, isLoading } = useUserData();

  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
  const hasSetInitialLoadRef = useRef(false);

  useEffect(() => {
    if (!hasSetInitialLoadRef.current && (userStats || !isLoading)) {
      setHasInitiallyLoaded(true);
      hasSetInitialLoadRef.current = true;
    }
  }, [userStats, isLoading]);

  const {
    setReferrer,
    isSettingReferrer,
    setReferrerError,
    setReferrerSuccess,
    clearErrors,
    isValidReferralCode,
    checkReferralCode,
    createReferralCode: createReferralCodeHook,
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

  // Auto-detect referral code from URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const refCode = searchParams.get('ref');
      if (refCode && refCode.trim()) {
        setEnteredReferrerCode(refCode.trim());
      }
    }
  }, []);

  // Reset errors on field changes
  useEffect(() => {
    clearErrors();
    setCreateError(null);
    setLocalReferrerSuccess(false);
    setLocalRefCodeSuccess(false);
  }, [enteredReferrerCode, customReferralCode, clearErrors]);

  // Reset local success states when real data arrives
  useEffect(() => {
    if (userStats?.referrerId && localReferrerSuccess) {
      setLocalReferrerSuccess(false);
      setLastSuccessfulReferrerCode(null);
    }
  }, [userStats?.referrerId, localReferrerSuccess]);

  useEffect(() => {
    if (userStats?.refCode && localRefCodeSuccess) {
      setLocalRefCodeSuccess(false);
      setLastSuccessfulRefCode(null);
    }
  }, [userStats?.refCode, localRefCodeSuccess]);

  // Reset form after success
  useEffect(() => {
    if (setReferrerSuccess) {
      setEnteredReferrerCode('');
      clearErrors();
      setTimeout(() => {
        dispatch(forceRefetch());
      }, 0);
    }
  }, [setReferrerSuccess, clearErrors, dispatch]);

  const launchSolanaTransaction = async (): Promise<string> => {
    if (!publicKey || !signTransaction) {
      throw new Error('Wallet not connected or cannot sign transactions');
    }

    try {
      const connection = new Connection(SOLANA_RPC_URL, 'confirmed');
      const balance = await connection.getBalance(publicKey);

      if (balance < REFERRAL_FEE_AMOUNT) {
        throw new Error(
          `Insufficient balance. You need at least 0.1 SOL, but you have ${(
            balance / LAMPORTS_PER_SOL
          ).toFixed(4)} SOL`,
        );
      }

      const transaction = new Transaction();
      transaction.add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new PublicKey(REFERRAL_FEE_ADDRESS),
          lamports: REFERRAL_FEE_AMOUNT,
        }),
      );

      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      const signedTransaction = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(
        signedTransaction.serialize(),
      );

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

  const handleCreateReferralCode = async () => {
    if (!customReferralCode.trim() || customReferralCode.length < 3) return;

    try {
      setIsCreatingCode(true);
      clearErrors();
      setCreateError(null);

      const checkResult = await checkReferralCode(customReferralCode);

      if (checkResult) {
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

      const codeToCreate = customReferralCode;
      const createResult = await createReferralCodeHook(codeToCreate);

      if (createResult) {
        setLocalRefCodeSuccess(true);
        setLastSuccessfulRefCode(codeToCreate);
        setCustomReferralCode('');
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

  const submitReferrerCode = async () => {
    if (!enteredReferrerCode.trim()) return;

    const result = await setReferrer(enteredReferrerCode);

    if (result) {
      setEnteredReferrerCode('');
      setLocalReferrerSuccess(true);
      setLastSuccessfulReferrerCode(enteredReferrerCode);
      dispatch(forceRefetch());
      clearErrors();
    } else {
      console.log('❌ Failed to set referrer');
    }
  };

  const copyReferralLink = async () => {
    const refCode = userStats?.refCode || lastSuccessfulRefCode;
    if (!refCode) return;

    const referralLink = `https://versus.rip/${refCode}`;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  const isValidCustomCode = () => {
    return isValidReferralCode(customReferralCode);
  };

  return {
    // State
    connected,
    userStats,
    isLoading,
    hasInitiallyLoaded,
    enteredReferrerCode,
    customReferralCode,
    isCreatingCode,
    copySuccess,
    createError,
    localReferrerSuccess,
    lastSuccessfulReferrerCode,
    localRefCodeSuccess,
    lastSuccessfulRefCode,
    isSettingReferrer,
    setReferrerError,
    setReferrerSuccess,
    // Setters
    setEnteredReferrerCode,
    setCustomReferralCode,
    clearErrors,
    // Functions
    handleCreateReferralCode,
    submitReferrerCode,
    copyReferralLink,
    isValidCustomCode,
    isValidReferralCode,
  };
}
