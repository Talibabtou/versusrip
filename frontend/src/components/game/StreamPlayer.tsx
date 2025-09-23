'use client';

import { useEffect, useMemo, useState } from 'react';

interface StreamPlayerProps {
  channel?: string;
}

export function StreamPlayer({ channel = 'saltybet' }: StreamPlayerProps) {
  const [isClient, setIsClient] = useState(false);
  const [currentDomain, setCurrentDomain] = useState(
    'versus-production-9a20.up.railway.app',
  );

  // Memoize the stream URL to prevent recalculation on every render
  // This is important because URL construction involves string concatenation
  const streamUrl = useMemo(() => {
    if (!isClient) return '';

    return `https://player.twitch.tv/?channel=${channel}&enableExtensions=true&muted=false&parent=${currentDomain}&parent=versus-production-9a20.up.railway.app&parent=127.0.0.1&player=popout&quality=source&volume=0`;
  }, [channel, currentDomain, isClient]);

  useEffect(() => {
    setIsClient(true);
    if (typeof window !== 'undefined') {
      setCurrentDomain(window.location.hostname);
    }
  }, []);

  if (!isClient) {
    return (
      <div className="bg-gray-900 rounded-lg flex items-center justify-center w-full h-full">
        <div className="text-gray-400">Loading stream...</div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center">
      {/* 4:3 aspect ratio container - uses full available space */}
      <div className="w-full h-full">
        <div className="relative w-full h-full flex items-center justify-center">
          {/* 4:3 aspect ratio wrapper - sized to fit within available space */}
          <div
            className="w-full h-full max-w-6xl"
            style={{
              aspectRatio: '4/3',
              maxHeight: '80vh',
            }}
          >
            <iframe
              src={streamUrl}
              width="100%"
              height="100%"
              allowFullScreen
              allow="autoplay; fullscreen"
              className="w-full h-full rounded-lg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
