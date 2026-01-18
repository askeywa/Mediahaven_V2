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
  TouchableOpacity,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { MediaContent } from '../../types/media.types';

type HomeNavigationProp = {
  navigate: (screen: string, params?: any) => void;
};
import { getAllMedia } from '../../services/api/mediaService';
import ThumbnailItem from '../../components/media/ThumbnailItem';
import PerformanceOverlay from '../../components/common/PerformanceOverlay';
import { colors, spacing, typography } from '../../utils/theme';
import {
  calculateVisibleItems,
  ScrollTracker,
  getItemLayout,
} from '../../utils/galleryPerformance';
import { useWindowedMedia } from '../../hooks/useWindowedMedia';
import { ScrollProvider, useScrollContext } from '../../contexts/ScrollContext';
import { SelectionProvider, useSelectionContext } from '../../contexts/SelectionContext';
import SelectionModeBar from '../../components/selection/SelectionModeBar';
import SelectionActionBar from '../../components/selection/SelectionActionBar';
import FolderPickerModal from '../../components/folders/FolderPickerModal';
import { useMoveImages, useCopyImages } from '../../hooks/useFolders';
import { Alert } from 'react-native';



const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeNavigationProp>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // PHASE 2: Performance optimizations
  const scrollTrackerRef = useRef(new ScrollTracker());
  const numColumns = 3; // 3 columns for modern gallery layout (Instagram/iOS Photos style)
  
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
    () => getItemLayout(visibleItems.cardHeight, 2, numColumns), // 2px vertical spacing
    [visibleItems.cardHeight, numColumns]
  );

  const loadMedia = async (pageNum: number = 1, refresh: boolean = false) => {
    // CRITICAL FIX: Prevent duplicate page loads
    if (!refresh && pageNum === lastLoadedPageRef.current && !refresh) {
      if (__DEV__) {
        console.log('⚠️ Skipping duplicate page load:', pageNum);
      }
      return;
    }
    
    // CRITICAL FIX: Prevent concurrent loadMore calls
    if (!refresh && pageNum > 1 && isLoadingMoreRef.current) {
      if (__DEV__) {
        console.log('⚠️ LoadMore already in progress, skipping page:', pageNum);
      }
      return;
    }
    
    try {
      // Mark as loading
      if (!refresh && pageNum > 1) {
        isLoadingMoreRef.current = true;
      } else if (refresh) {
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
        excludeInFolders: false, // Show all images, including those in folders
      });

      // Debug logging
      if (__DEV__) {
        console.log('📸 Media loaded:', {
          count: response.media?.length || 0,
          page: pageNum,
          total: response.pagination?.total || 0,
          hasMedia: response.media && response.media.length > 0,
        });
      }

      // PHASE 2: Use windowed media management
      addWindowedItems(response, pageNum, refresh);
      
      // CRITICAL FIX: Track last loaded page BEFORE state update
      // This prevents race conditions where handleLoadMore checks before state updates
      lastLoadedPageRef.current = pageNum;
      
      if (__DEV__) {
        console.log('✅ loadMedia: Page loaded and tracked', {
          pageNum,
          lastLoadedPage: lastLoadedPageRef.current,
          itemCount: response.media?.length || 0,
          totalPages: response.pagination?.totalPages || 0,
        });
      }

      // Task 2: Test with sample data (after media is loaded)
      if (__DEV__ && response.media && response.media.length > 0) {
        // Sample media item (reduced logging)
        const sampleMedia = response.media[0];
        if (Math.random() < 0.2) { // Log only 20% of requests
          console.log('📸 Sample media item:', {
            id: sampleMedia.id,
            thumbnailPath: sampleMedia.thumbnailPath,
          });
        }
      }
    } catch (err: any) {
      console.error('❌ Failed to load media:', err);
      console.error('Error details:', {
        message: err.message,
        response: err.response?.data,
        status: err.response?.status,
      });
      setError(err.message || 'Failed to load media');
    } finally {
      setLoading(false);
      setRefreshing(false);
      // CRITICAL FIX: Clear loading flag
      isLoadingMoreRef.current = false;
    }
  };

  // Track if this is the initial load to avoid double-loading on focus
  const isInitialLoadRef = useRef(true);
  
  // CRITICAL FIX: Prevent multiple simultaneous loadMore calls
  const isLoadingMoreRef = useRef(false);
  const lastLoadedPageRef = useRef(0);

  // Load media on initial mount
  useEffect(() => {
    loadMedia(1, false);
    isInitialLoadRef.current = false;
    lastLoadedPageRef.current = 1;
  }, []);

  // Refresh when screen comes into focus (e.g., after removing images from folder)
  useFocusEffect(
    useCallback(() => {
      // Skip refresh on initial mount (handled by useEffect)
      if (isInitialLoadRef.current) {
        isInitialLoadRef.current = false;
        return;
      }
      
      // Refresh when screen gains focus to show images that were removed from folders
      if (__DEV__) {
        console.log('🔄 HomeScreen: Refreshing on focus');
      }
      loadMedia(1, true);
    }, []) // Empty deps - only run on focus change
  );

  const handleRefresh = () => {
    loadMedia(1, true);
  };

  const handleLoadMore = useCallback(() => {
    // CRITICAL FIX: Multiple guards to prevent duplicate loads
    if (loading || refreshing || isLoadingMoreRef.current) {
      if (__DEV__) {
        console.log('⚠️ handleLoadMore: Already loading, skipping', {
          loading,
          refreshing,
          isLoadingMore: isLoadingMoreRef.current,
          currentPage,
          hasMore,
        });
      }
      return;
    }
    
    if (!hasMore) {
      if (__DEV__) {
        console.log('⚠️ handleLoadMore: No more pages available', { currentPage });
      }
      return;
    }
    
    const nextPage = currentPage + 1;
    
    // CRITICAL FIX: Prevent loading same page twice
    if (nextPage === lastLoadedPageRef.current) {
      if (__DEV__) {
        console.log('⚠️ handleLoadMore: Page already loaded', { nextPage });
      }
      return;
    }
    
    if (__DEV__) {
      console.log('📄 handleLoadMore: Loading page', { nextPage, currentPage, hasMore });
    }
    
    loadMedia(nextPage);
  }, [loading, refreshing, hasMore, currentPage, loadMedia]);


  // Start frame tracking on mount
  useEffect(() => {
    const { performanceMonitor } = require('../../utils/performanceMonitor');
    if (__DEV__) {
      performanceMonitor.startFrameTracking();
    }
    return () => {
      if (__DEV__) {
        performanceMonitor.stopFrameTracking();
      }
    };
  }, []);

  // PHASE 2 & 3: Handle scroll events for velocity tracking and quality adaptation
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const renderStartTime = performance.now();
      const scrollY = event.nativeEvent.contentOffset.y;
      const metrics = scrollTrackerRef.current.updateScrollPosition(scrollY);
      
      // Track scroll metrics in performance monitor
      const { performanceMonitor } = require('../../utils/performanceMonitor');
      performanceMonitor.trackScrollMetrics(metrics.velocity, metrics.direction);
      
      // Track scroll performance (render time + frame drops)
      if (metrics.isScrolling) {
        performanceMonitor.trackScrollPerformance(metrics.velocity, renderStartTime);
      }
      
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
    if (__DEV__) {
      console.log('📭 Empty component triggered:', { loading, error, mediaCount: media.length });
    }
    
    if (loading) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.emptyText}>Loading images...</Text>
        </View>
      );
    }
    
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📸</Text>
        <Text style={styles.emptyTitle}>
          {error ? 'Error Loading Media' : 'No Images Found'}
        </Text>
        <Text style={styles.emptyText}>
          {error 
            ? error 
            : 'All images may be in folders. Try checking your folders or pull down to refresh.'}
        </Text>
        {!error && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={handleRefresh}
          >
            <Text style={styles.retryButtonText}>Refresh</Text>
          </TouchableOpacity>
        )}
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

  // PHASE 3: Wrap with ScrollProvider and SelectionProvider
  return (
    <ScrollProvider>
      <SelectionProvider>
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
      </SelectionProvider>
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
  
  // PHASE 4: Get selection context
  const {
    isSelectionMode,
    selectionMode,
    enterSelectionMode,
    exitSelectionMode,
    selectAll: selectAllItems,
    selectItem,
    selectedItems,
  } = useSelectionContext();
  
  // PHASE 4: Selection mode state
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [moveAction, setMoveAction] = useState<'move' | 'copy' | null>(null);
  const { moveImages, isLoading: movingImages } = useMoveImages();
  const { copyImages, isLoading: copyingImages } = useCopyImages();

  // Data validation logging (only when data changes)
  useEffect(() => {
    if (__DEV__) {
      console.log('📊 FlatList data check:', {
        mediaCount: media.length,
        hasData: media.length > 0,
        firstItem: media[0] ? {
          id: media[0].id,
          thumbnailPath: media[0].thumbnailPath,
          type: media[0].type,
        } : null,
        isFlatListVisible: true,
      });
    }
  }, [media.length, media[0]?.id]); // Only log when data changes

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

  // PHASE 4: Handle long-press to enter selection mode (optimized)
  const handleLongPress = useCallback((item: MediaContent) => {
    if (!isSelectionMode) {
      enterSelectionMode('media');
      selectItem(item.id);
    }
  }, [isSelectionMode, enterSelectionMode, selectItem]);

  // PHASE 4: Get deselectMultiple from context
  const { deselectMultiple } = useSelectionContext();

  // PHASE 4: Handle select all
  const handleSelectAll = useCallback(() => {
    if (media.length === 0) return; // Early return if no media
    
    const allMediaIds = media.map((m) => m.id);
    // Check if all current page items are selected
    const allCurrentSelected = allMediaIds.every(id => selectedItems.has(id));
    
    if (__DEV__) {
      console.log('🔄 Select All clicked:', {
        mediaCount: media.length,
        selectedCount: selectedItems.size,
        allCurrentSelected,
        allMediaIds: allMediaIds.slice(0, 5), // Log first 5
      });
    }
    
    if (allCurrentSelected && allMediaIds.length > 0) {
      // Deselect only current page items
      deselectMultiple(allMediaIds);
    } else {
      // Select all (respects limit)
      selectAllItems(allMediaIds);
    }
  }, [media, selectedItems, selectAllItems, deselectMultiple]);

  // PHASE 4: Handle move to folder
  const handleMoveToFolder = useCallback(() => {
    setMoveAction('move');
    setShowMoveModal(true);
  }, []);

  // PHASE 4: Handle copy to folder
  const handleCopyToFolder = useCallback(() => {
    setMoveAction('copy');
    setShowMoveModal(true);
  }, []);

  // PHASE 4: Handle folder selection for move/copy
  const handleFolderSelected = useCallback(async (folderId: string | null) => {
    if (!moveAction) return;
    if (folderId === null) {
      Alert.alert('Error', 'Please select a folder');
      return;
    }

    const selectedIds = Array.from(selectedItems);
    
    // Debug logging to verify what's being sent
    if (__DEV__) {
      console.log('📤 Move/Copy operation:', {
        action: moveAction,
        folderId,
        selectedCount: selectedIds.length,
        selectedIds: selectedIds.slice(0, 10), // Log first 10 IDs
        totalSelected: selectedItems.size,
      });
    }
    
    if (selectedIds.length === 0) {
      Alert.alert('Error', 'No items selected');
      return;
    }

    try {
      if (moveAction === 'move') {
        await moveImages({ mediaIds: selectedIds, folderId });
        Alert.alert('Success', `${selectedIds.length} image(s) moved to folder`);
      } else {
        await copyImages({ mediaIds: selectedIds, folderId });
        Alert.alert('Success', `${selectedIds.length} image(s) copied to folder`);
      }

      // Exit selection mode and refresh
      exitSelectionMode();
      setShowMoveModal(false);
      setMoveAction(null);
      handleRefresh();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to move/copy images');
    }
  }, [moveAction, selectedItems, moveImages, copyImages, exitSelectionMode, handleRefresh]);

  // CRITICAL FIX: Wrap renderItem in useCallback to prevent recreation on every render
  // Without this, renderItem is recreated on every render, causing unnecessary reconciliation
  // This is a MAJOR hidden latency source - unmemoized renderItem can cause mount delays
  const renderItem = useCallback(
    ({ item }: { item: MediaContent }) => {
      // Debug: Log when rendering items (reduced frequency)
      if (__DEV__ && media.length > 0 && Math.random() < 0.01) {
        console.log('🎨 HomeScreen: Rendering item', {
          itemId: item.id,
          hasThumbnail: !!item.thumbnailPath,
          mediaType: item.type,
        });
      }
      
      return (
        <ThumbnailItem 
          media={item} 
          onPress={handleMediaPress}
          onLongPress={handleLongPress}
        />
      );
    },
    [handleMediaPress, handleLongPress] // Only recreate if callbacks change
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
      {/* PHASE 4: Selection Mode Bar (Top) */}
      {isSelectionMode && selectionMode === 'media' && (
        <SelectionModeBar
          onCancel={exitSelectionMode}
          onSelectAll={handleSelectAll}
          availableItemsCount={media.length}
        />
      )}

      {/* PHASE 4: Normal Header (when not in selection mode) */}
      {!isSelectionMode && (
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Media Haven</Text>
          <Text style={styles.headerSubtitle}>Discover amazing content</Text>
          {currentPage > 1 && <Text style={styles.headerSubtitle}>Page {currentPage}</Text>}
        </View>
      )}

      <FlatList
        data={media}
        renderItem={renderItem}
        // CRITICAL FIX: Stable key extractor - item.id is always present, no fallback needed
        // Fallback to index causes key instability when items are added/removed
        // Stable keys prevent unnecessary reconciliation and mount delays
        keyExtractor={(item) => item.id}
        numColumns={numColumns}
        columnWrapperStyle={styles.row}
        contentContainerStyle={[
          styles.list,
          isSelectionMode && styles.listSelectionMode, // Add padding for action bar
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[colors.primary]}
          />
        }
        onEndReached={hasMore && !loading && !refreshing ? handleLoadMore : undefined}
        onEndReachedThreshold={0.3}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        // PHASE 3: Increase to 15 for dense grid scrolling (aggressive - matches Instagram strategy)
        // Industry standard (Instagram): 15-20 screen heights for 3-column grids
        // Phase 1 & 2 stable, so proceeding with larger window for maximum render-ahead
        // NOTE: Monitor memory usage - may increase memory pressure on low-end devices
        windowSize={15} // Increased from 12 to 15 - maximum render-ahead (Phase 3 - monitor memory)
        
        // maxToRenderPerBatch: Higher = more items rendered per batch (faster initial mount)
        // Increase to render more items simultaneously, reducing batch delays
        maxToRenderPerBatch={21} // Increased from 10 to 21 (7 rows × 3 columns = smooth batch rendering)
        
        // SCROLL LATENCY FIX: Reduce to 16ms for smooth 60fps-aligned batch rendering
        // Industry standard (Instagram/iOS Photos): 16ms = one frame at 60fps
        // 50ms caused visible pauses - content appeared in chunks, not continuously
        // 16ms ensures batches mount every frame, eliminating jerky "pop-in" feeling
        updateCellsBatchingPeriod={16} // Changed from 50ms to 16ms - 60fps-aligned continuous mounting
        
        // SCROLL LATENCY FIX: Increase to 3 screen heights for smoother initial scrolling
        // Industry standard (Instagram/iOS Photos): 3-4 screen heights initially
        // 2× was sufficient but 3× provides smoother initial scroll experience
        // Prevents any delay when first scrolling after mount
        initialNumToRender={Math.max(visibleItems.visibleCount * 3, 27)} // Render 3 screens worth initially (matches Instagram)
        
        // removeClippedSubviews: Disable for smoother scrolling (prevents aggressive unmount delays)
        // When true: Items outside viewport are unmounted immediately (causes 641ms mount delay on fast scroll)
        // When false: Items stay mounted, preventing mount/unmount costs during scroll
        // Trade-off: Slightly more memory, but eliminates 641ms swipe delay
        removeClippedSubviews={false} // Disabled to prevent mount delays during fast scrolling
        getItemLayout={itemLayout} // Provide item layout for better scroll performance
        onScroll={onScroll} // Track scroll for velocity detection
        // PHASE 3: Reduce to 1ms for maximum scroll event responsiveness (aggressive - monitor carefully)
        // Industry standard (Instagram): 1ms for instant gesture sync
        // Phase 1 & 2 stable, so proceeding with aggressive optimization
        // NOTE: Monitor for JS thread pressure, frame drops, or increased mount latency
        scrollEventThrottle={1} // Changed from 4ms to 1ms - maximum responsiveness (Phase 3 - monitor)
        // SCROLL LATENCY FIX: Faster deceleration for snappier scroll feel (UX polish, not latency fix)
        // Industry standard: 0.99 for faster, more responsive momentum scrolling
        // Default 0.998 is slightly slow, causing longer momentum = more items need mounting
        // NOTE: This changes FEEL, not latency - consider UX polish rather than performance fix
        decelerationRate={0.99} // Changed from default 0.998 to 0.99 - snappier feel (UX improvement)
        scrollEnabled={!isSelectionMode || selectedItems.size === 0} // Disable scroll when selecting (optional)
      />

      {/* PHASE 4: Selection Action Bar (Bottom) */}
      {isSelectionMode && selectionMode === 'media' && (
        <SelectionActionBar
          onMoveToFolder={handleMoveToFolder}
          onCopyToFolder={handleCopyToFolder}
          isLoading={movingImages || copyingImages}
        />
      )}

      {/* PHASE 4: Folder Picker Modal for Move/Copy */}
      <FolderPickerModal
        visible={showMoveModal}
        onClose={() => {
          setShowMoveModal(false);
          setMoveAction(null);
        }}
        onSelectFolder={handleFolderSelected}
        title={moveAction === 'move' ? 'Move to Folder' : 'Copy to Folder'}
        subtitle={moveAction === 'move' 
          ? `Select destination folder for ${selectedItems.size} image(s)`
          : `Select destination folder to copy ${selectedItems.size} image(s)`}
        allowRootSelection={false} // Don't allow moving to root (Home) - images should stay in Home or be in folders
      />

      {/* Performance Overlay - Shows metrics on screen for Expo Go */}
      {__DEV__ && <PerformanceOverlay />}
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
    paddingHorizontal: spacing.sm, // 8px horizontal padding (edge-to-edge feel)
    paddingVertical: spacing.xs, // 4px vertical padding
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2, // 2px gap between rows (minimal spacing)
    paddingHorizontal: 0, // No horizontal padding in rows (handled by list padding)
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
    justifyContent: 'center',
    flex: 1,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 8,
  },
  retryButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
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
  listSelectionMode: {
    paddingBottom: 80, // Space for action bar
  },
});

export default HomeScreen;

