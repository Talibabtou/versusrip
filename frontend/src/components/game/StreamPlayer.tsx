'use client';

import { useEffect, useMemo, useState } from 'react';

interface StreamPlayerProps {
  channel?: string;
}

export function StreamPlayer({ channel = 'saltybet' }: StreamPlayerProps) {
  const [isClient, setIsClient] = useState(false);
  const [currentDomain, setCurrentDomain] = useState('versus.rip');

  const streamUrl = useMemo(() => {
    if (!isClient) return '';

    // Clean URL with only documented parameters
    const params = new URLSearchParams({
      channel,
      autoplay: 'true',
      muted: 'true',
      player: 'popout',
      quality: 'source',
      volume: '5',
    });

    // Add parent parameters
    params.append('parent', 'versus.rip');
    if (currentDomain && currentDomain !== 'versus.rip') {
      params.append('parent', currentDomain);
    }

    return `https://player.twitch.tv/?${params.toString()}`;
  }, [channel, currentDomain, isClient]);

  useEffect(() => {
    setIsClient(true);
    if (typeof window !== 'undefined') {
      setCurrentDomain(window.location.hostname);
    }
  }, []);

  if (!isClient) {
    return (
      <div className="bg-gray-900 rounded-lg flex items-center justify-center w-full h-full min-w-[400px] min-h-[300px]">
        <div className="text-gray-400">Loading stream...</div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center">
      <div className="w-full h-full">
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="w-full h-full max-w-6xl"
            style={{
              aspectRatio: '4/3',
              maxHeight: '90vh',
              minWidth: '400px',
              minHeight: '300px',
              visibility: 'visible',
              display: 'block',
            }}
          >
            <iframe
              src={streamUrl}
              width="100%"
              height="100%"
              allowFullScreen
              allow="autoplay; fullscreen"
              className="w-full h-full rounded-lg"
              style={{
                visibility: 'visible',
                display: 'block',
              }}
              title={`Twitch stream: ${channel}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
