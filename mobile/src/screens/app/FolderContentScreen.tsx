import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MediaContent } from '../../types/media.types';
import { AppStackParamList } from '../../types/navigation.types';
import { getFolderMedia } from '../../services/api/folderService';
import ThumbnailItem from '../../components/media/ThumbnailItem';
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
import { useMoveImages, useCopyImages, useRemoveImages } from '../../hooks/useFolders';
import { Alert } from 'react-native';
import toast from '../../utils/toast';

type FolderContentScreenRouteProp = RouteProp<AppStackParamList, 'FolderContent'>;
type FolderContentScreenNavigationProp = StackNavigationProp<AppStackParamList, 'FolderContent'>;

/**
 * FolderContentScreen Component
 * 
 * Displays images within a specific folder
 * - Same thumbnail grid as Home screen
 * - Breadcrumb navigation
 * - Folder actions (rename, delete, move)
 * - Selection mode support
 * - Move/copy/remove images from folder
 */
const FolderContentScreen: React.FC = () => {
  const route = useRoute<FolderContentScreenRouteProp>();
  const navigation = useNavigation<FolderContentScreenNavigationProp>();
  
  // Validate route params
  const folderId = route.params?.folderId;
  const folderName = route.params?.folderName;
  
  const hasInvalidParams = !folderId || !folderName;
  
  useEffect(() => {
    if (hasInvalidParams) {
      Alert.alert('Error', 'Invalid folder information. Redirecting...');
      navigation.goBack();
    }
  }, [hasInvalidParams, navigation]);
  
  if (hasInvalidParams) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Invalid folder information</Text>
      </View>
    );
  }

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scrollTrackerRef = useRef(new ScrollTracker());
  const numColumns = 2;

  const visibleItems = useMemo(() => calculateVisibleItems(undefined, numColumns), []);
  const memoryWindowSize = useMemo(() => visibleItems.visibleCount * 3, [visibleItems.visibleCount]);

  const {
    items: media,
    currentPage,
    hasMore,
    addItems: addWindowedItems,
    getAllItemsForNavigation,
    reset: resetWindow,
  } = useWindowedMedia({
    windowSize: memoryWindowSize * 2,
    pageSize: 20,
  });

  const itemLayout = useMemo(
    () => getItemLayout(visibleItems.cardHeight, spacing.md, numColumns),
    [visibleItems.cardHeight, numColumns]
  );

  const loadMedia = useCallback(async (pageNum: number = 1, refresh: boolean = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
        resetWindow();
      } else if (pageNum === 1) {
        setLoading(true);
      }

      setError(null);

      // Use the dedicated folder media endpoint instead of getAllMedia
      const response = await getFolderMedia(folderId, pageNum, 20);

      // Debug logging
      if (__DEV__) {
        console.log('📁 FolderContentScreen - Loaded media:', {
          folderId,
          page: pageNum,
          mediaCount: response.media?.length || 0,
          total: response.pagination?.total || 0,
          mediaIds: response.media?.slice(0, 5).map(m => m.id) || [],
        });
      }

      // Validate response structure
      if (!response || !response.media || !Array.isArray(response.media)) {
        throw new Error('Invalid API response format: missing media array');
      }

      if (!response.pagination || typeof response.pagination !== 'object') {
        throw new Error('Invalid API response format: missing pagination info');
      }

      // Transform to match getAllMedia response format for addWindowedItems
      const transformedResponse = {
        media: response.media,
        pagination: response.pagination,
      };

      addWindowedItems(transformedResponse, pageNum, refresh);
    } catch (err: any) {
      console.error('❌ Failed to load folder media:', err);
      setError(err.message || 'Failed to load folder media');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [folderId, addWindowedItems, resetWindow]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      
      const load = async () => {
        try {
          await loadMedia(1, true);
        } catch (err) {
          if (!cancelled) {
            // Error already handled in loadMedia
            console.error('Error loading media:', err);
          }
        }
      };
      
      load();
      
      return () => {
        cancelled = true;
      };
    }, [folderId]) // Only depend on folderId, not loadMedia to avoid infinite loops
  );

  const handleRefresh = useCallback(() => {
    loadMedia(1, true);
  }, [loadMedia]);

  const handleLoadMore = useCallback(() => {
    if (!loading && hasMore) {
      loadMedia(currentPage + 1);
    }
  }, [loading, hasMore, currentPage, loadMedia]);

  const handleMediaPress = useCallback((item: MediaContent) => {
    const allItems = getAllItemsForNavigation();
    const index = allItems.findIndex((m) => m.id === item.id);

    if (index >= 0) {
      navigation.navigate('MediaSwiper', {
        mediaItems: allItems,
        initialIndex: index,
        context: 'folder',
      });
    }
  }, [getAllItemsForNavigation, navigation]);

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
        <Text style={styles.emptyIcon}>📁</Text>
        <Text style={styles.emptyText}>This folder is empty</Text>
        <Text style={styles.emptySubtext}>Add images to this folder from Home screen</Text>
      </View>
    );
  };

  if (loading && currentPage === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading folder content...</Text>
      </View>
    );
  }

  return (
    <ScrollProvider>
      <SelectionProvider>
        <FolderContentScreenContent
          folderId={folderId}
          folderName={folderName}
          media={media}
          loading={loading}
          refreshing={refreshing}
          error={error}
          hasMore={hasMore}
          currentPage={currentPage}
          visibleItems={visibleItems}
          numColumns={numColumns}
          itemLayout={itemLayout}
          scrollTrackerRef={scrollTrackerRef}
          handleRefresh={handleRefresh}
          handleLoadMore={handleLoadMore}
          handleMediaPress={handleMediaPress}
          renderFooter={renderFooter}
          renderEmpty={renderEmpty}
        />
      </SelectionProvider>
    </ScrollProvider>
  );
};

// Internal component that uses contexts
const FolderContentScreenContent: React.FC<{
  folderId: string;
  folderName: string;
  media: MediaContent[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  hasMore: boolean;
  currentPage: number;
  visibleItems: any;
  numColumns: number;
  itemLayout: any;
  scrollTrackerRef: React.MutableRefObject<ScrollTracker>;
  handleRefresh: () => void;
  handleLoadMore: () => void;
  handleMediaPress: (item: MediaContent) => void;
  renderFooter: () => React.ReactElement | null;
  renderEmpty: () => React.ReactElement | null;
}> = ({
  folderId,
  folderName,
  media,
  refreshing,
  error,
  hasMore,
  visibleItems,
  numColumns,
  itemLayout,
  scrollTrackerRef,
  handleRefresh,
  handleLoadMore,
  handleMediaPress,
  renderFooter,
  renderEmpty,
}) => {
  const navigation = useNavigation<FolderContentScreenNavigationProp>();
  const { updateScrollMetrics } = useScrollContext();
  const {
    isSelectionMode,
    selectionMode,
    enterSelectionMode,
    exitSelectionMode,
    selectAll: selectAllItems,
    deselectMultiple,
    selectedItems,
    selectItem,
  } = useSelectionContext();

  const [showMoveModal, setShowMoveModal] = useState(false);
  const [moveAction, setMoveAction] = useState<'move' | 'copy' | 'remove' | null>(null);
  const { moveImages, isLoading: movingImages } = useMoveImages();
  const { copyImages, isLoading: copyingImages } = useCopyImages();
  const { removeImages, isLoading: removingImages } = useRemoveImages();

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      const metrics = scrollTrackerRef.current.updateScrollPosition(scrollY);
      updateScrollMetrics(metrics);
    },
    [updateScrollMetrics, scrollTrackerRef]
  );

  const handleLongPress = useCallback((item: MediaContent) => {
    if (!isSelectionMode) {
      enterSelectionMode('media');
      selectItem(item.id);
    }
  }, [isSelectionMode, enterSelectionMode, selectItem]);

  const handleSelectAll = useCallback(() => {
    if (media.length === 0) return;

    const allMediaIds = media.map((m) => m.id);
    const allCurrentSelected = allMediaIds.every(id => selectedItems.has(id));

    if (allCurrentSelected && allMediaIds.length > 0) {
      deselectMultiple(allMediaIds);
    } else {
      selectAllItems(allMediaIds);
    }
  }, [media, selectedItems, selectAllItems, deselectMultiple]);

  const handleMoveToFolder = useCallback(() => {
    setMoveAction('move');
    setShowMoveModal(true);
  }, []);

  const handleCopyToFolder = useCallback(() => {
    setMoveAction('copy');
    setShowMoveModal(true);
  }, []);

  const handleRemoveFromFolder = useCallback(async () => {
    const selectedIds = Array.from(selectedItems);
    if (selectedIds.length === 0) {
      Alert.alert('Error', 'No items selected');
      return;
    }

    try {
      await removeImages({ mediaIds: selectedIds, folderId });
      toast.success(`${selectedIds.length} image(s) removed from folder`);
      exitSelectionMode();
      handleRefresh(); // Refresh folder content
      
      // Note: Home screen will refresh automatically when user navigates back
      // due to useFocusEffect hook
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to remove images');
    }
  }, [selectedItems, removeImages, folderId, exitSelectionMode, handleRefresh]);

  const handleFolderSelected = useCallback(async (destinationFolderId: string | null) => {
    if (!moveAction || moveAction === 'remove') return;
    if (destinationFolderId === null) {
      Alert.alert('Error', 'Please select a folder');
      return;
    }

    const selectedIds = Array.from(selectedItems);
    if (selectedIds.length === 0) {
      Alert.alert('Error', 'No items selected');
      return;
    }

    // Prevent multiple simultaneous operations
    if (movingImages || copyingImages) {
      return;
    }

    try {
      if (moveAction === 'move') {
        await moveImages({ mediaIds: selectedIds, folderId: destinationFolderId });
        toast.success(`${selectedIds.length} image(s) moved to folder`);
      } else {
        await copyImages({ mediaIds: selectedIds, folderId: destinationFolderId });
        toast.success(`${selectedIds.length} image(s) copied to folder`);
      }

      // Only update state on success
      exitSelectionMode();
      setShowMoveModal(false);
      setMoveAction(null);
      handleRefresh();
    } catch (err: any) {
      // Show detailed error message
      const errorMessage = err.message || 'Failed to move/copy images';
      Alert.alert(
        'Error',
        errorMessage,
        [
          {
            text: 'Retry',
            onPress: () => {
              // Keep modal open and selection mode active for retry
            },
          },
          {
            text: 'Cancel',
            style: 'cancel',
            onPress: () => {
              exitSelectionMode();
              setShowMoveModal(false);
              setMoveAction(null);
            },
          },
        ]
      );
    }
  }, [moveAction, selectedItems, moveImages, copyImages, exitSelectionMode, handleRefresh, movingImages, copyingImages]);

  const renderItem = ({ item }: { item: MediaContent }) => (
    <ThumbnailItem
      media={item}
      onPress={handleMediaPress}
      onLongPress={handleLongPress}
    />
  );

  return (
    <View style={styles.container}>
      {/* Selection Mode Bar (Top) */}
      {isSelectionMode && selectionMode === 'media' && (
        <SelectionModeBar
          onCancel={exitSelectionMode}
          onSelectAll={handleSelectAll}
          availableItemsCount={media.length}
        />
      )}

      {/* Normal Header with Breadcrumb */}
      {!isSelectionMode && (
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>{folderName}</Text>
            <Text style={styles.headerSubtitle}>
              {media.length} image{media.length !== 1 ? 's' : ''}
            </Text>
          </View>
        </View>
      )}

      {/* Error State */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Media Grid */}
      <FlatList
        data={media}
        renderItem={renderItem}
        keyExtractor={(item, index) => item.id || `media-${index}`}
        numColumns={numColumns}
        columnWrapperStyle={styles.row}
        contentContainerStyle={[
          styles.list,
          isSelectionMode && styles.listSelectionMode,
        ]}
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
        windowSize={5}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={true}
        initialNumToRender={visibleItems.visibleCount}
        getItemLayout={itemLayout}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />

      {/* Selection Action Bar (Bottom) */}
      {isSelectionMode && selectionMode === 'media' && (
        <SelectionActionBar
          onMoveToFolder={handleMoveToFolder}
          onCopyToFolder={handleCopyToFolder}
          onDelete={handleRemoveFromFolder}
          isLoading={movingImages || copyingImages || removingImages}
          customActions={[
            {
              label: 'Remove from Folder',
              onPress: handleRemoveFromFolder,
              variant: 'danger',
            },
          ]}
        />
      )}

      {/* Folder Picker Modal for Move/Copy */}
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
        allowRootSelection={false}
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: spacing.xs,
    marginRight: spacing.md,
  },
  backButtonText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  headerContent: {
    flex: 1,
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
  listSelectionMode: {
    paddingBottom: 80,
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
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
  },
});

export default FolderContentScreen;

