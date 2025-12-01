'use client';

import { useEffect, useRef, useState } from 'react';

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
  const [width, setWidth] = useState(320); // px (w-80 ~ 320px)
  const [height, setHeight] = useState(256); // px (h-64 ~ 256px)

  const isResizingRef = useRef(false);
  const startPosRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current || !startPosRef.current) return;

      const deltaX = e.clientX - startPosRef.current.x;
      const deltaY = e.clientY - startPosRef.current.y;

      // Pour la largeur : inverser deltaX car le chat est ancré à droite (right-0)
      // Quand on va à droite (deltaX positif), on veut agrandir vers la gauche
      const nextWidth = Math.max(
        260,
        Math.min(500, startPosRef.current.width - deltaX),
      );
      const nextHeight = Math.max(
        180,
        Math.min(500, startPosRef.current.height - deltaY),
      ); // vers le haut

      setWidth(nextWidth);
      setHeight(nextHeight);
    };

    const handleMouseUp = () => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      startPosRef.current = null;
      document.body.style.userSelect = '';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    isResizingRef.current = true;
    startPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      width,
      height,
    };
    // Empêche la sélection de texte pendant le resize
    document.body.style.userSelect = 'none';
  };

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  return (
    <div className="relative">
      {/* Panel (positioned relative to parent) */}
      {isOpen && (
        <div
          className="absolute bottom-12 right-0 bg-gray-900/95 backdrop-blur-sm border border-gray-700 rounded-lg shadow-xl flex flex-col overflow-hidden z-50"
          style={{ width, height }}
          data-chat-panel
        >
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
                  gif={m.gif}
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

          {/* Handle de resize (coin supérieur gauche du panel, qu’on peut tirer) */}
          <div
            onMouseDown={handleResizeMouseDown}
            className="absolute top-0 left-0 w-3 h-3 cursor-nw-resize bg-blue-500/70 hover:bg-blue-400 rounded-br"
          />
        </div>
      )}
    </div>
  );
}
