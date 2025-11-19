'use client';

import { useEffect } from 'react';

import { useGifPreloader } from '@/hooks/useGifPreloader';
import { useMatchResolution } from '@/hooks/useMatchResolution';
import { useUserBets } from '@/hooks/useUserBets';
import { useUserStatsFetch } from '@/hooks/useUserStatsFetch';
import { useSSE } from '@/redux/hooks';
import { gifCacheService } from '@/services/gifCacheService';

export function ClientHooks() {
  useSSE();
  useUserStatsFetch();
  useUserBets();
  useMatchResolution();
  useGifPreloader();

  useEffect(() => {
    gifCacheService.initCache();
  }, []);

  return null;
}
