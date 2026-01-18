import redis, { redisUtils } from '../config/redis';
import logger from '../utils/logger';
import { __DEV__ } from '../utils/cacheHelper';

/**
 * Cache Service for Folder Management
 * Handles caching of folder trees, metadata, and frequently accessed data
 */
class CacheService {
  private readonly PREFIX = 'mediahaven:';
  private readonly DEFAULT_TTL = {
    FOLDER_TREE: 300, // 5 minutes
    FOLDER_METADATA: 600, // 10 minutes
    MEDIA_METADATA: 3600, // 1 hour
    FOLDER_MEDIA_RELATIONSHIPS: 300, // 5 minutes
    ANALYTICS: 1800, // 30 minutes
  };

  /**
   * Get cached value
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const fullKey = `${this.PREFIX}${key}`;
      const cached = await redisUtils.get(fullKey);
      
      if (!cached) {
        return null;
      }

      return JSON.parse(cached) as T;
    } catch (error) {
      logger.error('Cache get error:', { key, error });
      return null;
    }
  }

  /**
   * Set cached value with TTL
   */
  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    try {
      const fullKey = `${this.PREFIX}${key}`;
      const serialized = JSON.stringify(value);
      
      if (ttlSeconds) {
        await redisUtils.setWithExpiry(fullKey, serialized, ttlSeconds);
      } else {
        await redis.set(fullKey, serialized);
      }
    } catch (error) {
      logger.error('Cache set error:', { key, error });
    }
  }

  /**
   * Delete cached value
   */
  async del(key: string): Promise<void> {
    try {
      const fullKey = `${this.PREFIX}${key}`;
      await redisUtils.delete(fullKey);
    } catch (error) {
      logger.error('Cache delete error:', { key, error });
    }
  }

  /**
   * Delete multiple keys by pattern
   * CRITICAL FIX: Ensure all keys are deleted by collecting them first, then deleting
   */
  async delPattern(pattern: string): Promise<void> {
    try {
      const fullPattern = `${this.PREFIX}${pattern}`;
      const keysToDelete: string[] = [];
      
      // Collect all matching keys first
      const stream = redis.scanStream({
        match: fullPattern,
        count: 100,
      });

      stream.on('data', (keys: string[]) => {
        if (keys.length > 0) {
          keysToDelete.push(...keys);
        }
      });

      await new Promise<void>((resolve, reject) => {
        stream.on('end', resolve);
        stream.on('error', reject);
      });

      // Delete all collected keys in batches
      if (keysToDelete.length > 0) {
        // Delete in batches of 100 to avoid overwhelming Redis
        const batchSize = 100;
        for (let i = 0; i < keysToDelete.length; i += batchSize) {
          const batch = keysToDelete.slice(i, i + batchSize);
          await redis.del(...batch);
        }
        
        if (__DEV__) {
          logger.debug(`🗑️ Deleted ${keysToDelete.length} cache keys matching pattern: ${fullPattern}`);
        }
      }
    } catch (error) {
      logger.error('Cache delete pattern error:', { pattern, error });
    }
  }

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const fullKey = `${this.PREFIX}${key}`;
      return await redisUtils.exists(fullKey);
    } catch (error) {
      logger.error('Cache exists error:', { key, error });
      return false;
    }
  }

  /**
   * Get folder tree from cache
   */
  async getFolderTree(adminId: string): Promise<any[] | null> {
    return this.get<any[]>(`folder_tree:${adminId}`);
  }

  /**
   * Cache folder tree
   */
  async setFolderTree(adminId: string, tree: any[]): Promise<void> {
    await this.set(`folder_tree:${adminId}`, tree, this.DEFAULT_TTL.FOLDER_TREE);
  }

  /**
   * Invalidate folder tree cache
   */
  async invalidateFolderTree(adminId?: string): Promise<void> {
    if (adminId) {
      await this.del(`folder_tree:${adminId}`);
    } else {
      await this.delPattern('folder_tree:*');
    }
  }

  /**
   * Get folder metadata from cache
   */
  async getFolderMetadata(folderId: string): Promise<any | null> {
    return this.get(`folder:${folderId}`);
  }

  /**
   * Cache folder metadata
   */
  async setFolderMetadata(folderId: string, metadata: any): Promise<void> {
    await this.set(`folder:${folderId}`, metadata, this.DEFAULT_TTL.FOLDER_METADATA);
  }

  /**
   * Invalidate folder metadata cache
   */
  async invalidateFolderMetadata(folderId: string): Promise<void> {
    await this.del(`folder:${folderId}`);
  }

  /**
   * Get media metadata from cache
   */
  async getMediaMetadata(mediaId: string): Promise<any | null> {
    return this.get(`media:${mediaId}`);
  }

  /**
   * Cache media metadata
   */
  async setMediaMetadata(mediaId: string, metadata: any): Promise<void> {
    await this.set(`media:${mediaId}`, metadata, this.DEFAULT_TTL.MEDIA_METADATA);
  }

  /**
   * Invalidate media metadata cache
   */
  async invalidateMediaMetadata(mediaId: string): Promise<void> {
    await this.del(`media:${mediaId}`);
  }

  /**
   * Get folder-media relationships from cache
   */
  async getFolderMediaRelationships(folderId: string): Promise<any[] | null> {
    return this.get<any[]>(`folder_media:${folderId}`);
  }

  /**
   * Cache folder-media relationships
   */
  async setFolderMediaRelationships(folderId: string, relationships: any[]): Promise<void> {
    await this.set(
      `folder_media:${folderId}`,
      relationships,
      this.DEFAULT_TTL.FOLDER_MEDIA_RELATIONSHIPS
    );
  }

  /**
   * Invalidate folder-media relationships cache
   */
  async invalidateFolderMediaRelationships(folderId: string): Promise<void> {
    await this.del(`folder_media:${folderId}`);
  }

  /**
   * Get analytics from cache
   */
  async getAnalytics(key: string): Promise<any | null> {
    return this.get(`analytics:${key}`);
  }

  /**
   * Cache analytics
   */
  async setAnalytics(key: string, data: any): Promise<void> {
    await this.set(`analytics:${key}`, data, this.DEFAULT_TTL.ANALYTICS);
  }

  /**
   * Invalidate analytics cache
   */
  async invalidateAnalytics(pattern?: string): Promise<void> {
    if (pattern) {
      await this.delPattern(`analytics:${pattern}*`);
    } else {
      await this.delPattern('analytics:*');
    }
  }

  /**
   * Clear all cache (use with caution)
   */
  async clearAll(): Promise<void> {
    await this.delPattern('*');
  }
}

export const cacheService = new CacheService();

