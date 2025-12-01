'use client';

interface ChatMessageProps {
  wallet: string;
  message: string;
  timestamp: number;
  gif?: string;
}

export function ChatMessage({ wallet, message, gif }: ChatMessageProps) {
  const displayName = wallet ? wallet.substring(0, 6) : 'Anon';

  return (
    <div className="text-xs text-gray-200">
      <span className="font-semibold text-blue-400">{displayName}</span>
      <span className="text-gray-400"> : </span>

      {/* Message text if present */}
      {message && <span className="mr-2">{message}</span>}

      {/* GIF if present */}
      {gif && (
        <img
          src={gif}
          alt="GIF"
          className="inline-block w-12 h-12 object-cover rounded align-middle"
          loading="lazy"
        />
      )}
    </div>
  );
}
