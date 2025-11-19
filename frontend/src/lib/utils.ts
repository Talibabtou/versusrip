import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
