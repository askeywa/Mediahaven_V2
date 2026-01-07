import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Collection, MediaContent } from '../../types/media.types';
import {
  getCollections,
  getCollectionById,
  getCollectionItems,
  createCollection,
  deleteCollection,
} from '../../services/api/collectionsService';
import { extractCollectionsArray } from '../../utils/apiHelpers';
import { transformMedia } from '../../utils/mediaTransform';
import MediaCard from '../../components/media/MediaCard';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';

type RootStackParamList = {
  HomeMain: undefined;
  MediaDetail: { mediaId: string };
  ProfileMain: undefined;
  Favorites: undefined;
  Collections: undefined;
  MediaSwiper: {
    mediaItems: MediaContent[];
    initialIndex: number;
    context: 'gallery' | 'favorites' | 'collection' | 'search';
    collectionId?: string;
  };
};

type CollectionsScreenNavigationProp = StackNavigationProp<RootStackParamList>;

const CollectionsScreen: React.FC = () => {
  const navigation = useNavigation<CollectionsScreenNavigationProp>();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [collectionItems, setCollectionItems] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionDescription, setNewCollectionDescription] = useState('');

  useEffect(() => {
    loadCollections();
  }, []);

  // FIX: Reload collections when screen comes into focus (e.g., after adding items)
  useFocusEffect(
    React.useCallback(() => {
      if (!selectedCollection) {
        loadCollections();
      }
    }, [selectedCollection])
  );

  const loadCollections = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await getCollections();
      
      // FIX: Handle different response formats
      const collectionsList = extractCollectionsArray(response);
      
      // Ensure it's an array
      if (!Array.isArray(collectionsList)) {
        if (__DEV__) {
          console.warn('Collections response is not an array:', response);
        }
        setCollections([]);
        return;
      }

      // FIX: Fetch item counts for each collection
      const collectionsWithCounts = await Promise.all(
        collectionsList.map(async (collection) => {
          try {
            const itemsResponse = await getCollectionItems(collection.id, 1, 1);
            return {
              ...collection,
              itemCount: itemsResponse.pagination.total,
            };
          } catch (error) {
            // If fetching items fails, default to 0
            if (__DEV__) {
              console.warn(`Failed to get item count for collection ${collection.id}:`, error);
            }
            return {
              ...collection,
              itemCount: 0,
            };
          }
        })
      );

      setCollections(collectionsWithCounts);
    } catch (err: any) {
      console.error('Failed to load collections:', err);
      setError(err.message || 'Failed to load collections');
      setCollections([]); // Always set empty array on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    loadCollections();
  };

  const handleCreateCollection = async () => {
    if (!newCollectionName.trim()) {
      Alert.alert('Error', 'Collection name is required');
      return;
    }

    try {
      const collection = await createCollection(
        newCollectionName.trim(),
        newCollectionDescription.trim() || undefined,
        false
      );
      
      // Ensure collection is valid before adding
      if (collection && typeof collection === 'object') {
        // FIX: Add itemCount to new collection
        const collectionWithCount = {
          ...collection,
          itemCount: 0,
        };
        
        setCollections((prev) => {
          // Ensure prev is an array
          const prevArray = Array.isArray(prev) ? prev : [];
          return [...prevArray, collectionWithCount];
        });
        setShowCreateModal(false);
        setNewCollectionName('');
        setNewCollectionDescription('');
      } else {
        Alert.alert('Error', 'Invalid collection response');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to create collection');
    }
  };

  const handleDeleteCollection = (id: string) => {
    Alert.alert(
      'Delete Collection',
      'Are you sure you want to delete this collection?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCollection(id);
              setCollections((prev) => prev.filter((c) => c.id !== id));
              if (selectedCollection?.id === id) {
                setSelectedCollection(null);
                setCollectionItems([]); // FIX: Clear items when deleting selected collection
              }
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to delete collection');
            }
          },
        },
      ]
    );
  };

  const handleMediaPress = (item: MediaContent) => {
    // Find index of tapped item in collectionItems array
    const index = collectionItems.findIndex((m) => m.id === item.id);
    
    if (index >= 0 && selectedCollection) {
      // Navigate to MediaSwiper with full context
      navigation.navigate('MediaSwiper', {
        mediaItems: collectionItems,
        initialIndex: index,
        context: 'collection',
        collectionId: selectedCollection.id,
      });
    } else {
      // Fallback: If item not found or no collection selected, use MediaDetail (legacy)
      navigation.navigate('MediaDetail', { mediaId: item.id });
    }
  };

  const handleSelectCollection = async (collection: Collection) => {
    try {
      setLoading(true);
      // Load full collection details with items
      const fullCollection = await getCollectionById(collection.id);
      const itemsResponse = await getCollectionItems(collection.id);
      
      // FIX: Debug logging to understand response structure
      if (__DEV__) {
        console.log('📦 Collection items response:', {
          items: itemsResponse.items,
          itemsLength: itemsResponse.items?.length,
          pagination: itemsResponse.pagination,
          firstItem: itemsResponse.items?.[0],
        });
      }
      
      // FIX: Ensure items array exists
      if (!itemsResponse.items || !Array.isArray(itemsResponse.items)) {
        console.warn('⚠️ Collection items is not an array:', itemsResponse);
        setCollectionItems([]);
        setSelectedCollection({
          ...fullCollection,
          itemCount: 0,
        });
        return;
      }
      
      // FIX: Filter out null/undefined media and ensure all items have valid IDs
      // FIX: Transform media from snake_case (backend) to camelCase (frontend)
      const mediaItems = itemsResponse.items
        .map((item) => {
          if (!item?.media) {
            if (__DEV__) {
              console.warn('⚠️ Collection item missing media:', item);
            }
            return null;
          }
          
          // FIX: Transform media from backend format (snake_case) to frontend format (camelCase)
          try {
            // Backend returns snake_case, transform to camelCase
            const transformedMedia = transformMedia(item.media as any);
            if (__DEV__) {
              console.log('✅ Transformed collection media:', {
                id: transformedMedia.id,
                fullResPath: transformedMedia.fullResPath,
                thumbnailPath: transformedMedia.thumbnailPath,
              });
            }
            return transformedMedia;
          } catch (error) {
            if (__DEV__) {
              console.error('❌ Failed to transform collection media:', error, item.media);
            }
            return null;
          }
        })
        .filter((media): media is MediaContent => 
          media !== null &&
          media !== undefined && 
          typeof media === 'object' && 
          media.id !== undefined &&
          media.id !== null
        );
      
      if (__DEV__) {
        console.log('✅ Filtered media items:', {
          total: itemsResponse.items.length,
          valid: mediaItems.length,
          filtered: itemsResponse.items.length - mediaItems.length,
        });
      }
      
      // FIX: Update collection with item count
      const collectionWithCount = {
        ...fullCollection,
        itemCount: itemsResponse.pagination?.total ?? mediaItems.length,
      };
      
      setSelectedCollection(collectionWithCount);
      setCollectionItems(mediaItems);
    } catch (err: any) {
      console.error('❌ Failed to load collection items:', err);
      if (__DEV__) {
        console.error('Error details:', {
          message: err.message,
          response: err.response?.data,
          stack: err.stack,
        });
      }
      Alert.alert('Error', err.message || 'Failed to load collection');
      setCollectionItems([]);
    } finally {
      setLoading(false);
    }
  };

  const handleBackToList = () => {
    setSelectedCollection(null);
    setCollectionItems([]); // FIX: Clear items to ensure fresh render when switching views
  };

  const renderCollectionItem = ({ item }: { item: Collection }) => (
    <TouchableOpacity
      style={styles.collectionCard}
      onPress={() => handleSelectCollection(item)}
    >
      <View style={styles.collectionHeader}>
        <View style={styles.collectionInfo}>
          <Text style={styles.collectionName}>{item.name}</Text>
          {item.description && (
            <Text style={styles.collectionDescription} numberOfLines={2}>
              {item.description}
            </Text>
          )}
          <Text style={styles.collectionMeta}>
            {item.itemCount !== undefined ? item.itemCount : (item.items?.length || 0)} items •{' '}
            {item.isPublic ? 'Public' : 'Private'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteCollection(item.id)}
        >
          <Text style={styles.deleteButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  const renderMediaItem = ({ item }: { item: MediaContent }) => (
    <MediaCard media={item} onPress={handleMediaPress} />
  );

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          {error || (selectedCollection ? 'No items in this collection' : 'No collections yet. Create one!')}
        </Text>
      </View>
    );
  };

  if (loading && collections.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading collections...</Text>
      </View>
    );
  }

  // Show collection items view
  if (selectedCollection) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBackToList}
          >
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{selectedCollection.name}</Text>
          {selectedCollection.description && (
            <Text style={styles.headerSubtitle}>{selectedCollection.description}</Text>
          )}
        </View>

        <FlatList
          key={`grid-view-${selectedCollection?.id || 'default'}-${collectionItems.length}`} // FIX: Unique key for grid view forces fresh render
          data={collectionItems}
          renderItem={renderMediaItem}
          keyExtractor={(item, index) => {
            // FIX: Handle null/undefined items safely
            if (!item || !item.id) {
              return `collection-item-${index}`;
            }
            return item.id;
          }}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                if (selectedCollection) {
                  await handleSelectCollection(selectedCollection);
                } else {
                  await loadCollections();
                }
              }}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={renderEmpty}
        />
      </View>
    );
  }

  // Show collections list view
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {/* FIX: Add back button when accessed from Profile */}
        <TouchableOpacity
          style={styles.backButtonTop}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonTextTop}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Collections</Text>
        <Text style={styles.headerSubtitle}>{collections.length} collections</Text>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => setShowCreateModal(true)}
        >
          <Text style={styles.createButtonText}>+ New Collection</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        key={`list-view-${collections.length}-${selectedCollection ? 'hidden' : 'visible'}`} // FIX: Unique key for list view forces fresh render
        data={collections}
        renderItem={renderCollectionItem}
        keyExtractor={(item, index) => {
          // FIX: Handle null/undefined items safely
          if (!item || !item.id) {
            return `collection-${index}`;
          }
          return item.id;
        }}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={renderEmpty}
      />

      {/* Create Collection Modal */}
      <Modal
        visible={showCreateModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create New Collection</Text>
            
            <TextInput
              style={styles.input}
              placeholder="Collection name"
              placeholderTextColor={colors.textSecondary}
              value={newCollectionName}
              onChangeText={setNewCollectionName}
            />
            
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Description (optional)"
              placeholderTextColor={colors.textSecondary}
              value={newCollectionDescription}
              onChangeText={setNewCollectionDescription}
              multiline
              numberOfLines={3}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowCreateModal(false);
                  setNewCollectionName('');
                  setNewCollectionDescription('');
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.createModalButton]}
                onPress={handleCreateCollection}
              >
                <Text style={styles.createModalButtonText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  backButtonTop: {
    marginBottom: spacing.sm,
  },
  backButtonTextTop: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
    fontSize: 16,
  },
  headerTitle: {
    ...typography.h1,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  headerSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  backButton: {
    marginBottom: spacing.sm,
  },
  backButtonText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  createButton: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  createButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  list: {
    padding: spacing.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  collectionCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  collectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  collectionInfo: {
    flex: 1,
  },
  collectionName: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  collectionDescription: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  collectionMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  deleteButton: {
    padding: spacing.xs,
  },
  deleteButtonText: {
    ...typography.body,
    color: colors.error,
    fontSize: 20,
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
  emptyContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  modalButton: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    marginHorizontal: spacing.xs,
  },
  cancelButton: {
    backgroundColor: colors.border,
  },
  cancelButtonText: {
    ...typography.body,
    color: colors.text,
  },
  createModalButton: {
    backgroundColor: colors.primary,
  },
  createModalButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
});

export default CollectionsScreen;

