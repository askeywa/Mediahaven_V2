import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MediaContent } from '../../types/media.types';
import { getAllMedia } from '../../services/api/mediaService';
import MediaCard from '../../components/media/MediaCard';
import { colors, spacing, typography } from '../../utils/theme';
import {
  calculateVisibleItems,
  ScrollTracker,
  getItemLayout,
} from '../../utils/galleryPerformance';
import { useWindowedMedia } from '../../hooks/useWindowedMedia';
import { ScrollProvider, useScrollContext } from '../../contexts/ScrollContext';

type AppStackParamList = {
  HomeMain: undefined;
  MediaDetail: { mediaId: string };
  MediaSwiper: {
    mediaItems: MediaContent[];
    initialIndex: number;
    context: 'gallery' | 'favorites' | 'collection' | 'search';
  };
};

type HomeScreenNavigationProp = StackNavigationProp<AppStackParamList, 'HomeMain'>;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // PHASE 2: Performance optimizations
  const scrollTrackerRef = useRef(new ScrollTracker());
  const numColumns = 2;
  
  // Calculate visible items at runtime
  const visibleItems = useMemo(() => calculateVisibleItems(undefined, numColumns), []);
  
  // Calculate memory window size (3× visible count)
  const memoryWindowSize = useMemo(() => visibleItems.visibleCount * 3, [visibleItems.visibleCount]);
  
  // PHASE 2: Use windowed media hook to prevent unbounded memory growth
  const {
    items: media,
    currentPage,
    hasMore,
    addItems: addWindowedItems,
    getAllItemsForNavigation,
    reset: resetWindow,
  } = useWindowedMedia({
    windowSize: memoryWindowSize * 2, // Keep 2× memory window for buffer
    pageSize: 20,
  });
  
  // Get item layout for FlatList optimization
  const itemLayout = useMemo(
    () => getItemLayout(visibleItems.cardHeight, spacing.md, numColumns),
    [visibleItems.cardHeight, numColumns]
  );

  useEffect(() => {
    loadMedia();
  }, []);

  const loadMedia = async (pageNum: number = 1, refresh: boolean = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
        resetWindow();
      } else if (pageNum === 1) {
        setLoading(true);
      }

      setError(null);

      const response = await getAllMedia({
        page: pageNum,
        limit: 20,
        sortBy: 'upload_date',
        sortOrder: 'DESC',
      });

      // PHASE 2: Use windowed media management
      addWindowedItems(response, pageNum, refresh);
    } catch (err: any) {
      console.error('Failed to load media:', err);
      setError(err.message || 'Failed to load media');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    loadMedia(1, true);
  };

  const handleLoadMore = () => {
    if (!loading && hasMore) {
      loadMedia(currentPage + 1);
    }
  };


  // PHASE 2 & 3: Handle scroll events for velocity tracking and quality adaptation
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      const metrics = scrollTrackerRef.current.updateScrollPosition(scrollY);
      
      // Log scroll metrics in dev mode
      if (__DEV__ && metrics.isFastScrolling) {
        console.log('🚀 Fast scrolling detected:', {
          velocity: metrics.velocity.toFixed(0),
          direction: metrics.direction,
        });
      }
    },
    []
  );

  const handleMediaPress = (item: MediaContent) => {
    // Find index of tapped item in media array
    const allItems = getAllItemsForNavigation();
    const index = allItems.findIndex((m) => m.id === item.id);
    
    if (index >= 0) {
      // Navigate to MediaSwiper with windowed items
      // Note: For full gallery navigation, might need to load more items
      navigation.navigate('MediaSwiper', {
        mediaItems: allItems,
        initialIndex: index,
        context: 'gallery',
      });
    } else {
      // Fallback: If item not found, use MediaDetail (legacy)
      navigation.navigate('MediaDetail', { mediaId: item.id });
    }
  };

  const renderFooter = () => {
    if (!loading || currentPage === 1) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  };

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          {error || 'No media found'}
        </Text>
      </View>
    );
  };

  if (loading && currentPage === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading media...</Text>
      </View>
    );
  }

  // PHASE 3: Wrap with ScrollProvider to provide scroll state to MediaCard components
  return (
    <ScrollProvider>
      <HomeScreenContent
        media={media}
        loading={loading}
        refreshing={refreshing}
        error={error}
        hasMore={hasMore} // Passed to component for load more logic
        currentPage={currentPage}
        visibleItems={visibleItems}
        numColumns={numColumns}
        itemLayout={itemLayout}
        handleRefresh={handleRefresh}
        handleLoadMore={handleLoadMore}
        handleScroll={handleScroll}
        handleMediaPress={handleMediaPress}
        renderFooter={renderFooter}
        renderEmpty={renderEmpty}
        scrollTrackerRef={scrollTrackerRef}
      />
    </ScrollProvider>
  );
};

// Internal component that uses ScrollContext
const HomeScreenContent: React.FC<{
  media: MediaContent[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  hasMore: boolean; // used in onEndReached logic
  currentPage: number;
  visibleItems: any;
  numColumns: number;
  itemLayout: any;
  handleRefresh: () => void;
  handleLoadMore: () => void;
  handleScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  handleMediaPress: (item: MediaContent) => void;
  renderFooter: () => React.ReactElement | null;
  renderEmpty: () => React.ReactElement | null;
  scrollTrackerRef: React.MutableRefObject<ScrollTracker>;
}> = ({
  media,
  loading,
  refreshing,
  error,
  hasMore,
  currentPage,
  visibleItems,
  numColumns,
  itemLayout,
  handleRefresh,
  handleLoadMore,
  handleScroll,
  handleMediaPress,
  renderFooter,
  renderEmpty,
  scrollTrackerRef,
}) => {
  // PHASE 3: Get scroll context to update metrics
  const { updateScrollMetrics } = useScrollContext();

  // PHASE 2 & 3: Handle scroll events with context update
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      const metrics = scrollTrackerRef.current.updateScrollPosition(scrollY);
      
      // PHASE 3: Update scroll context for child components
      updateScrollMetrics(metrics);
      
      // Call original handler
      handleScroll(event);
    },
    [updateScrollMetrics, handleScroll, scrollTrackerRef]
  );

  // Handle like updates from MediaCard
  const handleLikeUpdate = useCallback((mediaId: string, isLiked: boolean, newCount: number) => {
    // Update the media array with new like status (optional - LikeContext handles display)
    // This keeps the local array in sync for consistency
    if (__DEV__) {
      console.log('HomeScreen: Like updated', { mediaId, isLiked, newCount });
    }
  }, []);

  const renderItem = ({ item }: { item: MediaContent }) => (
    <MediaCard 
      media={item} 
      onPress={handleMediaPress}
      onLikeUpdate={handleLikeUpdate}
    />
  );
  
  // Display loading state if no data yet
  if (loading && media.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  
  // Display error state if exists
  if (error && media.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Media Haven</Text>
        <Text style={styles.headerSubtitle}>Discover amazing content</Text>
        {currentPage > 1 && <Text style={styles.headerSubtitle}>Page {currentPage}</Text>}
      </View>

      <FlatList
        data={media}
        renderItem={renderItem}
        keyExtractor={(item, index) => item.id || `media-${index}`}
        numColumns={numColumns}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[colors.primary]}
          />
        }
        onEndReached={hasMore ? handleLoadMore : undefined}
        onEndReachedThreshold={0.5}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        // PHASE 2: FlatList performance optimizations
        windowSize={5} // Render 5 viewport heights worth of items
        maxToRenderPerBatch={10} // Render 10 items per batch
        updateCellsBatchingPeriod={50} // Batch updates every 50ms
        removeClippedSubviews={true} // Remove off-screen views from native hierarchy
        initialNumToRender={visibleItems.visibleCount} // Render only visible items initially
        getItemLayout={itemLayout} // Provide item layout for better scroll performance
        onScroll={onScroll} // Track scroll for velocity detection
        scrollEventThrottle={16} // Throttle scroll events to ~60fps
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    ...typography.h1,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  headerSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  list: {
    padding: spacing.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  emptyContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
    padding: spacing.lg,
  },
});

export default HomeScreen;

