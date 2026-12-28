/**
 * AUTRAIL Server-Side Redis Cache Layer (with automatic in-memory fallback)
 * Uses ioredis when REDIS_URL is reachable; degrades gracefully to an
 * in-memory TTL store when Redis is unavailable so local dev never blocks.
 */
import Redis from 'ioredis';

const KEY_PREFIX = 'autrail:';
const memoryStore = new Map();
const stats = {
  hits: 0,
  misses: 0,
};

let redisClient = null;
let redisReady = false;

function initRedis() {
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  try {
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 800,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    client.on('ready', () => {
      redisReady = true;
    });

    client.on('end', () => {
      redisReady = false;
    });

    client.on('error', () => {
      redisReady = false;
    });

    client.connect().catch(() => {
      redisReady = false;
    });

    return client;
  } catch {
    return null;
  }
}

redisClient = initRedis();

export function getCacheBackend() {
  return redisReady && redisClient ? 'redis' : 'memory';
}

export async function getCache(key) {
  const fullKey = `${KEY_PREFIX}${key}`;

  if (redisReady && redisClient) {
    try {
      const raw = await redisClient.get(fullKey);
      if (raw !== null) {
        stats.hits += 1;
        return JSON.parse(raw);
      }
      stats.misses += 1;
      return null;
    } catch {
      redisReady = false;
    }
  }

  const entry = memoryStore.get(fullKey);
  if (!entry) {
    stats.misses += 1;
    return null;
  }
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryStore.delete(fullKey);
    stats.misses += 1;
    return null;
  }
  stats.hits += 1;
  return entry.value;
}

export async function setCache(key, value, ttlSeconds = 60) {
  const fullKey = `${KEY_PREFIX}${key}`;

  if (redisReady && redisClient) {
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds > 0) {
        await redisClient.set(fullKey, serialized, 'EX', ttlSeconds);
      } else {
        await redisClient.set(fullKey, serialized);
      }
      return;
    } catch {
      redisReady = false;
    }
  }

  if (memoryStore.size > 500) {
    const oldest = memoryStore.keys().next().value;
    memoryStore.delete(oldest);
  }
  memoryStore.set(fullKey, {
    value,
    expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null,
  });
}

export async function delCache(key) {
  const fullKey = `${KEY_PREFIX}${key}`;
  memoryStore.delete(fullKey);

  if (redisReady && redisClient) {
    try {
      await redisClient.del(fullKey);
    } catch {
      redisReady = false;
    }
  }
}

export async function delCachePrefix(prefix) {
  const fullPrefix = `${KEY_PREFIX}${prefix}`;
  for (const k of memoryStore.keys()) {
    if (k.startsWith(fullPrefix)) {
      memoryStore.delete(k);
    }
  }

  if (redisReady && redisClient) {
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', `${fullPrefix}*`, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await redisClient.del(...keys);
        }
      } while (cursor !== '0');
    } catch {
      redisReady = false;
    }
  }
}

export function getCacheStats() {
  const total = stats.hits + stats.misses;
  return {
    backend: getCacheBackend(),
    connected: redisReady,
    hits: stats.hits,
    misses: stats.misses,
    hitRate: total > 0 ? `${((stats.hits / total) * 100).toFixed(1)}%` : '0.0%',
    memoryKeys: memoryStore.size,
  };
}
