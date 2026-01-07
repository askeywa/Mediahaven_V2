/**
 * Like Context - Centralized State Management for Like Functionality
 * 
 * Provides a single source of truth for like states across the entire app.
 * Similar to how Instagram/Twitter handle likes - one global state that all
 * components subscribe to.
 * 
 * Benefits:
 * - Single source of truth (no state synchronization issues)
 * - Automatic UI updates across all components
 * - Reduced API calls (cache like status)
 * - Optimistic updates with rollback
 * - Better performance (no duplicate state management)
 * 
 * CRITICAL FIXES (v2):
 * - Fixed cache checking race condition (check state directly, not via setState)
 * - Fixed stale closure in toggleLike (store rollback data in state)
 * - Added operation queueing for better UX
 * - Added abort controller for batch operations
 * - Fixed cache cleanup to preserve active operations
 * - Added retry logic with exponential backoff
 * - Added timeout for API calls
 * - Improved type safety with type guards
 * - Added context value memoization
 * - Optimized cleanup interval
 */

import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo, ReactNode } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { likeMedia, getUserReaction } from '../services/api/reactionService';
import NetInfo from '@react-native-community/netinfo';

/**
 * Like state for a single media item
 */
interface MediaLikeState {
  isLiked: boolean;
  likeCount: number;
  isLoading: boolean;
  lastUpdated: number; // Timestamp for cache invalidation
  _rollback?: { isLiked: boolean; likeCount: number }; // Rollback data for error recovery
}

/**
 * Global like state - maps mediaId to like state
 */
interface LikeState {
  [mediaId: string]: MediaLikeState;
}

interface LikeContextValue {
  // Get like state for a media item
  getLikeState: (mediaId: string) => MediaLikeState | null;
  
  // Check if media is liked
  isLiked: (mediaId: string) => boolean;
  
  // Get like count for media
  getLikeCount: (mediaId: string) => number;
  
  // Like/unlike media (optimistic update with rollback)
  toggleLike: (mediaId: string, currentCount?: number) => Promise<void>;
  
  // Initialize like state for media (called when media is first displayed)
  initializeLikeState: (mediaId: string, initialCount: number) => Promise<void>;
  
  // Update like state (used when like happens in another component)
  updateLikeState: (mediaId: string, isLiked: boolean, likeCount: number) => void;
  
  // Batch initialize like states (for performance)
  batchInitializeLikeStates: (mediaItems: Array<{ id: string; likeCount: number }>) => Promise<void>;
  
  // Clear like state for a media item (cleanup)
  clearLikeState: (mediaId: string) => void;
  
  // Clear all like states (cleanup)
  clearAllLikeStates: () => void;
  
  // CRITICAL: Internal state reference to trigger re-renders (not part of public API)
  _likeState: LikeState;
}

const LikeContext = createContext<LikeContextValue | undefined>(undefined);

interface LikeCacheConfig {
  ttl: number;
  maxSize: number;
  batchSize: number;
  retryAttempts: number;
  operationTimeout: number;
  likeStateCacheTTL: number; // Separate TTL for user's own like state
}

interface LikeProviderProps {
  children: ReactNode;
  config?: Partial<LikeCacheConfig>;
}

// Default configuration
const DEFAULT_CONFIG: LikeCacheConfig = {
  ttl: 5 * 60 * 1000, // 5 minutes (like counts don't change rapidly)
  maxSize: 1000,
  batchSize: 20, // Increased for better performance
  retryAttempts: 3,
  operationTimeout: 10000, // 10 seconds
  likeStateCacheTTL: 30 * 60 * 1000, // 30 minutes (user's own likes persist longer)
};

/**
 * Type guard for like response
 */
interface LikeResponse {
  reaction?: { reactionType: 'like' | 'dislike' | null };
  counts: { likes: number };
}

function isValidLikeResponse(response: any): response is LikeResponse {
  return (
    response &&
    typeof response === 'object' &&
    'counts' in response &&
    response.counts &&
    typeof response.counts.likes === 'number'
  );
}

/**
 * Check if error is a network error (retryable)
 */
function isNetworkError(error: any): boolean {
  if (!error) return false;
  
  // Network errors (no response)
  if (!error.response) {
    return true;
  }
  
  // 5xx errors (server errors, retryable)
  const status = error.response?.status;
  if (status >= 500 && status < 600) {
    return true;
  }
  
  // Timeout errors
  if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
    return true;
  }
  
  return false;
}

/**
 * Like Provider - Manages global like state
 */
export const LikeProvider: React.FC<LikeProviderProps> = ({ children, config }) => {
  const finalConfig = useMemo(() => ({ ...DEFAULT_CONFIG, ...config }), [config]);
  
  const [likeState, setLikeState] = useState<LikeState>({});
  
  // Track ongoing like operations to prevent race conditions
  const likeOperationsRef = useRef<Set<string>>(new Set());
  
  // CRITICAL FIX #3: Operation queue to handle concurrent requests
  const operationQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  
  // Track pending getUserReaction calls to prevent duplicate API calls
  const pendingReactionChecksRef = useRef<Set<string>>(new Set());
  
  // Track if provider is mounted to prevent state updates after unmount
  const isMountedRef = useRef(true);
  
  // CRITICAL FIX #4: Abort controller for batch operations
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // Track network status
  const isOnlineRef = useRef(true);
  
  // CRITICAL FIX: Track current user to detect user changes
  const previousUserIdRef = useRef<string | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  
  // ENHANCEMENT: User-specific AsyncStorage key for persistent cache (with version for cache invalidation)
  const CACHE_VERSION = 2; // v2: Fixed Bug #12, #13, #14 (isLikedByUser and count issues)
  const getCacheStorageKey = useCallback((userId: string | null) => {
    if (!userId) return null;
    return `@mediahaven:like_cache:v${CACHE_VERSION}:${userId}`;
  }, []);
  
  // ENHANCEMENT: Load user-specific likes from AsyncStorage on mount and user change
  useEffect(() => {
    isMountedRef.current = true;
    abortControllerRef.current = new AbortController();
    
    // Load cached likes from AsyncStorage for current user
    const loadCachedLikes = async (userId: string | null) => {
      const cacheKey = getCacheStorageKey(userId);
      if (!cacheKey) {
        if (__DEV__) {
          console.log('📦 LikeContext: No user logged in, skipping cache load');
        }
        return;
      }
      
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          const parsedCache = JSON.parse(cached);
          // CRITICAL FIX: Check version AND age
          if (parsedCache.version === CACHE_VERSION && 
              parsedCache.timestamp && 
              Date.now() - parsedCache.timestamp < 30 * 60 * 1000) {
            if (__DEV__) {
              console.log('📦 LikeContext: Loaded likes from AsyncStorage', {
                userId,
                version: parsedCache.version,
                count: Object.keys(parsedCache.data || {}).length,
                age: Math.round((Date.now() - parsedCache.timestamp) / 1000) + 's',
              });
            }
            setLikeState(parsedCache.data || {});
          } else {
            // Cache is expired or wrong version, clear it
            if (__DEV__) {
              console.log('📦 LikeContext: Invalidating cache', { 
                userId,
                reason: parsedCache.version !== CACHE_VERSION ? 'version mismatch' : 'expired',
                oldVersion: parsedCache.version,
                currentVersion: CACHE_VERSION,
              });
            }
            await AsyncStorage.removeItem(cacheKey);
          }
        }
      } catch (error) {
        if (__DEV__) {
          console.warn('Failed to load cached likes:', error);
        }
      }
    };
    
    // Get current user from Redux
    const { store } = require('../store/store');
    const state = store.getState();
    const currentUserId = state.auth.user?.id || null;
    
    // Load cache for current user
    loadCachedLikes(currentUserId);
    previousUserIdRef.current = currentUserId;
    
    // Monitor network status
    const netInfoUnsubscribe = NetInfo.addEventListener((state) => {
      isOnlineRef.current = state.isConnected ?? false;
    });
    
    // ENHANCEMENT: Monitor app state for foreground refresh
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (appStateRef.current.match(/inactive|background/) && nextAppState === 'active') {
        // App came to foreground
        if (__DEV__) {
          console.log('🔄 LikeContext: App came to foreground, cache still valid (will refresh on next interaction)');
        }
        // Note: We don't clear cache here, we let TTL handle it
        // This way, users see cached data immediately, then it refreshes naturally
      }
      appStateRef.current = nextAppState;
    });
    
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      // Cleanup: clear all pending operations
      likeOperationsRef.current.clear();
      pendingReactionChecksRef.current.clear();
      operationQueueRef.current.clear();
      netInfoUnsubscribe();
      appStateSubscription.remove();
    };
  }, []);
  
  // ENHANCEMENT: Save likes to AsyncStorage whenever state changes (user-specific)
  useEffect(() => {
    const saveCacheToStorage = async () => {
      try {
        // Get current user from Redux
        const { store } = require('../store/store');
        const state = store.getState();
        const currentUserId = state.auth.user?.id;
        
        const cacheKey = getCacheStorageKey(currentUserId);
        if (!cacheKey) {
          // No user logged in, don't save
          return;
        }
        
        // Only save if there's actual data
        if (Object.keys(likeState).length > 0) {
          const cacheData = {
            version: CACHE_VERSION, // CRITICAL: Include version for cache invalidation
            data: likeState,
            timestamp: Date.now(),
            userId: currentUserId, // Store userId for verification
          };
          await AsyncStorage.setItem(cacheKey, JSON.stringify(cacheData));
          if (__DEV__) {
            console.log('💾 LikeContext: Saved likes to AsyncStorage', {
              userId: currentUserId,
              count: Object.keys(likeState).length,
            });
          }
        }
      } catch (error) {
        if (__DEV__) {
          console.warn('Failed to save cached likes:', error);
        }
      }
    };
    
    // Debounce saves to avoid too many writes
    const timeoutId = setTimeout(saveCacheToStorage, 1000);
    return () => clearTimeout(timeoutId);
  }, [likeState, getCacheStorageKey]);
  
  // CRITICAL FIX: Handle user logout/login and switch between users
  useEffect(() => {
    // Import store inside useEffect to avoid circular dependency
    const { store } = require('../store/store');
    
    const unsubscribe = store.subscribe(() => {
      const state = store.getState();
      const currentUserId = state.auth.user?.id;
      const isAuthenticated = state.auth.isAuthenticated;
      
      // User logged out - clear memory cache (but keep AsyncStorage for when they log back in)
      if (!isAuthenticated && previousUserIdRef.current) {
        if (__DEV__) {
          console.log('🧹 LikeContext: User logged out, clearing memory cache', {
            previousUser: previousUserIdRef.current,
          });
        }
        setLikeState({});
        likeOperationsRef.current.clear();
        pendingReactionChecksRef.current.clear();
        operationQueueRef.current.clear();
        previousUserIdRef.current = null;
        // NOTE: We DON'T clear AsyncStorage - it will be reloaded when user logs back in
        return;
      }
      
      // Different user logged in - load their cache from AsyncStorage
      if (currentUserId && currentUserId !== previousUserIdRef.current) {
        if (__DEV__) {
          console.log('🔄 LikeContext: User changed, loading new user cache', {
            previousUser: previousUserIdRef.current,
            newUser: currentUserId,
          });
        }
        
        // Clear current state
        setLikeState({});
        likeOperationsRef.current.clear();
        pendingReactionChecksRef.current.clear();
        operationQueueRef.current.clear();
        previousUserIdRef.current = currentUserId;
        
        // CRITICAL FIX: Load the new user's cache from AsyncStorage
        const loadNewUserCache = async () => {
          const cacheKey = getCacheStorageKey(currentUserId);
          if (!cacheKey) return;
          
          try {
            const cached = await AsyncStorage.getItem(cacheKey);
            if (cached) {
              const parsedCache = JSON.parse(cached);
              // Verify userId matches (security check) AND version matches
              if (parsedCache.userId === currentUserId && parsedCache.version === CACHE_VERSION) {
                // Check cache age
                if (parsedCache.timestamp && Date.now() - parsedCache.timestamp < 30 * 60 * 1000) {
                  if (__DEV__) {
                    console.log('📦 LikeContext: Loaded cache for new user', {
                      userId: currentUserId,
                      version: parsedCache.version,
                      count: Object.keys(parsedCache.data || {}).length,
                    });
                  }
                  setLikeState(parsedCache.data || {});
                } else {
                  // Expired cache
                  await AsyncStorage.removeItem(cacheKey);
                }
              } else {
                // Wrong user or version - clear cache
                if (__DEV__) {
                  console.log('🗑️ LikeContext: Clearing cache', {
                    reason: parsedCache.version !== CACHE_VERSION ? 'version mismatch' : 'wrong user',
                    expectedUserId: currentUserId,
                    actualUserId: parsedCache.userId,
                    expectedVersion: CACHE_VERSION,
                    actualVersion: parsedCache.version,
                  });
                }
                await AsyncStorage.removeItem(cacheKey);
              }
            }
          } catch (error) {
            if (__DEV__) {
              console.warn('Failed to load cache for new user:', error);
            }
          }
        };
        
        loadNewUserCache();
      }
    });
    
    return () => {
      unsubscribe();
    };
  }, [getCacheStorageKey]);

  /**
   * Validate mediaId input
   */
  const validateMediaId = (mediaId: string | null | undefined): boolean => {
    return !!mediaId && typeof mediaId === 'string' && mediaId.trim() !== '';
  };

  /**
   * Validate and sanitize like count
   */
  const sanitizeLikeCount = (count: number | null | undefined): number => {
    if (typeof count !== 'number' || isNaN(count) || !isFinite(count)) {
      return 0;
    }
    return Math.max(0, Math.floor(count)); // Ensure non-negative integer
  };

  /**
   * Cleanup old cache entries to prevent memory leaks
   * CRITICAL FIX #5: Don't cleanup items with active operations
   */
  const cleanupOldCache = useCallback(() => {
    setLikeState((prev) => {
      const now = Date.now();
      const entries = Object.entries(prev);
      
      // CRITICAL FIX: Don't cleanup items with active operations
      const filtered = entries.filter(([mediaId, state]) => {
        // Keep if operation in progress
        if (likeOperationsRef.current.has(mediaId)) {
          return true;
        }
        
        // Keep if loading (pending operation)
        if (state.isLoading) {
          return true;
        }
        
        // Keep if recently updated (within TTL)
        // Use longer TTL for user's own like state
        const ttl = state.isLiked ? finalConfig.likeStateCacheTTL : finalConfig.ttl;
        if (now - state.lastUpdated < ttl) {
          return true;
        }
        
        return false;
      });
      
      // If cache still too large after filtering, keep most recent
      if (filtered.length > finalConfig.maxSize) {
        const sorted = filtered.sort((a, b) => b[1].lastUpdated - a[1].lastUpdated);
        return Object.fromEntries(sorted.slice(0, finalConfig.maxSize));
      }
      
      return Object.fromEntries(filtered);
    });
  }, [finalConfig]);

  /**
   * Get like state for a media item
   */
  const getLikeState = useCallback((mediaId: string): MediaLikeState | null => {
    if (!validateMediaId(mediaId)) {
      return null;
    }
    return likeState[mediaId] || null;
  }, [likeState]);

  /**
   * Check if media is liked
   */
  const isLiked = useCallback((mediaId: string): boolean => {
    if (!validateMediaId(mediaId)) {
      return false;
    }
    return likeState[mediaId]?.isLiked || false;
  }, [likeState]);

  /**
   * Get like count for media
   */
  const getLikeCount = useCallback((mediaId: string): number => {
    if (!validateMediaId(mediaId)) {
      return 0;
    }
    return likeState[mediaId]?.likeCount || 0;
  }, [likeState]);

  /**
   * Initialize like state for a media item
   * Fetches user's reaction status from API
   * 
   * CRITICAL FIX #1: Check cache synchronously BEFORE setState
   */
  const initializeLikeState = useCallback(async (mediaId: string, initialCount: number) => {
    // CRITICAL FIX: Validate input
    if (!validateMediaId(mediaId)) {
      if (__DEV__) {
        console.warn('initializeLikeState: Invalid mediaId provided', mediaId);
      }
      return;
    }

    const sanitizedCount = sanitizeLikeCount(initialCount);

    // CRITICAL FIX #1: Check cache synchronously (not via setState)
    const existing = likeState[mediaId];
    if (existing && Date.now() - existing.lastUpdated < finalConfig.ttl) {
      return; // Use cached state
    }

    // Prevent duplicate API calls
    if (pendingReactionChecksRef.current.has(mediaId)) {
      return;
    }

    pendingReactionChecksRef.current.add(mediaId);

    try {
      const userReaction = await getUserReaction(mediaId);
      
      // CRITICAL FIX: Check if still mounted before updating state
      if (!isMountedRef.current || abortControllerRef.current?.signal.aborted) {
        return;
      }
      
      // CRITICAL FIX: Use functional state update to avoid stale closure
      setLikeState((prev) => {
        // Double-check cache wasn't updated by another operation
        const existing = prev[mediaId];
        if (existing && Date.now() - existing.lastUpdated < finalConfig.ttl) {
          return prev; // Don't overwrite fresh cache
        }
        
        return {
          ...prev,
          [mediaId]: {
            isLiked: userReaction === 'like',
            likeCount: sanitizedCount,
            isLoading: false,
            lastUpdated: Date.now(),
          },
        };
      });
    } catch (error) {
      // CRITICAL FIX: Check if still mounted before updating state
      if (!isMountedRef.current || abortControllerRef.current?.signal.aborted) {
        return;
      }
      
      // On error, initialize with default state (not liked)
      setLikeState((prev) => ({
        ...prev,
        [mediaId]: {
          isLiked: false,
          likeCount: sanitizedCount,
          isLoading: false,
          lastUpdated: Date.now(),
        },
      }));
      
      if (__DEV__) {
        console.log('Could not fetch user reaction for media:', mediaId, error);
      }
    } finally {
      pendingReactionChecksRef.current.delete(mediaId);
    }
  }, [likeState, finalConfig.ttl]); // CRITICAL FIX: Include likeState in deps for cache check

  /**
   * Batch initialize like states (for performance)
   * CRITICAL FIX #4: Check abort signal
   */
  const batchInitializeLikeStates = useCallback(async (
    mediaItems: Array<{ id: string; likeCount: number }>
  ) => {
    if (!Array.isArray(mediaItems) || mediaItems.length === 0) {
      return;
    }

    // CRITICAL FIX: Filter and validate items
    const validItems = mediaItems
      .filter((item) => validateMediaId(item.id))
      .map((item) => ({
        id: item.id,
        likeCount: sanitizeLikeCount(item.likeCount),
      }));

    if (validItems.length === 0) {
      return;
    }

    // CRITICAL FIX #1: Check cache synchronously
    const itemsToCheck = validItems.filter((item) => {
      const existing = likeState[item.id];
      return !existing || Date.now() - existing.lastUpdated >= finalConfig.ttl;
    });

    if (itemsToCheck.length === 0) {
      return;
    }

    // Initialize all items in parallel (but limit concurrency)
    for (let i = 0; i < itemsToCheck.length; i += finalConfig.batchSize) {
      // CRITICAL FIX #4: Check abort signal
      if (abortControllerRef.current?.signal.aborted || !isMountedRef.current) {
        break; // Stop processing if unmounted
      }
      
      const batch = itemsToCheck.slice(i, i + finalConfig.batchSize);
      
      // CRITICAL FIX: Use Promise.allSettled to handle errors per item
      await Promise.allSettled(
        batch.map((item) => {
          if (abortControllerRef.current?.signal.aborted || !isMountedRef.current) {
            return Promise.resolve();
          }
          return initializeLikeState(item.id, item.likeCount);
        })
      );
    }
  }, [likeState, finalConfig, initializeLikeState]);

  /**
   * Toggle like/unlike for a media item
   * Uses optimistic updates with automatic rollback on error
   * 
   * CRITICAL FIX #2: Store rollback data in state itself
   * CRITICAL FIX #3: Queue operations for better UX
   * CRITICAL FIX #7: Add retry logic with exponential backoff
   * CRITICAL FIX #9: Add timeout for API calls
   */
  const toggleLike = useCallback(async (
    mediaId: string, 
    currentCount?: number,
    retryCount: number = finalConfig.retryAttempts
  ): Promise<void> => {
    // CRITICAL FIX: Validate input
    if (!validateMediaId(mediaId)) {
      if (__DEV__) {
        console.warn('toggleLike: Invalid mediaId provided', mediaId);
      }
      throw new Error('Invalid mediaId provided');
    }

    // CRITICAL FIX #14: Check network status
    if (!isOnlineRef.current) {
      throw new Error('Cannot like while offline. Please check your connection.');
    }

    // CRITICAL FIX #3: Queue operations - return existing promise if operation in progress
    if (operationQueueRef.current.has(mediaId)) {
      if (__DEV__) {
        console.log('toggleLike: Operation already in progress, returning existing promise', mediaId);
      }
      return operationQueueRef.current.get(mediaId)!;
    }

    // CRITICAL FIX: Prevent concurrent like operations on same media
    if (likeOperationsRef.current.has(mediaId)) {
      if (__DEV__) {
        console.log('toggleLike: Operation already in progress for', mediaId);
      }
      // Return existing promise if available
      if (operationQueueRef.current.has(mediaId)) {
        return operationQueueRef.current.get(mediaId)!;
      }
      throw new Error('Like operation already in progress');
    }

    likeOperationsRef.current.add(mediaId);

    // Create operation promise
    const operation = (async (): Promise<void> => {
      try {
        // CRITICAL FIX #2: Store rollback data in state itself (not in closure)
        let rollbackData: { isLiked: boolean; likeCount: number } | undefined;
        
        setLikeState((prev) => {
          const currentState = prev[mediaId];
          const previousIsLiked = currentState?.isLiked || false;
          const previousCount = currentCount !== undefined 
            ? sanitizeLikeCount(currentCount) 
            : (currentState?.likeCount || 0);
          
          // Store rollback data in state
          rollbackData = { isLiked: previousIsLiked, likeCount: previousCount };
          
          // Optimistic update
          const optimisticIsLiked = !previousIsLiked;
          const optimisticCount = optimisticIsLiked 
            ? previousCount + 1 
            : Math.max(0, previousCount - 1);

          return {
            ...prev,
            [mediaId]: {
              isLiked: optimisticIsLiked,
              likeCount: optimisticCount,
              isLoading: true,
              lastUpdated: Date.now(),
              _rollback: rollbackData, // Store rollback data in state
            },
          };
        });

        try {
          // CRITICAL FIX #9: Add timeout for API calls
          const responsePromise = likeMedia(mediaId);
          const timeoutPromise = new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('Like operation timed out')), finalConfig.operationTimeout)
          );

          const response = await Promise.race([responsePromise, timeoutPromise]);
          
          // CRITICAL FIX: Check if still mounted before updating state
          if (!isMountedRef.current || abortControllerRef.current?.signal.aborted) {
            return;
          }
          
          // CRITICAL FIX #13: Validate response structure with type guard
          if (!isValidLikeResponse(response)) {
            throw new Error('Invalid response structure from likeMedia API');
          }
          
          const newIsLiked = response.reaction?.reactionType === 'like';
          const newCount = sanitizeLikeCount(response.counts.likes);

          // CRITICAL FIX: Use functional state update to ensure we update correct state
          setLikeState((prev) => {
            // CRITICAL FIX: Verify mediaId still exists in state (prevent updates to wrong media)
            if (!prev[mediaId]) {
              // Media was removed from cache, create new entry
              return {
                ...prev,
                [mediaId]: {
                  isLiked: newIsLiked,
                  likeCount: newCount,
                  isLoading: false,
                  lastUpdated: Date.now(),
                },
              };
            }
            
            // Remove rollback data on success
            const { _rollback, ...stateWithoutRollback } = prev[mediaId];
            
            return {
              ...prev,
              [mediaId]: {
                ...stateWithoutRollback,
                isLiked: newIsLiked,
                likeCount: newCount,
                isLoading: false,
                lastUpdated: Date.now(),
              },
            };
          });
        } catch (error) {
          // CRITICAL FIX #7: Retry logic for network errors
          if (retryCount > 0 && isNetworkError(error)) {
            if (__DEV__) {
              console.log(`Retrying like operation for ${mediaId}, attempts remaining: ${retryCount}`);
            }
            
            // Exponential backoff
            const delay = 1000 * (finalConfig.retryAttempts - retryCount + 1);
            await new Promise(resolve => setTimeout(resolve, delay));
            
            // Retry
            return toggleLike(mediaId, currentCount, retryCount - 1);
          }
          
          // CRITICAL FIX: Check if still mounted before updating state
          if (!isMountedRef.current || abortControllerRef.current?.signal.aborted) {
            return;
          }
          
          // CRITICAL FIX #2: Rollback using data from state (not closure)
          setLikeState((prev) => {
            const state = prev[mediaId];
            if (!state) {
              return prev; // Media was removed, nothing to rollback
            }
            
            // Use rollback data from state
            const rollback = state._rollback || rollbackData;
            if (!rollback) {
              return prev; // No rollback data available
            }
            
            return {
              ...prev,
              [mediaId]: {
                isLiked: rollback.isLiked,
                likeCount: rollback.likeCount,
                isLoading: false,
                lastUpdated: Date.now(),
              },
            };
          });

          if (__DEV__) {
            console.error('Failed to like media:', mediaId, error);
          }
          
          // CRITICAL FIX #6: Wrap error with context
          const errorMessage = error instanceof Error ? error.message : String(error);
          throw new Error(`Failed to toggle like for media ${mediaId}: ${errorMessage}`, {
            cause: error
          });
        }
      } finally {
        // CRITICAL FIX: Always clean up operation tracking, even on error
        likeOperationsRef.current.delete(mediaId);
        operationQueueRef.current.delete(mediaId);
      }
    })();

    // Store operation in queue
    operationQueueRef.current.set(mediaId, operation);
    
    return operation;
  }, [likeState, finalConfig]); // CRITICAL FIX: Include likeState for cache check

  /**
   * Update like state (used when like happens in another component or from server)
   * This ensures all components stay in sync
   */
  const updateLikeState = useCallback((
    mediaId: string,
    isLiked: boolean,
    likeCount: number
  ) => {
    // CRITICAL FIX: Validate inputs
    if (!validateMediaId(mediaId)) {
      if (__DEV__) {
        console.warn('updateLikeState: Invalid mediaId provided', mediaId);
      }
      return;
    }

    if (typeof isLiked !== 'boolean') {
      if (__DEV__) {
        console.warn('updateLikeState: Invalid isLiked value', isLiked);
      }
      return;
    }

    const sanitizedCount = sanitizeLikeCount(likeCount);

    // CRITICAL FIX: Check if still mounted
    if (!isMountedRef.current) {
      return;
    }

    setLikeState((prev) => ({
      ...prev,
      [mediaId]: {
        isLiked,
        likeCount: sanitizedCount,
        isLoading: false,
        lastUpdated: Date.now(),
      },
    }));
  }, []);

  /**
   * Clear like state for a media item (cleanup)
   */
  const clearLikeState = useCallback((mediaId: string) => {
    if (!validateMediaId(mediaId)) {
      return;
    }

    setLikeState((prev) => {
      const { [mediaId]: _, ...rest } = prev;
      return rest;
    });
  }, []);

  /**
   * Clear all like states (cleanup)
   */
  const clearAllLikeStates = useCallback(() => {
    setLikeState({});
    likeOperationsRef.current.clear();
    pendingReactionChecksRef.current.clear();
    operationQueueRef.current.clear();
  }, []);

  // CRITICAL FIX #17: Periodic cache cleanup - only when cache is large
  useEffect(() => {
    const cleanupInterval = setInterval(() => {
      if (isMountedRef.current) {
        // Only cleanup if cache is large (80% of max size)
        if (Object.keys(likeState).length > finalConfig.maxSize * 0.8) {
          cleanupOldCache();
        }
      }
    }, 60000); // Cleanup every minute

    return () => {
      clearInterval(cleanupInterval);
    };
  }, [likeState, finalConfig.maxSize, cleanupOldCache]);

  // CRITICAL FIX #18: Include likeState in context value to trigger re-renders
  // When likeState changes, the context value changes, triggering re-renders in all consumers
  const value = useMemo<LikeContextValue>(() => ({
    getLikeState,
    isLiked,
    getLikeCount,
    toggleLike,
    initializeLikeState,
    updateLikeState,
    batchInitializeLikeStates,
    clearLikeState,
    clearAllLikeStates,
    _likeState: likeState, // CRITICAL: Include state to trigger re-renders
  }), [
    getLikeState,
    isLiked,
    getLikeCount,
    toggleLike,
    initializeLikeState,
    updateLikeState,
    batchInitializeLikeStates,
    clearLikeState,
    clearAllLikeStates,
    likeState, // CRITICAL: Re-create value when likeState changes
  ]);

  return (
    <LikeContext.Provider value={value}>
      {children}
    </LikeContext.Provider>
  );
};

/**
 * Hook to use like context
 */
export const useLikeContext = (): LikeContextValue => {
  const context = useContext(LikeContext);
  if (!context) {
    throw new Error('useLikeContext must be used within LikeProvider');
  }
  return context;
};
