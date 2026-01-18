/**
 * Cache Helper Utility
 * Industry-standard caching patterns (Netflix/Instagram/Twitter approach)
 * 
 * Principles:
 * 1. Cache should make things faster, not more fragile
 * 2. Always fall back to database if cache fails
 * 3. Never throw errors to users due to cache issues
 * 4. Use short TTLs + invalidation for data freshness
 */

import { cacheService } from '../services/cache.service';
import logger from './logger';

// Cache version for easy cache busting (bump when schema changes)
export const CACHE_VERSION = 'v1';

// TTL values based on Instagram/Twitter patterns
export const CACHE_TTL = {
  // User-specific data (changes frequently)
  USER_REACTIONS: 300,        // 5 minutes
  USER_LIKED_LIST: 300,       // 5 minutes
  
  // Public data (eventual consistency acceptable)
  REACTION_COUNTS: 600,       // 10 minutes (like counts don't need real-time)
  MEDIA_LIST: 300,            // 5 minutes
  
  // Heavy queries (rarely change)
  MEDIA_METADATA: 1800,       // 30 minutes
} as const;

// CRITICAL FIX #21: Atomic metrics using object with getter/setter
// Not truly atomic in Node.js, but better than direct increment
const metrics = {
  _hits: 0,
  _misses: 0,
  _errors: 0,
  
  get hits() { return this._hits; },
  get misses() { return this._misses; },
  get errors() { return this._errors; },
  
  incrementHits() { this._hits++; },
  incrementMisses() { this._misses++; },
  incrementErrors() { this._errors++; },
  
  reset() {
    this._hits = 0;
    this._misses = 0;
    this._errors = 0;
  }
};

// CRITICAL FIX #16: Promise deduplication to prevent cache stampede
// When multiple requests hit simultaneously, reuse the same promise
export const pendingRequests = new Map<string, Promise<any>>();

// CRITICAL FIX #17: Store interval ID to prevent memory leak
let metricsIntervalId: NodeJS.Timeout | null = null;

// Log metrics every hour (like Netflix does)
if (process.env.NODE_ENV === 'production' && !metricsIntervalId) {
  metricsIntervalId = setInterval(() => {
    const total = metrics.hits + metrics.misses;
    const hitRate = total > 0 ? ((metrics.hits / total) * 100).toFixed(2) : '0.00';
    logger.info(`📊 Cache Metrics: ${hitRate}% hit rate`, {
      hits: metrics.hits,
      misses: metrics.misses,
      errors: metrics.errors,
    });
    // Reset metrics after logging
    metrics.reset(); // CRITICAL FIX #21: Use reset method
  }, 3600000); // Every hour

  // Allow manual cleanup if needed - handle multiple signals
  const cleanup = () => {
    if (metricsIntervalId) {
      clearInterval(metricsIntervalId);
      metricsIntervalId = null;
    }
    // Clear all pending requests on shutdown
    pendingRequests.clear();
  };

  if (typeof process !== 'undefined' && process.once) {
    process.once('SIGTERM', cleanup);
    process.once('SIGINT', cleanup);
  }
}

/**
 * Sanitize cache key part to prevent injection
 * CRITICAL FIX #18: Remove special characters that could break cache key structure
 */
function sanitizeCacheKeyPart(part: string): string {
  // Replace : with _ to prevent key structure breaking
  // Also limit length to prevent extremely long keys
  return part
    .replace(/:/g, '_')
    .replace(/\*/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 100); // Max 100 chars per part
}

/**
 * Generate cache key with consistent pattern
 * Pattern: mediahaven:resource:subresource:id:version
 */
export function generateCacheKey(type: 'private' | 'public', parts: string[]): string {
  const prefix = 'mediahaven';
  
  // Security check: private data must include user ID
  if (type === 'private' && !parts.some(part => part.startsWith('user:'))) {
    logger.error('❌ SECURITY: Private cache keys must include user ID', { parts });
    throw new Error('Private cache keys must include user ID');
  }
  
  // CRITICAL FIX #18: Sanitize all parts to prevent injection
  const sanitizedParts = parts.map(sanitizeCacheKeyPart);
  
  return `${prefix}:${sanitizedParts.join(':')}:${CACHE_VERSION}`;
}

/**
 * Get data from cache with automatic fallback to database
 * Industry standard: Netflix/Stripe pattern
 * 
 * @param key - Cache key
 * @param fallback - Function to call if cache misses (returns DB data)
 * @param ttl - Time to live in seconds (optional)
 * @returns Cached data or fresh data from fallback
 */
export async function getCached<T>(
  key: string,
  fallback: () => Promise<T>,
  ttl?: number
): Promise<T> {
  // CRITICAL FIX #23: Validate TTL range
  if (ttl !== undefined && (ttl <= 0 || ttl > 86400)) {
    logger.warn(`Invalid TTL: ${ttl}, using default 300s`);
    ttl = 300; // Default 5 minutes
  }
  
  // Try to read from cache
  try {
    const cached = await cacheService.get<any>(key);
    if (cached !== null) {
      metrics.incrementHits(); // CRITICAL FIX #21: Atomic increment
      if (__DEV__) {
        logger.debug(`✅ Cache HIT: ${key}`);
      }
      // CRITICAL FIX #20: Unwrap timestamped data (backward compatible)
      if (cached && typeof cached === 'object' && 'data' in cached && 'cachedAt' in cached) {
        return cached.data as T;
      }
      return cached as T; // Legacy format without timestamp
    }
    metrics.incrementMisses(); // CRITICAL FIX #21: Atomic increment
    if (__DEV__) {
      logger.debug(`⚠️ Cache MISS: ${key}`);
    }
  } catch (error) {
    metrics.incrementErrors(); // CRITICAL FIX #21: Atomic increment
    // Cache read failed - log but continue with fallback
    logger.warn(`Redis read failed (using DB fallback): ${key}`, error);
  }
  
  // CRITICAL FIX #16: Promise deduplication to prevent cache stampede
  // Check if request is already in progress
  if (pendingRequests.has(key)) {
    if (__DEV__) {
      logger.debug(`🔄 Request deduplication: ${key}`);
    }
    return pendingRequests.get(key)!;
  }
  
  // Create new request and store promise
  const requestPromise = (async () => {
    try {
      // Cache miss or error - fetch from database
      const result = await fallback();
      
      // CRITICAL FIX #20: Add timestamp to detect stale writes
      const dataWithTimestamp = {
        data: result,
        cachedAt: Date.now(),
      };
      
      // Try to cache the result (fire-and-forget, don't wait)
      if (ttl && result !== null && result !== undefined) {
        cacheService.set(key, dataWithTimestamp, ttl).catch((error) => {
          // Cache write failed - log but don't throw (non-critical)
          logger.warn(`Redis write failed (non-critical): ${key}`, error);
        });
      }
      
      return result;
    } finally {
      // CRITICAL FIX #16: Remove from pending requests when done
      pendingRequests.delete(key);
    }
  })();
  
  // Store promise for deduplication
  pendingRequests.set(key, requestPromise);
  
  return requestPromise;
}

/**
 * Invalidate cache by pattern
 * Used when data changes (e.g., user likes/unlikes)
 * 
 * @param pattern - Pattern to match (e.g., "reactions:liked:user:123:*")
 */
export async function invalidatePattern(pattern: string): Promise<void> {
  try {
    if (__DEV__) {
      logger.debug(`🗑️ Attempting to invalidate cache pattern: ${pattern}`);
    }
    await cacheService.delPattern(pattern);
    if (__DEV__) {
      logger.debug(`✅ Successfully invalidated cache pattern: ${pattern}`);
    }
  } catch (error) {
    // Cache invalidation failed - log but don't throw
    // Cache will expire naturally via TTL
    logger.warn(`Cache invalidation failed (non-critical): ${pattern}`, error);
  }
}

/**
 * Invalidate multiple cache keys
 * Uses Promise.allSettled to ensure all invalidations are attempted
 * 
 * @param keys - Array of cache keys to invalidate
 */
export async function invalidateKeys(keys: string[]): Promise<void> {
  try {
    const promises = keys.map(key => cacheService.del(key));
    const results = await Promise.allSettled(promises);
    const successful = results.filter(r => r.status === 'fulfilled').length;
    if (__DEV__) {
      logger.debug(`🗑️ Invalidated ${successful}/${keys.length} cache keys`);
    }
  } catch (error) {
    logger.warn(`Cache invalidation failed (non-critical)`, error);
  }
}

/**
 * Clear all pending requests for a cache key pattern
 * Useful when cache is invalidated to prevent stale pending requests
 */
export function clearPendingRequests(pattern?: string): void {
  if (!pattern) {
    // Clear all pending requests
    pendingRequests.clear();
    if (__DEV__) {
      logger.debug(`🗑️ Cleared all pending cache requests`);
    }
    return;
  }
  
  // Clear pending requests matching pattern
  let cleared = 0;
  for (const key of pendingRequests.keys()) {
    if (key.includes(pattern)) {
      pendingRequests.delete(key);
      cleared++;
    }
  }
  if (__DEV__ && cleared > 0) {
    logger.debug(`🗑️ Cleared ${cleared} pending cache requests matching pattern: ${pattern}`);
  }
}

// CRITICAL FIX #22: Export __DEV__ to avoid duplication
export const __DEV__ = process.env.NODE_ENV !== 'production';

export default {
  getCached,
  generateCacheKey,
  invalidatePattern,
  invalidateKeys,
  clearPendingRequests,
  CACHE_TTL,
  CACHE_VERSION,
  __DEV__,
};

