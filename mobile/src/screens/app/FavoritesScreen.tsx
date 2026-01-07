import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MediaContent } from '../../types/media.types';
import { getFavorites, removeFavorite } from '../../services/api/favoritesService';
import { extractFavoritesArray } from '../../utils/apiHelpers';
import { transformMedia } from '../../utils/mediaTransform';
import MediaCard from '../../components/media/MediaCard';
import { colors, spacing, typography } from '../../utils/theme';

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
  };
};

type FavoritesScreenNavigationProp = StackNavigationProp<RootStackParamList>;

const FavoritesScreen: React.FC = () => {
  const navigation = useNavigation<FavoritesScreenNavigationProp>();
  const [favorites, setFavorites] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadFavorites();
  }, []);

  // FIX: Reload favorites when screen comes into focus (e.g., after adding/removing)
  useFocusEffect(
    React.useCallback(() => {
      loadFavorites();
    }, [])
  );

  const loadFavorites = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await getFavorites();
      
      // FIX: Debug logging to understand response structure
      if (__DEV__) {
        console.log('❤️ Favorites response:', {
          response,
          type: typeof response,
          isArray: Array.isArray(response),
          firstItem: Array.isArray(response) ? response[0] : response,
        });
      }
      
      // FIX: Handle different response formats
      const favoritesList = extractFavoritesArray(response);
      
      if (__DEV__) {
        console.log('📋 Extracted favorites list:', {
          favoritesList,
          length: favoritesList?.length,
          firstFavorite: favoritesList?.[0],
        });
      }
      
      // Ensure it's an array
      if (!Array.isArray(favoritesList)) {
        if (__DEV__) {
          console.warn('⚠️ Favorites response is not an array:', response);
        }
        setFavorites([]);
        return;
      }

      // Extract media from favorites
      // FIX: Filter out favorites with null media (orphaned favorites - media was deleted)
      // FIX: Transform media from snake_case (backend) to camelCase (frontend)
      const mediaList = favoritesList
        .map((fav) => {
          if (!fav?.media) {
            // Media was deleted but favorite still exists (orphaned favorite)
            // Backend now filters these, but handle gracefully just in case
            if (__DEV__) {
              console.warn('⚠️ Orphaned favorite detected (media deleted):', {
                favoriteId: fav.id,
                mediaId: fav.media_id || fav.mediaId,
                note: 'Backend should filter these - check backend logs',
              });
            }
            return null;
          }
          
          // FIX: Transform media from backend format (snake_case) to frontend format (camelCase)
          try {
            const transformedMedia = transformMedia(fav.media);
            if (__DEV__) {
              console.log('✅ Transformed favorite media:', {
                id: transformedMedia.id,
                fullResPath: transformedMedia.fullResPath,
                thumbnailPath: transformedMedia.thumbnailPath,
              });
            }
            return transformedMedia;
          } catch (error) {
            if (__DEV__) {
              console.error('❌ Failed to transform favorite media:', error, fav.media);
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
        console.log('✅ Filtered favorites media:', {
          total: favoritesList.length,
          valid: mediaList.length,
          filtered: favoritesList.length - mediaList.length,
        });
      }

      setFavorites(mediaList);
    } catch (err: any) {
      console.error('❌ Failed to load favorites:', err);
      if (__DEV__) {
        console.error('Error details:', {
          message: err.message,
          response: err.response?.data,
          stack: err.stack,
        });
      }
      setError(err.message || 'Failed to load favorites');
      setFavorites([]); // Always set empty array on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    loadFavorites();
  };

  const handleMediaPress = (item: MediaContent) => {
    // Find index of tapped item in favorites array
    const index = favorites.findIndex((m) => m.id === item.id);
    
    if (index >= 0) {
      // Navigate to MediaSwiper with full context
      navigation.navigate('MediaSwiper', {
        mediaItems: favorites,
        initialIndex: index,
        context: 'favorites',
      });
    } else {
      // Fallback: If item not found, use MediaDetail (legacy)
      navigation.navigate('MediaDetail', { mediaId: item.id });
    }
  };

  const handleRemoveFavorite = async (mediaId: string) => {
    try {
      await removeFavorite(mediaId);
      setFavorites((prev) => prev.filter((item) => item.id !== mediaId));
    } catch (err: any) {
      console.error('Failed to remove favorite:', err);
    }
  };

  const renderItem = ({ item }: { item: MediaContent }) => (
    <View style={styles.cardWrapper}>
      <MediaCard media={item} onPress={handleMediaPress} />
      <TouchableOpacity
        style={styles.removeButton}
        onPress={() => handleRemoveFavorite(item.id)}
      >
        <Text style={styles.removeButtonText}>Remove</Text>
      </TouchableOpacity>
    </View>
  );

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          {error || 'No favorites yet. Start adding some!'}
        </Text>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading favorites...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {/* FIX: Add back button when accessed from Profile */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Favorites</Text>
        <Text style={styles.headerSubtitle}>{favorites.length} items</Text>
      </View>

      <FlatList
        data={favorites}
        renderItem={renderItem}
        keyExtractor={(item, index) => item.id || `favorite-${index}`}
        numColumns={2}
        columnWrapperStyle={styles.row}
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
  backButton: {
    marginBottom: spacing.sm,
  },
  backButtonText: {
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
  },
  list: {
    padding: spacing.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  cardWrapper: {
    width: '48%',
    marginBottom: spacing.md,
  },
  removeButton: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.error + '20',
    borderRadius: 4,
    alignItems: 'center',
  },
  removeButtonText: {
    ...typography.caption,
    color: colors.error,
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
});

export default FavoritesScreen;

