'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import type { RootState } from '@/redux';
import { setChatMessages } from '@/redux/slices/chatSlice';

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

export function useChat() {
  const { publicKey, connected } = useWallet();
  const dispatch = useDispatch();
  const messages = useSelector((state: RootState) => state.chat.messages);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load last messages once (simple history on refresh)
  useEffect(() => {
    let isMounted = true;

    const loadHistory = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/chat/messages`);
        const json = await res.json();

        if (!isMounted) return;
        if (res.ok && json?.success && Array.isArray(json.data)) {
          // Ensure messages are sorted by timestamp ascending
          const sorted = [...json.data].sort(
            (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0),
          );
          dispatch(setChatMessages(sorted));
        }
      } catch {
        // Pas critique si l'historique échoue, on ignore
      }
    };

    loadHistory();

    return () => {
      isMounted = false;
    };
  }, [dispatch]);

  const sendMessage = useCallback(
    async (message: string, gif?: string) => {
      if (!connected || !publicKey) {
        setError('Please connect your wallet to chat.');
        return;
      }

      // Clear any previous errors
      setError(null);

      const trimmed = message.trim();
      if (!trimmed && !gif) return;

      try {
        setIsSending(true);
        setError(null);

        const response = await fetch(`${BACKEND_URL}/api/chat/send`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-wallet': publicKey.toString(),
          },
          body: JSON.stringify({
            message: trimmed,
            gif: gif || undefined,
          }),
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
