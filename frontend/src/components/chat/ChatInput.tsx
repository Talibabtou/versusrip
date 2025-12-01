'use client';

import { useState } from 'react';

interface ChatInputProps {
  onSend: (message: string) => Promise<void>;
  isSending: boolean;
}

export function ChatInput({ onSend, isSending }: ChatInputProps) {
  const [value, setValue] = useState('');

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || isSending) return;

    await onSend(trimmed);
    setValue('');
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
    <div className="flex gap-2 p-2 border-t border-gray-700 bg-gray-900/80">
      <input
        type="text"
        className="flex-1 bg-gray-800 text-xs text-white px-2 py-1 rounded outline-none focus:ring-1 focus:ring-blue-500"
        placeholder="Type a message..."
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={200}
        disabled={isSending}
      />
      <button
        onClick={handleSend}
        disabled={isSending || !value.trim()}
        className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded transition-colors"
      >
        Send
      </button>
    </div>
  );
}


