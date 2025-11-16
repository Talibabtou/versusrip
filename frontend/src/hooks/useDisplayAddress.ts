'use client';

import { useCallback, useEffect, useState } from 'react';

import { fetchSNSDomain, getDisplayDomain } from '@/services/snsService';

/**
 * Format wallet address for display (cropped format)
 */
export function formatWalletAddress(address: string): string {
  return `${address.slice(0, 7)}...`;
}

/**
 * Format display name from wallet address and optional SNS domain
 */
export function formatDisplayName(
  wallet: string,
  snsDomain: string | null | undefined,
): string {
  return snsDomain ? `${snsDomain}.sol` : formatWalletAddress(wallet);
}

/**
 * Hook to get display name for a wallet address (SNS domain or formatted address)
 * Uses the SNS API which returns all domains owned by a user
 * Prioritizes primary domain, falls back to first domain
 * Results are cached for 24 hours
 * @param walletAddress - The wallet address to resolve
 * @param options - Display options
 * @returns Object with displayName, isLoading, and isSNS flag
 */
export function useDisplayAddress(
  walletAddress: string | null | undefined,
  options?: {
    fallbackFormat?: (address: string) => string;
    showFullAddress?: boolean;
  },
) {
  const [snsDomain, setSnsDomain] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!walletAddress) {
      setSnsDomain(null);
      setIsLoading(false);
      return;
    }

    const fetchDomain = async () => {
      setIsLoading(true);
      try {
        const entry = await fetchSNSDomain(walletAddress);
        const displayDomain = getDisplayDomain(entry);
        setSnsDomain(displayDomain);
      } catch {
        setSnsDomain(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDomain();
  }, [walletAddress]);

  const defaultFormat = useCallback(
    (address: string) => {
      if (options?.showFullAddress) {
        return address;
      }
      return formatWalletAddress(address);
    },
    [options?.showFullAddress],
  );

  const formatAddress = options?.fallbackFormat || defaultFormat;

  const displayName = walletAddress
    ? snsDomain || formatAddress(walletAddress)
    : null;

  return {
    displayName,
    isLoading,
    isSNS: !!snsDomain,
    fullAddress: walletAddress || null,
  };
}
