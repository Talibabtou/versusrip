"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Custom hook to manage wallet balance with real-time updates
 * Based on V1 implementation from Navbar.tsx
 */
export function useWalletBalance() {
  const { publicKey, connected } = useWallet();
  const [balance, setBalance] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Use refs to maintain connection and subscription across re-renders
  const connectionRef = useRef<Connection | null>(null);
  const subscriptionIdRef = useRef<number | null>(null);

  // RPC endpoint - you might want to move this to env vars
  const RPC_URL =
    process.env.NEXT_PUBLIC_RPC_URL || "https://api.mainnet-beta.solana.com";

  /**
   * Fetch the current balance for the connected wallet
   */
  const fetchBalance = useCallback(async () => {
    if (!publicKey || !connected) {
      setBalance(0);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const connection = new Connection(RPC_URL);
      const walletBalance = await connection.getBalance(publicKey);
      setBalance(walletBalance);
    } catch (err) {
      console.error("Error fetching wallet balance:", err);
      setError("Failed to fetch balance");
    } finally {
      setIsLoading(false);
    }
  }, [publicKey, connected, RPC_URL]);

  /**
   * Setup real-time balance updates using WebSocket
   */
  const setupWebSocket = useCallback(async () => {
    if (!publicKey || !connected) return;

    try {
      // Create connection if it doesn't exist
      if (!connectionRef.current) {
        connectionRef.current = new Connection(RPC_URL, {
          commitment: "confirmed",
        });
      }

      // Setup account change listener
      subscriptionIdRef.current = await connectionRef.current.onAccountChange(
        publicKey,
        (updatedAccountInfo) => {
          setBalance(updatedAccountInfo.lamports);
        },
        "confirmed"
      );
    } catch (err) {
      console.error("Error setting up WebSocket for balance updates:", err);
      setError("Failed to setup real-time updates");
    }
  }, [publicKey, connected, RPC_URL]);

  /**
   * Cleanup WebSocket subscription
   */
  const cleanupWebSocket = useCallback(() => {
    if (subscriptionIdRef.current !== null && connectionRef.current) {
      connectionRef.current
        .removeAccountChangeListener(subscriptionIdRef.current)
        .catch((err) =>
          console.error("Error unsubscribing from balance updates:", err)
        );
      subscriptionIdRef.current = null;
    }
  }, []);

  // Effect to handle wallet connection changes
  useEffect(() => {
    if (connected && publicKey) {
      // Fetch initial balance and setup real-time updates
      fetchBalance();
      setupWebSocket();
    } else {
      // Reset balance when wallet disconnects
      setBalance(0);
      setError(null);
      cleanupWebSocket();
    }

    // Cleanup on unmount or when dependencies change
    return () => {
      cleanupWebSocket();
    };
  }, [connected, publicKey, fetchBalance, setupWebSocket, cleanupWebSocket]);

  /**
   * Convert lamports to SOL with specified decimal places
   */
  const getBalanceInSOL = useCallback(
    (decimals: number = 2): string => {
      return (balance / LAMPORTS_PER_SOL).toFixed(decimals);
    },
    [balance]
  );

  return {
    balance, // Raw balance in lamports
    balanceInSOL: getBalanceInSOL(), // Formatted balance in SOL
    getBalanceInSOL, // Function to get balance with custom decimals
    isLoading,
    error,
    refetch: fetchBalance, // Manual refetch function
  };
}
