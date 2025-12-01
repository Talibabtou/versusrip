'use client';

import { useEffect, useRef } from 'react';

import { useChat } from '@/hooks/useChat';

import { ChatInput } from './ChatInput';
import { ChatMessage } from './ChatMessage';

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChatPanel({ isOpen, onClose }: ChatPanelProps) {
  const { messages, sendMessage, isSending, error, isWalletConnected } =
    useChat();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  return (
    <div className="relative">
      {/* Panel (positioned relative to parent) */}
      {isOpen && (
        <div className="absolute bottom-12 right-0 w-80 h-64 bg-gray-900/95 backdrop-blur-sm border border-gray-700 rounded-lg shadow-xl flex flex-col overflow-hidden z-50">
          <div className="px-3 py-2 text-xs font-semibold text-gray-200 border-b border-gray-700 flex justify-between items-center">
            <span>Chat</span>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white transition-colors"
            >
              ×
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 chat-scrollbar">
            {messages.length === 0 ? (
              <div className="text-xs text-gray-500 text-center py-4">
                No messages yet. Be the first to chat!
              </div>
            ) : (
              messages.map((m) => (
                <ChatMessage
                  key={`${m.timestamp}-${m.wallet}`}
                  wallet={m.wallet}
                  message={m.message}
                  timestamp={m.timestamp}
                />
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          <ChatInput
            onSend={sendMessage}
            isSending={isSending}
            isWalletConnected={isWalletConnected}
            error={error}
          />
        </div>
      )}
    </div>
  );
}
