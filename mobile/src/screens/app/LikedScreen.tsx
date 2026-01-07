import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaContent } from '../../types/media.types';
import { getLikedMedia } from '../../services/api/reactionService';
import MediaCard from '../../components/media/MediaCard';
import { ScrollProvider } from '../../contexts/ScrollContext';
import { colors, spacing, typography } from '../../utils/theme';

type AppStackParamList = {
  ProfileMain: undefined;
  MediaSwiper: {
    mediaItems: MediaContent[];
    initialIndex: number;
    context: 'gallery' | 'favorites' | 'collection' | 'search' | 'liked';
  };
};

type LikedScreenNavigationProp = StackNavigationProp<AppStackParamList, 'ProfileMain'>;

/**
 * Liked Images Screen - Shows all media that user has liked
 * Similar to Favorites but specifically for liked content
 * 
 * CRITICAL FIXES (v2):
 * - Component unmount protection
 * - Race condition prevention
 * - Invalid data handling
 * - Navigation safety
 * - Memory leak prevention
 * - Network failure recovery
 * - Pagination edge cases
 * - Transform error handling
 */
const LikedScreen: React.FC = () => {
  const navigation = useNavigation<LikedScreenNavigationProp>();
  const insets = useSafeAreaInsets();
  
  const [likedMedia, setLikedMedia] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const numColumns = 2;

  // CRITICAL FIX: Track component mount state to prevent state updates after unmount
  const isMountedRef = useRef(true);
  
  // CRITICAL FIX: Use ref to track loading state to prevent race conditions
  const isLoadingRef = useRef(false);
  
  // CRITICAL FIX: Track navigation object to prevent stale closures
  const navigationRef = useRef(navigation);
  
  // CRITICAL FIX: Track and cleanup timeouts to prevent memory leaks
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // CRITICAL FIX: Track abort controller for request cancellation
  const abortControllerRef = useRef<AbortController | null>(null);
  
  useEffect(() => {
    isMountedRef.current = true;
    navigationRef.current = navigation;
    
    return () => {
      isMountedRef.current = false;
      // Cleanup: cancel pending requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      // Cleanup: clear timeouts
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [navigation]);
  
  /**
   * Validate and sanitize media items
   * CRITICAL FIX: Filter out invalid items to prevent crashes
   */
  const validateMediaItems = useCallback((items: any[]): MediaContent[] => {
    if (!Array.isArray(items)) {
      return [];
    }
    
    return items
      .filter((item) => {
        // CRITICAL FIX: Validate required fields
        if (!item || typeof item !== 'object') {
          if (__DEV__) {
            console.warn('Invalid media item (not an object):', item);
          }
          return false;
        }
        
        // CRITICAL FIX: Must have id
        if (!item.id || typeof item.id !== 'string') {
          if (__DEV__) {
            console.warn('Invalid media item (missing or invalid id):', item);
          }
          return false;
        }
        
        return true;
      })
      .map((item) => item as MediaContent);
  }, []);
  
  const fetchLikedMedia = useCallback(async (page: number = 1, isRefresh: boolean = false) => {
    // CRITICAL FIX: Check if component is still mounted
    if (!isMountedRef.current) {
      return;
    }
    
    // CRITICAL FIX: Prevent concurrent requests using ref (more reliable than state)
    if (isLoadingRef.current && !isRefresh) {
      if (__DEV__) {
        console.log('fetchLikedMedia: Request already in progress, skipping');
      }
      return;
    }
    
    // CRITICAL FIX: Validate page number
    if (typeof page !== 'number' || page < 1 || !isFinite(page)) {
      if (__DEV__) {
        console.warn('fetchLikedMedia: Invalid page number', page);
      }
      return;
    }
    
    isLoadingRef.current = true;
    const requestedPage = page; // Capture page to verify response matches request
    
    // CRITICAL FIX: Create new abort controller for this request
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    
    try {
      // CRITICAL FIX: Only update state if component is mounted
      if (!isMountedRef.current) return;
      
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
        setCurrentPage(1);
      } else if (page === 1) {
        setLoading(true);
      }

      const response = await getLikedMedia({ 
        page, 
        limit: 20, 
        sortBy: 'created_at', 
        sortOrder: 'DESC' 
      });
      
      // CRITICAL FIX: Check if request was aborted or component unmounted
      if (abortController.signal.aborted || !isMountedRef.current) {
        return;
      }
      
      // CRITICAL FIX: Verify response matches requested page to prevent race conditions
      const responsePage = response.pagination?.page || page;
      if (responsePage !== requestedPage) {
        // Response is for different page - ignore it
        if (__DEV__) {
          console.warn('fetchLikedMedia: Response page mismatch', {
            requested: requestedPage,
            received: responsePage,
          });
        }
        return;
      }
      
      // CRITICAL FIX: Validate response structure
      if (!response || typeof response !== 'object') {
        throw new Error('Invalid response format from liked media API');
      }
      
      if (!response.media) {
        throw new Error('Media array is missing in response');
      }
      
      // CRITICAL FIX: Validate and sanitize media items
      const validMedia = validateMediaItems(response.media);
      
      if (__DEV__ && validMedia.length !== response.media.length) {
        console.warn('fetchLikedMedia: Filtered out invalid media items', {
          original: response.media.length,
          valid: validMedia.length,
        });
      }
      
      // CRITICAL FIX: Only update state if component is mounted
      if (!isMountedRef.current) return;
      
      if (isRefresh || page === 1) {
        setLikedMedia(validMedia);
      } else {
        // CRITICAL FIX: Prevent duplicates by checking if items already exist
        setLikedMedia((prev) => {
          const existingIds = new Set(prev.map(item => item.id));
          const newItems = validMedia.filter(item => !existingIds.has(item.id));
          return [...prev, ...newItems];
        });
      }
      
      // CRITICAL FIX: Validate pagination data
      const totalPages = response.pagination?.totalPages;
      if (typeof totalPages === 'number' && totalPages >= 0) {
        setCurrentPage(responsePage);
        setHasMore(responsePage < totalPages);
      } else {
        // Invalid pagination - assume no more pages
        setCurrentPage(responsePage);
        setHasMore(false);
        if (__DEV__) {
          console.warn('fetchLikedMedia: Invalid pagination data', response.pagination);
        }
      }
    } catch (err: any) {
      // CRITICAL FIX: Check if request was aborted (don't show error for aborted requests)
      if (abortController.signal.aborted || !isMountedRef.current) {
        return;
      }
      
      // CRITICAL FIX: Don't show error for network cancellation
      if (err.name === 'AbortError' || err.message?.includes('aborted')) {
        return;
      }
      
      // CRITICAL FIX: Better error handling - show user-friendly message
      const errorMessage = err.response?.status === 500 
        ? 'Server error. Please try again later.'
        : err.response?.status === 404
        ? 'Liked media endpoint not found. Please contact support.'
        : err.response?.status === 401
        ? 'Please log in to view liked images.'
        : err.response?.status === 403
        ? 'You do not have permission to view liked images.'
        : err.message || 'Failed to load liked media. Please try again.';
      
      // CRITICAL FIX: Only update state if component is mounted
      if (isMountedRef.current) {
        setError(errorMessage);
      }
      
      if (__DEV__) {
        console.error('Error loading liked media:', {
          error: err,
          status: err.response?.status,
          message: err.message,
          url: err.config?.url,
          stack: err.stack,
        });
      }
      
      // CRITICAL FIX: On error, only clear media if it was initial load (page 1)
      // Keep existing media if it was a pagination request (better UX)
      if (isMountedRef.current) {
        if (isRefresh || page === 1) {
          setLikedMedia([]);
          setHasMore(false);
        }
      }
    } finally {
      // CRITICAL FIX: Only update state if component is mounted
      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
      isLoadingRef.current = false;
      
      // CRITICAL FIX: Clear abort controller if this was the active request
      if (abortControllerRef.current === abortController) {
        abortControllerRef.current = null;
      }
    }
  }, [validateMediaItems]);

  const handleRefresh = useCallback(() => {
    // CRITICAL FIX: Cancel any pending requests before refresh
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    
    fetchLikedMedia(1, true);
  }, [fetchLikedMedia]);

  const handleLoadMore = useCallback(() => {
    // CRITICAL FIX: Use ref to check loading state to prevent stale closure
    if (!isLoadingRef.current && hasMore && isMountedRef.current) {
      fetchLikedMedia(currentPage + 1, false);
    }
  }, [hasMore, currentPage, fetchLikedMedia]);

  // CRITICAL FIX: Only fetch on mount, not on every render
  useEffect(() => {
    if (isMountedRef.current) {
      fetchLikedMedia(1, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Intentionally empty - only run on mount

  // CRITICAL FIX: Reload when screen comes into focus (similar to Favorites)
  // This ensures unliked images are removed from the list
  useFocusEffect(
    useCallback(() => {
      // CRITICAL FIX: Refresh when screen comes into focus to sync with like changes
      // This handles the case where user unlikes an item in MediaSwiper and returns here
      if (!isLoadingRef.current && isMountedRef.current) {
        if (__DEV__) {
          console.log('LikedScreen: Refreshing on focus to sync with like changes');
        }
        fetchLikedMedia(1, true);
      }
    }, [fetchLikedMedia])
  );

  const handleMediaPress = useCallback((item: MediaContent) => {
    // CRITICAL FIX: Validate item before navigation
    if (!item || !item.id) {
      if (__DEV__) {
        console.warn('handleMediaPress: Invalid item', item);
      }
      return;
    }
    
    // CRITICAL FIX: Check if component is mounted and navigation is available
    if (!isMountedRef.current || !navigationRef.current) {
      return;
    }
    
    try {
      const index = likedMedia.findIndex((m) => m.id === item.id);
      if (index >= 0) {
        // CRITICAL FIX: Validate navigation params
        const mediaItems = likedMedia.filter(m => m && m.id); // Filter out any invalid items
        if (mediaItems.length === 0) {
          if (__DEV__) {
            console.warn('handleMediaPress: No valid media items to navigate');
          }
          return;
        }
        
        navigationRef.current.navigate('MediaSwiper', {
          mediaItems,
          initialIndex: Math.max(0, Math.min(index, mediaItems.length - 1)), // Ensure valid index
          context: 'liked',
        });
      }
    } catch (navError) {
      // CRITICAL FIX: Handle navigation errors gracefully
      if (__DEV__) {
        console.error('Navigation error:', navError);
      }
    }
  }, [likedMedia]);

  const handleLikeUpdate = useCallback((mediaId: string, isLiked: boolean) => {
    // CRITICAL FIX: Validate inputs
    if (!mediaId || typeof mediaId !== 'string') {
      if (__DEV__) {
        console.warn('handleLikeUpdate: Invalid mediaId', mediaId);
      }
      return;
    }
    
    // CRITICAL FIX: Check if component is mounted
    if (!isMountedRef.current) {
      return;
    }
    
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    // If unliked, remove from list immediately (optimistic update)
    if (!isLiked) {
      setLikedMedia((prev) => prev.filter((item) => item && item.id !== mediaId));
      
      // CRITICAL FIX: Refresh in background to ensure consistency
      timeoutRef.current = setTimeout(() => {
        if (isMountedRef.current && !isLoadingRef.current) {
          handleRefresh();
        }
        timeoutRef.current = null;
      }, 500);
    }
  }, [handleRefresh]);

  const renderItem = useCallback(
    ({ item, index }: { item: MediaContent; index: number }) => {
      // CRITICAL FIX: Validate item before rendering
      if (!item || !item.id) {
        if (__DEV__) {
          console.warn('renderItem: Invalid item at index', index, item);
        }
        return null;
      }
      
      return (
        <MediaCard 
          media={item} 
          onPress={handleMediaPress}
          onLikeUpdate={handleLikeUpdate}
        />
      );
    },
    [handleMediaPress, handleLikeUpdate]
  );

  // CRITICAL FIX: Safe key extractor with fallback
  const keyExtractor = useCallback((item: MediaContent, index: number) => {
    return item?.id || `liked-media-${index}`;
  }, []);

  const renderFooter = () => {
    // CRITICAL FIX: Only show footer when loading more (not initial load)
    if (!loading || likedMedia.length === 0) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  };

  const renderEmpty = () => {
    // CRITICAL FIX: Don't show empty state while loading initial data
    if (loading && likedMedia.length === 0) return null;
    
    // CRITICAL FIX: Show error message in empty state if there's an error
    if (error && likedMedia.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>⚠️</Text>
          <Text style={styles.emptyTitle}>Unable to Load Liked Images</Text>
          <Text style={styles.emptyText}>
            {error}
          </Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={handleRefresh}
            disabled={loading || refreshing}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>❤️</Text>
        <Text style={styles.emptyTitle}>No Liked Images Yet</Text>
        <Text style={styles.emptyText}>
          Double tap on any image to like it{'\n'}
          Your liked images will appear here
        </Text>
      </View>
    );
  };

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
      <TouchableOpacity 
        style={styles.backButton}
        onPress={() => {
          // CRITICAL FIX: Safe navigation
          try {
            if (navigationRef.current?.canGoBack()) {
              navigationRef.current.goBack();
            }
          } catch (navError) {
            if (__DEV__) {
              console.error('Navigation error:', navError);
            }
          }
        }}
      >
        <Text style={styles.backButtonText}>←</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Liked Images</Text>
      <View style={styles.headerRight} />
    </View>
  );

  // CRITICAL FIX: Show loading state with header
  if (loading && likedMedia.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        {renderHeader()}
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading liked images...</Text>
      </View>
    );
  }

  return (
    <ScrollProvider>
      <View style={styles.container}>
        {renderHeader()}
        <FlatList
          data={likedMedia}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.row : undefined}
          contentContainerStyle={[
            styles.list,
            likedMedia.length === 0 && styles.listEmpty
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          onEndReached={hasMore && !loading ? handleLoadMore : undefined}
          onEndReachedThreshold={0.5}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true} // CRITICAL FIX: Performance optimization for large lists
          maxToRenderPerBatch={10} // CRITICAL FIX: Limit initial render
          windowSize={10} // CRITICAL FIX: Limit window size
          initialNumToRender={10} // CRITICAL FIX: Limit initial render
        />
      </View>
    </ScrollProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    fontSize: 28,
    color: colors.text,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.text,
    fontWeight: '600',
  },
  headerRight: {
    width: 40,
  },
  list: {
    padding: spacing.lg,
  },
  listEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: {
    justifyContent: 'space-between',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  emptyIcon: {
    fontSize: 80,
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.lg,
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
    marginBottom: spacing.lg,
    padding: spacing.lg,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 8,
  },
  retryButtonText: {
    ...typography.body,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});

export default LikedScreen;
