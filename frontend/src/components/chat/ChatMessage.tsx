'use client';

interface ChatMessageProps {
  wallet: string;
  message: string;
  timestamp: number;
}

export function ChatMessage({ wallet, message }: ChatMessageProps) {
  const displayName = wallet ? wallet.substring(0, 6) : 'Anon';

  return (
    <div className="text-xs text-gray-200">
      <span className="font-semibold text-blue-400">{displayName}</span>
      <span className="text-gray-400"> : </span>
      <span>{message}</span>
    </div>
  );
}


