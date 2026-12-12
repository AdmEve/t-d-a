import { Redis } from 'ioredis';
import { config } from '../config.js';

export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  close(): Promise<void>;
}

class MemoryCacheStore implements CacheStore {
  private map = new Map<string, { value: string; expiresAt: number | null }>();

  async get(key: string): Promise<string | null> {
    const item = this.map.get(key);
    if (!item) return null;
    if (item.expiresAt !== null && Date.now() > item.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.map.set(key, { value, expiresAt });
  }

  async del(key: string): Promise<void> {
    this.map.delete(key);
  }

  async close(): Promise<void> {
    this.map.clear();
  }
}

export function createCacheStore(redisUrl = config.redisUrl): CacheStore {
  if (!redisUrl) {
    return new MemoryCacheStore();
  }

  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
  });

  return {
    async get(key: string) {
      return client.get(key);
    },
    async set(key: string, value: string, ttlSeconds?: number) {
      if (ttlSeconds) {
        await client.set(key, value, 'EX', ttlSeconds);
      } else {
        await client.set(key, value);
      }
    },
    async del(key: string) {
      await client.del(key);
    },
    async close() {
      await client.quit();
    },
  };
}
