'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';

import type { RootState } from '@/redux';

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

export function useChat() {
  const { publicKey, connected } = useWallet();
  const messages = useSelector((state: RootState) => state.chat.messages);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = useCallback(
    async (message: string) => {
      if (!connected || !publicKey) {
        setError('Please connect your wallet to chat.');
        return;
      }

      // Clear any previous errors
      setError(null);

      const trimmed = message.trim();
      if (!trimmed) return;

      try {
        setIsSending(true);
        setError(null);

        const response = await fetch(`${BACKEND_URL}/api/chat/send`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-wallet': publicKey.toString(),
          },
          body: JSON.stringify({ message: trimmed }),
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Failed to send message');
        }

        // Message will be received via SSE (chat_message)
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to send message';
        setError(errorMessage);
      } finally {
        setIsSending(false);
      }
    },
    [connected, publicKey],
  );

  return {
    messages,
    sendMessage,
    isSending,
    error,
    isWalletConnected: connected && !!publicKey,
  };
}
