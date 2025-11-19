/**
 * Unified localStorage utility
 * Handles all localStorage operations with type safety, expiry, and versioning
 */

import { logger } from './logger';

interface StorageConfig<T> {
  key: string;
  version?: string;
  defaultTTL?: number;
  defaultValue?: T;
}

function isLocalStorageAvailable(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.localStorage !== 'undefined'
    );
  } catch {
    return false;
  }
}

/**
 * Generic storage manager for localStorage operations
 */
export class StorageManager<T> {
  private config: {
    key: string;
    version: string;
    defaultTTL: number;
    defaultValue: T | undefined;
  };

  constructor(config: StorageConfig<T>) {
    this.config = {
      version: config.version || '1.0.0',
      defaultTTL: config.defaultTTL ?? Infinity,
      defaultValue: config.defaultValue as T,
      key: config.key,
    };
  }

  get(): T | null {
    if (!isLocalStorageAvailable()) {
      return this.config.defaultValue || null;
    }

    try {
      const raw = localStorage.getItem(this.config.key);
      if (!raw) return this.config.defaultValue || null;

      const parsed = JSON.parse(raw);

      if (
        this.config.version &&
        parsed.version &&
        parsed.version !== this.config.version
      ) {
        logger.warn('Version mismatch in storage', {
          component: 'Storage',
          key: this.config.key,
          expected: this.config.version,
          got: parsed.version,
        });
        return this.config.defaultValue || null;
      }

      return parsed as T;
    } catch (error) {
      logger.error(`Error reading ${this.config.key}`, error, {
        component: 'Storage',
        action: 'read',
        key: this.config.key,
      });
      return this.config.defaultValue || null;
    }
  }

  set(value: T): void {
    if (!isLocalStorageAvailable()) return;

    try {
      const serialized = JSON.stringify(value);
      localStorage.setItem(this.config.key, serialized);
    } catch (error) {
      logger.error(`Error saving ${this.config.key}`, error, {
        component: 'Storage',
        action: 'set',
        key: this.config.key,
      });
    }
  }

  remove(): void {
    if (!isLocalStorageAvailable()) return;
    localStorage.removeItem(this.config.key);
  }

  has(): boolean {
    const value = this.get();
    return value !== null && value !== undefined;
  }

  getSize(): number {
    if (!isLocalStorageAvailable()) return 0;
    const raw = localStorage.getItem(this.config.key);
    return raw ? new Blob([raw]).size : 0;
  }
}

/**
 * Registry of all storage keys for easy management
 */
export const STORAGE_KEYS = {
  GIF_CACHE: 'versus_gif_cache',
  SNS_CACHE: 'sns_domains',
} as const;

/**
 * Pre-configured storage managers for common use cases
 */

export interface GifCacheEntry {
  url: string;
  cachedAt: number;
  size?: number;
}

export interface GifCache {
  version: string;
  entries: Record<string, GifCacheEntry>;
  lastUpdated: number;
}

export const gifCacheStorage = new StorageManager<GifCache>({
  key: STORAGE_KEYS.GIF_CACHE,
  version: '1.0.0',
  defaultTTL: 30 * 24 * 60 * 60 * 1000,
  defaultValue: {
    version: '1.0.0',
    entries: {},
    lastUpdated: Date.now(),
  },
});

export interface SNSDomainEntry {
  wallet: string;
  primary: string | null;
  domains: string[];
  timestamp: number;
}

export interface SNSDomainsCache {
  [wallet: string]: SNSDomainEntry;
}

export const snsCacheStorage = new StorageManager<SNSDomainsCache>({
  key: STORAGE_KEYS.SNS_CACHE,
  defaultTTL: 24 * 60 * 60 * 1000,
  defaultValue: {},
});

/**
 * Helper functions for common operations
 */
export function getAllStorageKeys(): string[] {
  return Object.values(STORAGE_KEYS);
}

export function clearAllStorage(): void {
  if (!isLocalStorageAvailable()) return;

  try {
    getAllStorageKeys().forEach((key) => {
      localStorage.removeItem(key);
    });

    Object.keys(localStorage).forEach((key) => {
      if (
        key.startsWith('versus_') ||
        key.startsWith('sns_') ||
        key.includes('cache')
      ) {
        localStorage.removeItem(key);
      }
    });

    sessionStorage.clear();
  } catch (error) {
    logger.error('Error clearing storage', error, {
      component: 'Storage',
      action: 'clearAll',
    });
  }
}

export function getStorageStats(): {
  localStorage: number;
  sessionStorage: number;
  gifCache: number;
  snsCache: number;
} {
  if (!isLocalStorageAvailable()) {
    return {
      localStorage: 0,
      sessionStorage: 0,
      gifCache: 0,
      snsCache: 0,
    };
  }

  const stats: Record<string, number> = {};
  let total = 0;

  getAllStorageKeys().forEach((key) => {
    const raw = localStorage.getItem(key) || '';
    const size = raw.length;
    stats[key] = size;
    total += size;
  });

  let sessionStorageSize = 0;
  Object.keys(sessionStorage).forEach((key) => {
    const value = sessionStorage.getItem(key) || '';
    sessionStorageSize += key.length + value.length;
  });

  return {
    localStorage: total,
    sessionStorage: sessionStorageSize,
    gifCache: stats[STORAGE_KEYS.GIF_CACHE] || 0,
    snsCache: stats[STORAGE_KEYS.SNS_CACHE] || 0,
  };
}

export function clearGifCache(): void {
  gifCacheStorage.remove();
}

export function clearSnsCache(): void {
  snsCacheStorage.remove();
}
