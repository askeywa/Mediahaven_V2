import Redis from 'ioredis';
import config from './environment';
import logger from '../utils/logger';

// Create Redis client
const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  lazyConnect: false,
  enableReadyCheck: true,
});

// Handle Redis connection events
redis.on('connect', () => {
  logger.info('✅ Redis connection established');
});

redis.on('ready', () => {
  logger.info('✅ Redis client ready');
});

redis.on('error', (err: Error) => {
  logger.error('❌ Redis connection error', { error: err.message });
});

redis.on('close', () => {
  logger.warn('⚠️ Redis connection closed');
});

// Test Redis connection
export const testRedisConnection = async (): Promise<boolean> => {
  try {
    const result = await redis.ping();
    if (result === 'PONG') {
      logger.info('✅ Redis ping successful');
      return true;
    }
    return false;
  } catch (error) {
    logger.error('❌ Redis ping failed', { error });
    return false;
  }
};

// Redis utility functions
export const redisUtils = {
  // Set value with expiration
  async setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void> {
    await redis.setex(key, expirySeconds, value);
  },

  // Get value
  async get(key: string): Promise<string | null> {
    return await redis.get(key);
  },

  // Delete key
  async delete(key: string): Promise<void> {
    await redis.del(key);
  },

  // Check if key exists
  async exists(key: string): Promise<boolean> {
    const result = await redis.exists(key);
    return result === 1;
  },

  // Set hash
  async setHash(key: string, data: Record<string, string>): Promise<void> {
    await redis.hset(key, data);
  },

  // Get hash
  async getHash(key: string): Promise<Record<string, string>> {
    return await redis.hgetall(key);
  },

  // Increment counter
  async increment(key: string): Promise<number> {
    return await redis.incr(key);
  },

  // Set with expiry if not exists (for rate limiting)
  async setNX(key: string, value: string, expirySeconds: number): Promise<boolean> {
    const result = await redis.set(key, value, 'EX', expirySeconds, 'NX');
    return result === 'OK';
  },

  // Get TTL (time to live)
  async getTTL(key: string): Promise<number> {
    return await redis.ttl(key);
  },
};

export default redis;

