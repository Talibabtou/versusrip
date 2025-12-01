'use client';

import { useRef, useState } from 'react';

interface ChatInputProps {
  onSend: (message: string) => Promise<void>;
  isSending: boolean;
  isWalletConnected: boolean;
  error: string | null;
}

export function ChatInput({
  onSend,
  isSending,
  isWalletConnected,
  error,
}: ChatInputProps) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || isSending || !isWalletConnected) return;

    await onSend(trimmed);
    setValue('');

    // Garder le focus dans l'input après envoi (avec setTimeout pour s'assurer que le DOM est à jour)
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 0);
  };

  const handleKeyDown = async (
    e: React.KeyboardEvent<HTMLInputElement>,
  ): Promise<void> => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      await handleSend();
    }
  };

  return (
    <div className="flex flex-col gap-1 p-2 border-t border-gray-700 bg-gray-900/80">
      {error && <div className="text-xs text-red-400 px-1">{error}</div>}
      {!isWalletConnected && !error && (
        <div className="text-xs text-yellow-400 px-1">
          Please connect your wallet to chat.
        </div>
      )}
      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          className="flex-1 bg-gray-800 text-xs text-white px-2 py-1 rounded outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          placeholder={
            isWalletConnected
              ? 'Type a message...'
              : 'Please connect your wallet to chat.'
          }
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={200}
          disabled={isSending || !isWalletConnected}
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={isSending || !value.trim() || !isWalletConnected}
          className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded transition-colors"
          onMouseDown={(e) => {
            // Empêcher le bouton de prendre le focus quand on clique dessus
            e.preventDefault();
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
