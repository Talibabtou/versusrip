import {
  type GifCache,
  type GifCacheEntry,
  gifCacheStorage,
} from '@/lib/storage';

const GIF_CACHE_VERSION = '1.0.0';
const CACHE_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export const gifCacheService = {
  initCache(): void {
    const existing = gifCacheStorage.get();
    if (!existing) {
      const initialCache: GifCache = {
        version: GIF_CACHE_VERSION,
        entries: {},
        lastUpdated: Date.now(),
      };
      gifCacheStorage.set(initialCache);
    }
  },

  getCachedUrls(): Set<string> {
    const cache = gifCacheStorage.get();
    if (!cache) return new Set();

    const now = Date.now();
    const validEntries: Record<string, GifCacheEntry> = {};

    Object.entries(cache.entries).forEach(([url, entry]) => {
      if (now - entry.cachedAt < CACHE_EXPIRY_MS) {
        validEntries[url] = entry;
      }
    });

    if (
      Object.keys(validEntries).length !== Object.keys(cache.entries).length
    ) {
      cache.entries = validEntries;
      cache.lastUpdated = now;
      gifCacheStorage.set(cache);
    }

    return new Set(Object.keys(validEntries));
  },

  markAsCached(url: string): void {
    const cache = gifCacheStorage.get() || {
      version: GIF_CACHE_VERSION,
      entries: {},
      lastUpdated: Date.now(),
    };

    if (!cache.entries[url]) {
      cache.entries[url] = {
        url,
        cachedAt: Date.now(),
      };
      cache.lastUpdated = Date.now();
      gifCacheStorage.set(cache);
    }
  },

  isCached(url: string): boolean {
    const cachedUrls = gifCacheService.getCachedUrls();
    return cachedUrls.has(url);
  },

  clearCache(): void {
    gifCacheStorage.remove();
  },

  getCacheStats(): { total: number; size: number } {
    const cache = gifCacheStorage.get();
    if (!cache) return { total: 0, size: 0 };

    return {
      total: Object.keys(cache.entries).length,
      size: gifCacheStorage.getSize(),
    };
  },
};
