export class UserStatsCache {
  private cache = new Map<string, { data: any; timestamp: number }>();
  private maxAge = 30000; // 30 secondes

  get(wallet: string) {
    const cached = this.cache.get(wallet);
    if (cached) {
      const age = Date.now() - cached.timestamp;
      if (age < this.maxAge) {
        /*console.log(
          `✅ Cache hit for wallet: ${wallet} (age: ${Math.round(age / 1000)}s)`
        );*/
        return cached.data;
      } else {
        /*console.log(
          `⏰ Cache expired for wallet: ${wallet} (age: ${Math.round(
            age / 1000
          )}s)`
        );*/
        this.cache.delete(wallet);
      }
    }
    return null;
  }

  set(wallet: string, data: any) {
    this.cache.set(wallet, {
      data,
      timestamp: Date.now(),
    });
    //console.log(`💾 Cached user stats for wallet: ${wallet}`);
  }

  invalidate(wallet: string) {
    this.cache.delete(wallet);
    //console.log(`🗑️ Cache invalidated for wallet: ${wallet}`);
  }

  invalidateAll() {
    const size = this.cache.size;
    this.cache.clear();
    //console.log(`🗑️ All cache invalidated (${size} entries cleared)`);
  }

  getStats() {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      maxAge: this.maxAge,
    };
  }

  // Nettoyer le cache expiré
  cleanup() {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > this.maxAge) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      //console.log(`🧹 Cache cleanup: ${cleaned} expired entries removed`);
    }

    return cleaned;
  }
}

// Instance globale
export const userStatsCache = new UserStatsCache();

// Nettoyer le cache toutes les minutes
setInterval(() => {
  userStatsCache.cleanup();
}, 60000); // 1 minute
