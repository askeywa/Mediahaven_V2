import rateLimit from 'express-rate-limit';
import Redis from 'ioredis';
import helmet from 'helmet';
import logger from '../utils/logger';
import config from '../config/environment';

// Import RedisStore for rate limiting with Redis
import RedisStore from 'rate-limit-redis';

// Initialize Redis client for rate limiting
let redisClient: Redis | null = null;

try {
  // Use REDIS_URL if provided, otherwise construct from config
  const redisUrl = process.env.REDIS_URL;
  
  if (redisUrl) {
    // If REDIS_URL is provided, use it (should include password in format: redis://:password@host:port)
    redisClient = new Redis(redisUrl);
  } else {
    // Otherwise, use individual config values
    redisClient = new Redis({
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
  }
  
  redisClient.on('connect', () => {
    logger.info('✅ Redis connection established for rate limiting');
  });
  
  redisClient.on('ready', () => {
    logger.info('✅ Redis client ready for rate limiting');
  });
  
  redisClient.on('error', (err) => {
    logger.error('Redis connection error:', err);
  });
  
  redisClient.on('close', () => {
    logger.warn('⚠️ Redis connection closed for rate limiting');
  });
} catch (error) {
  logger.warn('Redis not available, using memory store for rate limiting');
}

/**
 * Rate limiter for upload endpoints
 * 10 requests per 15 minutes
 */
export const uploadRateLimiter = rateLimit({
  store: redisClient
    ? new RedisStore({
        sendCommand: async (...args: string[]): Promise<string | number | boolean | (string | number | boolean)[]> => {
          const [command, ...commandArgs] = args;
          const result = await redisClient!.call(command, commandArgs);
          return result as string | number | boolean | (string | number | boolean)[];
        },
        prefix: 'rl:upload:',
      })
    : undefined, // Falls back to memory store if Redis unavailable
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: 'Too many upload requests. Please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Rate limiter for folder operations
 * 60 requests per minute
 */
export const folderOperationsLimiter = rateLimit({
  store: redisClient
    ? new RedisStore({
        sendCommand: async (...args: string[]): Promise<string | number | boolean | (string | number | boolean)[]> => {
          const [command, ...commandArgs] = args;
          const result = await redisClient!.call(command, commandArgs);
          return result as string | number | boolean | (string | number | boolean)[];
        },
        prefix: 'rl:folder:',
      })
    : undefined,
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60,
  message: 'Too many folder operations. Please slow down.',
});

/**
 * General API rate limiter
 * 100 requests per minute
 */
export const apiRateLimiter = rateLimit({
  store: redisClient
    ? new RedisStore({
        sendCommand: async (...args: string[]): Promise<string | number | boolean | (string | number | boolean)[]> => {
          const [command, ...commandArgs] = args;
          const result = await redisClient!.call(command, commandArgs);
          return result as string | number | boolean | (string | number | boolean)[];
        },
        prefix: 'rl:api:',
      })
    : undefined,
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100,
  message: 'Too many requests. Please try again later.',
});

/**
 * Security headers middleware
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'", 'https:'],
      frameSrc: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true,
  },
});

