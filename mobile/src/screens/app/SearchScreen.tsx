import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MediaContent } from '../../types/media.types';
import { searchMedia } from '../../services/api/mediaService';
import MediaCard from '../../components/media/MediaCard';
import { colors, spacing, typography } from '../../utils/theme';

type RootStackParamList = {
  SearchMain: undefined;
  MediaDetail: { mediaId: string };
  MediaSwiper: {
    mediaItems: MediaContent[];
    initialIndex: number;
    context: 'gallery' | 'favorites' | 'collection' | 'search';
    searchQuery?: string;
  };
};

type SearchScreenNavigationProp = StackNavigationProp<RootStackParamList>;

const SearchScreen: React.FC = () => {
  const navigation = useNavigation<SearchScreenNavigationProp>();
  const [searchQuery, setSearchQuery] = useState('');
  const [media, setMedia] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const performSearch = useCallback(async (query: string, pageNum: number = 1, refresh: boolean = false) => {
    if (!query.trim()) {
      setMedia([]);
      setHasSearched(false);
      return;
    }

    try {
      if (refresh) {
        setRefreshing(true);
        setPage(1);
      } else if (pageNum === 1) {
        setLoading(true);
      }

      setError(null);

      const response = await searchMedia(query.trim(), {
        page: pageNum,
        limit: 20,
        sortBy: 'upload_date',
        sortOrder: 'DESC',
      });

      if (refresh || pageNum === 1) {
        setMedia(response.media);
      } else {
        setMedia((prev) => [...prev, ...response.media]);
      }

      setHasMore(response.pagination.page < response.pagination.totalPages);
      setPage(pageNum);
      setHasSearched(true);
    } catch (err: any) {
      console.error('Failed to search media:', err);
      setError(err.message || 'Failed to search media');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleSearch = useCallback(() => {
    if (searchQuery.trim()) {
      performSearch(searchQuery.trim(), 1, true);
    } else {
      setMedia([]);
      setHasSearched(false);
    }
  }, [searchQuery, performSearch]);

  const handleLoadMore = () => {
    if (!loading && hasMore && searchQuery.trim()) {
      performSearch(searchQuery.trim(), page + 1);
    }
  };

  const handleRefresh = () => {
    if (searchQuery.trim()) {
      performSearch(searchQuery.trim(), 1, true);
    }
  };

  const handleMediaPress = (item: MediaContent) => {
    // Find index of tapped item in media array
    const index = media.findIndex((m) => m.id === item.id);
    
    if (index >= 0) {
      // Navigate to MediaSwiper with full context
      navigation.navigate('MediaSwiper', {
        mediaItems: media,
        initialIndex: index,
        context: 'search',
        searchQuery: searchQuery.trim() || undefined,
      });
    } else {
      // Fallback: If item not found, use MediaDetail (legacy)
      navigation.navigate('MediaDetail', { mediaId: item.id });
    }
  };

  const renderItem = ({ item }: { item: MediaContent }) => (
    <MediaCard media={item} onPress={handleMediaPress} />
  );

  const renderFooter = () => {
    if (!loading || page === 1) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  };

  const renderEmpty = () => {
    if (loading) return null;
    if (!hasSearched) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🔍</Text>
          <Text style={styles.emptyText}>Search for media</Text>
          <Text style={styles.emptySubtext}>Type something to find images and videos</Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          {error || 'No results found'}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Search</Text>
        
        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search media..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => {
                setSearchQuery('');
                setMedia([]);
                setHasSearched(false);
              }}
            >
              <Text style={styles.clearButtonText}>✕</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={loading}
          >
            <Text style={styles.searchButtonText}>🔍</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && page === 1 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Searching...</Text>
        </View>
      ) : (
        <FlatList
          data={media}
          renderItem={renderItem}
          keyExtractor={(item, index) => item.id || `media-${index}`}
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
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={renderEmpty}
        />
      )}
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
    marginBottom: spacing.md,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  searchButton: {
    padding: spacing.sm,
    marginLeft: spacing.xs,
  },
  searchButtonText: {
    fontSize: 20,
  },
  clearButton: {
    padding: spacing.xs,
    marginRight: spacing.xs,
  },
  clearButtonText: {
    ...typography.body,
    color: colors.textSecondary,
    fontSize: 18,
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
    justifyContent: 'center',
    flex: 1,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

export default SearchScreen;

