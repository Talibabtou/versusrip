'use client';

import { useRef, useState } from 'react';

import { GifPicker } from './GifPicker';

interface ChatInputProps {
  onSend: (message: string, gif?: string) => Promise<void>;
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
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSend = async () => {
    const trimmed = value.trim();
    if ((!trimmed && !selectedGif) || isSending || !isWalletConnected) return;

    await onSend(trimmed, selectedGif || undefined);
    setValue('');
    setSelectedGif(null);

    // Garder le focus dans l'input après envoi (avec setTimeout pour s'assurer que le DOM est à jour)
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 0);
  };

  const handleGifSelect = (gifPath: string) => {
    setSelectedGif(gifPath);
    setShowGifPicker(false);
    // Focus back to input for potential text
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 0);
  };

  const toggleGifPicker = () => {
    setShowGifPicker(!showGifPicker);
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
    <div
      className="flex flex-col gap-1 p-2 border-t border-gray-700 bg-gray-900/80"
      data-chat-input-container
    >
      {error && <div className="text-xs text-red-400 px-1">{error}</div>}
      {!isWalletConnected && !error && (
        <div className="text-xs text-yellow-400 px-1">
          Please connect your wallet to chat.
        </div>
      )}
      <div className="flex flex-col gap-2">
        {/* GIF Preview */}
        {selectedGif && (
          <div className="flex items-center gap-2 bg-gray-800/50 rounded p-2">
            <img
              src={selectedGif}
              alt="Selected GIF"
              className="w-8 h-8 object-cover rounded"
            />
            <span className="text-xs text-gray-300 flex-1">GIF selected</span>
            <button
              onClick={() => setSelectedGif(null)}
              className="text-gray-400 hover:text-white text-xs"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex gap-2 relative">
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
            onClick={toggleGifPicker}
            disabled={isSending || !isWalletConnected}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              showGifPicker
                ? 'bg-purple-600 text-white'
                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
            onMouseDown={(e) => e.preventDefault()}
            title="Add GIF"
          >
            GIF
          </button>

          <button
            type="button"
            onClick={handleSend}
            disabled={
              isSending || (!value.trim() && !selectedGif) || !isWalletConnected
            }
            className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded transition-colors"
            onMouseDown={(e) => e.preventDefault()}
          >
            Send
          </button>

          {/* GIF Picker */}
          {showGifPicker && (
            <GifPicker
              onSelectGif={handleGifSelect}
              onClose={() => setShowGifPicker(false)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
