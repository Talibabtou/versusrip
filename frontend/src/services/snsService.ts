'use client';

import { snsCacheStorage, type SNSDomainsCache } from '@/lib/storage';

const SNS_API_BASE = 'https://api.sns.id';
const BONFIDA_API_BASE = 'https://sns-api.bonfida.com';
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

interface SNSDomainsResponse {
  [pubkey: string]: string[];
}

function getCache(): SNSDomainsCache {
  const cache = snsCacheStorage.get();
  if (!cache) return {};

  const now = Date.now();
  const validCache: SNSDomainsCache = {};

  Object.entries(cache).forEach(([wallet, entry]) => {
    if (now - entry.timestamp < CACHE_DURATION) {
      validCache[wallet] = entry;
    }
  });

  if (Object.keys(validCache).length !== Object.keys(cache).length) {
    snsCacheStorage.set(validCache);
  }

  return validCache;
}

function setCache(cache: SNSDomainsCache): void {
  snsCacheStorage.set(cache);
}

async function fetchPrimaryDomain(pubkey: string): Promise<string | null> {
  try {
    const response = await fetch(
      `${BONFIDA_API_BASE}/v2/user/fav-domains/${pubkey}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
    );

    if (!response.ok) return null;

    const data = await response.json();

    if (typeof data === 'string' && data.trim()) {
      return data.includes('.') ? data.replace('.sol', '') : data;
    }

    if (Array.isArray(data) && data.length > 0) {
      const first = data[0];
      const domain =
        typeof first === 'string' ? first : first?.domain || first?.name;
      if (domain) {
        return domain.includes('.') ? domain.replace('.sol', '') : domain;
      }
    }

    if (data && typeof data === 'object') {
      const domain = data[pubkey] || Object.values(data)[0];
      if (typeof domain === 'string') {
        return domain.includes('.') ? domain.replace('.sol', '') : domain;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export async function fetchSNSDomains(
  pubkeys: string[],
): Promise<Map<string, { primary: string | null; domains: string[] }>> {
  const result = new Map<
    string,
    { primary: string | null; domains: string[] }
  >();
  const cache = getCache();
  const uncachedPubkeys: string[] = [];

  for (const pubkey of pubkeys) {
    const cached = cache[pubkey];
    if (cached) {
      result.set(pubkey, {
        primary: cached.primary,
        domains: cached.domains,
      });
    } else {
      uncachedPubkeys.push(pubkey);
    }
  }

  if (uncachedPubkeys.length === 0) {
    return result;
  }

  const apiDomainsMap = new Map<string, string[]>();
  const batches: string[][] = [];
  for (let i = 0; i < uncachedPubkeys.length; i += 20) {
    batches.push(uncachedPubkeys.slice(i, i + 20));
  }

  for (const batch of batches) {
    try {
      const response = await fetch(
        `${SNS_API_BASE}/v2/user/domains/${batch.join(',')}`,
      );
      if (!response.ok) continue;

      const data: SNSDomainsResponse = await response.json();
      for (const [pubkey, domains] of Object.entries(data)) {
        apiDomainsMap.set(pubkey, domains);
      }
      for (const pubkey of batch) {
        if (!apiDomainsMap.has(pubkey)) {
          apiDomainsMap.set(pubkey, []);
        }
      }
    } catch {
      for (const pubkey of batch) {
        if (!apiDomainsMap.has(pubkey)) {
          apiDomainsMap.set(pubkey, []);
        }
      }
    }
  }

  const primaryDomainsMap = new Map<string, string | null>();
  for (let i = 0; i < uncachedPubkeys.length; i += 10) {
    const batch = uncachedPubkeys.slice(i, i + 10);
    await Promise.all(
      batch.map(async (pubkey) => {
        const primary = await fetchPrimaryDomain(pubkey);
        primaryDomainsMap.set(pubkey, primary);
      }),
    );
  }

  const updatedCache = { ...cache };
  for (const pubkey of uncachedPubkeys) {
    const domains = apiDomainsMap.get(pubkey) || [];
    const primary = primaryDomainsMap.get(pubkey) ?? null;

    result.set(pubkey, { primary, domains });
    updatedCache[pubkey] = {
      wallet: pubkey,
      primary,
      domains,
      timestamp: Date.now(),
    };
  }
  setCache(updatedCache);

  return result;
}

export async function fetchSNSDomain(
  pubkey: string,
): Promise<{ primary: string | null; domains: string[] } | null> {
  const domainsMap = await fetchSNSDomains([pubkey]);
  return domainsMap.get(pubkey) || null;
}

export function getDisplayDomain(
  entry: { primary: string | null; domains: string[] } | null,
): string | null {
  if (!entry) return null;
  if (entry.primary) return entry.primary;
  if (entry.domains.length > 0) return entry.domains[0];
  return null;
}
