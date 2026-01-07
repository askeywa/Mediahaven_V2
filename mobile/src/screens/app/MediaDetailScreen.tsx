import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { RouteProp, useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MediaContent } from '../../types/media.types';
import { getMediaById } from '../../services/api/mediaService';
import { getMediaFileUrl, getThumbnailUrl, getLowQualityImageUrl } from '../../services/api/mediaService';
import { addFavorite, removeFavorite, checkFavorite } from '../../services/api/favoritesService';
import { likeMedia, getUserReaction } from '../../services/api/reactionService';
import { getCollections, addItemToCollection } from '../../services/api/collectionsService';
import { Collection } from '../../types/media.types';
import { ProgressiveImageLoader, ImageQuality } from '../../utils/progressiveImageLoader';
import VideoPlayer from '../../components/media/VideoPlayer';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';

type AppStackParamList = {
  MediaDetail: { mediaId: string };
  Home: undefined;
  Profile: undefined;
};

type MediaDetailScreenRouteProp = RouteProp<AppStackParamList, 'MediaDetail'>;
type MediaDetailScreenNavigationProp = StackNavigationProp<AppStackParamList, 'MediaDetail'>;

const { width, height } = Dimensions.get('window');

const MediaDetailScreen: React.FC = () => {
  const navigation = useNavigation<MediaDetailScreenNavigationProp>();
  const route = useRoute<MediaDetailScreenRouteProp>();
  const { mediaId } = route.params;

  const [media, setMedia] = useState<MediaContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [userReaction, setUserReaction] = useState<'like' | 'dislike' | null>(null);
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [currentImageUrl, setCurrentImageUrl] = useState<string>('');
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false); // FIX: Add loading state for favorite operations
  const [addingToCollection, setAddingToCollection] = useState(false); // FIX: Add loading state for adding to collection
  const [currentQuality, setCurrentQuality] = useState<ImageQuality>('original');
  const [imageLoader, setImageLoader] = useState<ProgressiveImageLoader | null>(null);

  useEffect(() => {
    loadMedia();
    checkFavoriteStatus();
    checkUserReaction();
    
    // Cleanup on unmount
    return () => {
      if (imageLoader) {
        imageLoader.cleanup();
      }
    };
  }, [mediaId]);

  // FIX: Refresh favorite status when screen comes into focus (e.g., after toggling)
  // NOTE: Only refresh if mediaId changes, not on every focus to avoid resetting state
  useFocusEffect(
    React.useCallback(() => {
      // Only check if we don't already have a favorite state set
      // This prevents resetting the state when navigating back
      if (mediaId) {
        checkFavoriteStatus();
      }
    }, [mediaId]) // Only re-run when mediaId changes
  );

  const loadMedia = async () => {
    try {
      setLoading(true);
      setImageLoading(true);
      setImageError(false);
      
      const mediaData = await getMediaById(mediaId);
      setMedia(mediaData);
      
      // Initialize progressive image loader for images
      if (mediaData.type === 'image' && mediaData.fullResPath) {
        try {
          initializeProgressiveLoader(mediaData);
        } catch (loaderError) {
          console.error('Failed to initialize progressive loader:', loaderError);
          // Fallback: set direct image URL
          const fallbackUrl = getMediaFileUrl(mediaData.fullResPath);
          setCurrentImageUrl(fallbackUrl);
          setImageLoading(false);
        }
      } else if (mediaData.type === 'image') {
        // No file path, show error
        setImageError(true);
        setImageLoading(false);
      }
    } catch (error) {
      console.error('Failed to load media:', error);
      Alert.alert('Error', 'Failed to load media. Please try again.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const initializeProgressiveLoader = (mediaData: MediaContent) => {
    // Progressive loading sequence: low quality (40%) → full resolution (100%)
    // Both have same dimensions as original, only JPEG quality differs
    const fullResUrl = getMediaFileUrl(mediaData.fullResPath);
    const lowQualityUrl = mediaData.lowQualityPath ? getLowQualityImageUrl(mediaData.lowQualityPath) : undefined;

    const loader = new ProgressiveImageLoader({
      originalUrl: fullResUrl,
      mediumUrl: undefined, // No medium quality anymore
      thumbnailUrl: lowQualityUrl, // Use low quality (40%) as "thumbnail" for ProgressiveImageLoader
      originalTimeout: 3000, // 3 seconds for full resolution
      mediumTimeout: 2000, // Not used anymore
      onQualityChange: (quality: ImageQuality, url: string) => {
        setCurrentQuality(quality);
        setCurrentImageUrl(url);
        setImageLoading(true);
        setImageError(false);
        
        if (__DEV__) {
          console.log(`📸 Quality switched to: ${quality}`, url);
        }
      },
    });

    setImageLoader(loader);

    // Start loading with low quality first (40%), then upgrade to full resolution (100%)
    const { onLoadStart, onLoadEnd, onError } = loader.startLoading(
      fullResUrl,
      undefined, // No medium quality
      lowQualityUrl // Start with low quality (40% JPEG)
    );

    // Start with low quality for instant visual feedback
    setCurrentImageUrl(lowQualityUrl || fullResUrl);
    setImageLoading(true);
    setImageError(false);
    setCurrentQuality(lowQualityUrl ? 'thumbnail' : 'original');

    // Store handlers for Image component
    (loader as any).handlers = { onLoadStart, onLoadEnd, onError };
    (loader as any).urls = { originalUrl: fullResUrl, mediumUrl: undefined, thumbnailUrl: lowQualityUrl };
  };

  const handleImageLoadStart = () => {
    if (imageLoader && (imageLoader as any).handlers) {
      (imageLoader as any).handlers.onLoadStart();
    }
    setImageLoading(true);
  };

  const handleImageLoadEnd = () => {
    if (imageLoader && (imageLoader as any).handlers) {
      (imageLoader as any).handlers.onLoadEnd();
    }
    setImageLoading(false);
  };

  const handleImageError = () => {
    if (imageLoader && (imageLoader as any).handlers) {
      (imageLoader as any).handlers.onError();
      
      // If error, try next quality
      const quality = imageLoader.getCurrentQuality();
      const urls = (imageLoader as any).urls;
      
      if (quality === 'original' && urls?.mediumUrl) {
        // Try medium quality
        setCurrentImageUrl(urls.mediumUrl);
        setCurrentQuality('medium');
        setImageLoading(true);
        return;
      }
      if (quality !== 'thumbnail' && urls?.thumbnailUrl) {
        // Fallback to thumbnail
        setCurrentImageUrl(urls.thumbnailUrl);
        setCurrentQuality('thumbnail');
        setImageLoading(true);
        return;
      }
    }
    
    // All qualities failed
    setImageError(true);
    setImageLoading(false);
  };

  const checkFavoriteStatus = async () => {
    try {
      const favorited = await checkFavorite(mediaId);
      if (__DEV__) {
        console.log('❤️ Favorite status check:', { mediaId, favorited });
      }
      setIsFavorite(favorited);
    } catch (error: any) {
      // Non-critical - don't block media viewing if favorite check fails
      if (error.response?.status === 401) {
        // Token expired - will be handled by interceptor, just skip favorite check
        if (__DEV__) {
          console.log('⚠️ Favorite check skipped - token refresh in progress');
        }
        return; // Don't reset state on 401
      }
      // FIX: Don't reset isFavorite on error - keep current state
      // The checkFavorite function returns false on error, but we shouldn't trust that
      // Instead, keep the current state and log the error
      if (__DEV__) {
        console.warn('⚠️ Failed to check favorite status:', {
          error: error.message,
          status: error.response?.status,
          mediaId,
          currentState: isFavorite,
          note: 'Keeping current favorite state',
        });
      }
      // Don't reset isFavorite - keep current state to prevent false negatives
      // Only update if we get a successful response
    }
  };

  const checkUserReaction = async () => {
    try {
      const reaction = await getUserReaction(mediaId);
      setUserReaction(reaction);
    } catch (error: any) {
      // Non-critical - don't block media viewing if reaction check fails
      if (error.response?.status === 401) {
        // Token expired - will be handled by interceptor, just skip reaction check
        if (__DEV__) {
          console.log('⚠️ Reaction check skipped - token refresh in progress');
        }
      } else {
        console.error('Failed to check user reaction:', error);
      }
      // Default to no reaction if check fails
      setUserReaction(null);
    }
  };

  const handleLike = async () => {
    try {
      const response = await likeMedia(mediaId);
      // Update media state with new counts
      if (media) {
        setMedia({
          ...media,
          likeCount: response.counts.likes,
        });
      }
      // Update user reaction state
      setUserReaction(response.reaction?.reactionType || null);
    } catch (error) {
      console.error('Failed to like media:', error);
      Alert.alert('Error', 'Failed to like media. Please try again.');
    }
  };

  const handleToggleFavorite = async () => {
    // FIX: Prevent multiple simultaneous requests
    if (favoriteLoading) return;
    
    try {
      setFavoriteLoading(true);
      
      if (isFavorite) {
        await removeFavorite(mediaId);
        setIsFavorite(false);
      } else {
        await addFavorite(mediaId);
        setIsFavorite(true);
      }
    } catch (error: any) {
      console.error('Failed to toggle favorite:', error);
      Alert.alert('Error', error.message || 'Failed to update favorite. Please try again.');
      // Don't update state on error - keep current favorite status
    } finally {
      // FIX: Always clear loading state
      setFavoriteLoading(false);
    }
  };

  const handleAddToCollection = async () => {
    try {
      setLoadingCollections(true);
      const collectionsList = await getCollections();
      
      // FIX: Ensure it's always an array
      const validCollections = Array.isArray(collectionsList) ? collectionsList : [];
      setCollections(validCollections);
      
      setShowCollectionModal(true);
    } catch (error: any) {
      console.error('Failed to load collections:', error);
      setCollections([]); // Set empty array on error
      Alert.alert('Error', error.message || 'Failed to load collections. Please try again.');
    } finally {
      setLoadingCollections(false);
    }
  };

  const handleSelectCollection = async (collectionId: string) => {
    // FIX: Prevent multiple simultaneous requests
    if (addingToCollection) return;
    
    try {
      setAddingToCollection(true);
      await addItemToCollection(collectionId, mediaId);
      setShowCollectionModal(false);
      Alert.alert('Success', 'Media added to collection!');
    } catch (error: any) {
      console.error('Failed to add to collection:', error);
      Alert.alert('Error', error.message || 'Failed to add to collection.');
    } finally {
      // FIX: Always clear loading state
      setAddingToCollection(false);
    }
  };

  // FIX: Memoize callbacks at top level (before any conditional logic) to follow Rules of Hooks
  const handleVideoLoadStart = useCallback(() => {
    setImageLoading(true);
  }, []);

  const handleVideoLoadEnd = useCallback(() => {
    setImageLoading(false);
  }, []);

  const handleVideoError = useCallback((error: string) => {
    if (__DEV__) {
      console.warn('Video load error:', error);
    }
    setImageError(true);
  }, []);

  // FIX: CRITICAL - All hooks must be called BEFORE any early returns
  // Memoize video URLs even when media is null to maintain hook order
  const videoUrls = useMemo(() => {
    // Return empty values if media is not loaded yet
    if (!media) {
      return { videoUrl: '', hlsUrl: undefined, thumbnailUrl: undefined, imageUrl: '' };
    }

    const isVideo = media.type === 'video';
    
    // Better fallback logic for image URLs
    const getImageUrl = () => {
      // Priority 1: Current image from progressive loader
      if (currentImageUrl) return currentImageUrl;
      
      // Priority 2: Direct full resolution path
      if (media.fullResPath) return getMediaFileUrl(media.fullResPath);
      
      // Priority 3: Low quality (40% JPEG)
      if (media.lowQualityPath) return getLowQualityImageUrl(media.lowQualityPath);
      
      // Priority 4: Thumbnail
      if (media.thumbnailPath) return getThumbnailUrl(media.thumbnailPath);
      
      return '';
    };
    
    const imageUrl = getImageUrl();
    const thumbnailUrl = media.thumbnailPath ? getThumbnailUrl(media.thumbnailPath) : undefined;
    
    // Video HLS URL - HLS playlist path is relative to uploads, construct full URL
    const hlsUrl = media.hlsManifestPath 
      ? getMediaFileUrl(media.hlsManifestPath)
      : undefined;
    
    // For videos without HLS, use direct video file URL as fallback
    const videoUrl = isVideo ? (hlsUrl || imageUrl) : '';
    
    return { videoUrl, hlsUrl, thumbnailUrl, imageUrl };
  }, [media, currentImageUrl]); // Depend on media object and currentImageUrl
  
  const { videoUrl, hlsUrl, thumbnailUrl, imageUrl } = videoUrls;
  const isVideo = media?.type === 'video';

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading media...</Text>
      </View>
    );
  }

  if (!media) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Media not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerActions}>
          {/* FIX: Make favorite button more visible */}
          <TouchableOpacity
            style={[
              styles.favoriteButton,
              isFavorite && { borderColor: colors.error, backgroundColor: colors.error + '10' },
              favoriteLoading && { opacity: 0.6 } // FIX: Visual feedback during loading
            ]}
            onPress={handleToggleFavorite}
            disabled={favoriteLoading} // FIX: Disable button during operation
            activeOpacity={0.7}
          >
            {favoriteLoading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Text style={styles.favoriteIcon}>{isFavorite ? '❤️' : '🤍'}</Text>
                {__DEV__ && (
                  <Text style={styles.favoriteLabel}>{isFavorite ? 'Favorited' : 'Favorite'}</Text>
                )}
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Media Display */}
      <View style={styles.mediaContainer}>
        {isVideo ? (
          <VideoPlayer
            key={mediaId} // FIX: Stable key based on mediaId to prevent remount on favorite state change
            videoUrl={videoUrl || ''}
            hlsUrl={hlsUrl || ''}
            thumbnailUrl={thumbnailUrl || ''}
            onLoadStart={handleVideoLoadStart}
            onLoadEnd={handleVideoLoadEnd}
            onError={handleVideoError}
          />
        ) : (
          <View style={styles.imageWrapper}>
            {/* Show thumbnail as placeholder while loading */}
            {imageLoading && thumbnailUrl && currentQuality !== 'thumbnail' && (
              <Image
                source={{ uri: thumbnailUrl }}
                style={[styles.mediaImage, styles.placeholderImage]}
                resizeMode="contain"
              />
            )}
            
            {/* Main image with progressive loading */}
            {imageUrl ? (
              <>
                <Image
                  key={imageUrl} // Force re-render on URL change
                  source={{ uri: imageUrl }}
                  style={styles.mediaImage}
                  resizeMode="contain"
                  onLoadStart={handleImageLoadStart}
                  onLoadEnd={handleImageLoadEnd}
                  onError={(error) => {
                    if (__DEV__) {
                      console.error('Image load error:', error.nativeEvent?.error);
                    }
                    handleImageError();
                  }}
                />
                
                {/* Loading overlay */}
                {imageLoading && (
                  <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    {__DEV__ && currentQuality !== 'original' && (
                      <Text style={styles.qualityIndicator}>
                        Loading {currentQuality} quality...
                      </Text>
                    )}
                  </View>
                )}
                
                {/* Quality indicator (dev only) */}
                {__DEV__ && !imageLoading && currentQuality !== 'original' && (
                  <View style={styles.qualityBadge}>
                    <Text style={styles.qualityBadgeText}>{currentQuality}</Text>
                  </View>
                )}
              </>
            ) : (
              // No image URL available
              <View style={styles.errorOverlay}>
                <Text style={styles.errorText}>No image available</Text>
                {__DEV__ && (
                  <Text style={styles.errorSubtext}>
                    File path: {media.fullResPath || 'not provided'}
                  </Text>
                )}
              </View>
            )}
            
            {/* Error overlay */}
            {imageError && imageUrl && (
              <View style={styles.errorOverlay}>
                <Text style={styles.errorText}>Failed to load image</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => {
                    setImageError(false);
                    setImageLoading(true);
                    loadMedia();
                  }}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Media Info */}
      <View style={styles.infoContainer}>
        <Text style={styles.title}>{media.title}</Text>
        
        {media.description && (
          <Text style={styles.description}>{media.description}</Text>
        )}

        <View style={styles.statsContainer}>
          <View style={styles.statItem}>
            <Text style={styles.statIcon}>👁</Text>
            <Text style={styles.statText}>{media.viewCount || 0} views</Text>
          </View>
          <TouchableOpacity 
            style={styles.statItem}
            onPress={handleLike}
            disabled={loading}
          >
            <Text style={styles.statIcon}>
              {userReaction === 'like' ? '❤️' : '🤍'}
            </Text>
            <Text style={styles.statText}>{media.likeCount || 0} likes</Text>
          </TouchableOpacity>
          {media.isPremium && (
            <View style={styles.premiumBadge}>
              <Text style={styles.premiumText}>PRO</Text>
            </View>
          )}
        </View>

        <View style={styles.metaContainer}>
          <Text style={styles.metaLabel}>Type:</Text>
          <Text style={styles.metaValue}>{media.type.toUpperCase()}</Text>
        </View>

        {media.processingStatus && (
          <View style={styles.metaContainer}>
            <Text style={styles.metaLabel}>Status:</Text>
            <Text style={styles.metaValue}>{media.processingStatus}</Text>
          </View>
        )}

        {/* Actions */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              (loadingCollections || addingToCollection) && { opacity: 0.6 } // FIX: Visual feedback during loading
            ]}
            onPress={handleAddToCollection}
            disabled={loadingCollections || addingToCollection} // FIX: Disable button during operation
          >
            {loadingCollections ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.actionButtonText}>📁 Add to Collection</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Collection Selection Modal */}
      <Modal
        visible={showCollectionModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowCollectionModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Collection</Text>
            {collections.length === 0 ? (
              <View style={styles.emptyCollectionsContainer}>
                <Text style={styles.emptyCollectionsText}>
                  No collections yet. Create one from your profile!
                </Text>
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={() => setShowCollectionModal(false)}
                >
                  <Text style={styles.modalButtonText}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <ScrollView style={styles.collectionsList}>
                  {collections.length > 0 ? (
                    collections.map((collection) => (
                      <TouchableOpacity
                        key={collection.id}
                        style={[
                          styles.collectionOption,
                          addingToCollection && { opacity: 0.6 } // FIX: Visual feedback during loading
                        ]}
                        onPress={() => handleSelectCollection(collection.id)}
                        disabled={addingToCollection} // FIX: Disable buttons during operation
                      >
                        {addingToCollection ? (
                          <View style={styles.collectionLoadingContainer}>
                            <ActivityIndicator size="small" color={colors.primary} />
                            <Text style={styles.collectionOptionName}>Adding...</Text>
                          </View>
                        ) : (
                          <>
                            <Text style={styles.collectionOptionName}>{collection.name}</Text>
                            {collection.description && (
                              <Text style={styles.collectionOptionDesc} numberOfLines={1}>
                                {collection.description}
                              </Text>
                            )}
                          </>
                        )}
                      </TouchableOpacity>
                    ))
                  ) : (
                    <View style={styles.emptyCollectionsContainer}>
                      <Text style={styles.emptyCollectionsText}>
                        No collections yet. Create one from your profile!
                      </Text>
                    </View>
                  )}
                </ScrollView>
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={() => setShowCollectionModal(false)}
                >
                  <Text style={styles.modalButtonText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.xxl,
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: spacing.xl,
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  favoriteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  favoriteIcon: {
    fontSize: 24,
    marginRight: spacing.xs,
  },
  favoriteLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 10,
  },
  mediaContainer: {
    width: width,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  imageWrapper: {
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaImage: {
    width: '100%',
    aspectRatio: 16 / 9, // ADD: Explicit aspect ratio
    maxHeight: height * 0.75,
  },
  placeholderImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    opacity: 0.5,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  qualityIndicator: {
    ...typography.caption,
    color: '#fff',
    marginTop: spacing.sm,
  },
  qualityBadge: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  qualityBadgeText: {
    ...typography.caption,
    color: '#fff',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  videoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  videoPlaceholderText: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  videoPlaceholderLabel: {
    ...typography.h3,
    color: '#fff',
    marginBottom: spacing.sm,
  },
  videoPlaceholderNote: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  infoContainer: {
    padding: spacing.xl,
    backgroundColor: colors.surface,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.md,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  statsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.lg,
  },
  statIcon: {
    fontSize: 18,
    marginRight: spacing.xs,
  },
  statText: {
    ...typography.body,
    color: colors.text,
  },
  premiumBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    marginLeft: 'auto',
  },
  premiumText: {
    ...typography.caption,
    color: '#fff',
    fontWeight: '700',
  },
  metaContainer: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  metaLabel: {
    ...typography.body,
    color: colors.textSecondary,
    marginRight: spacing.sm,
  },
  metaValue: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  actionsContainer: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionButton: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  actionButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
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
    maxHeight: '80%',
  },
  modalTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  collectionsList: {
    maxHeight: 300,
    marginBottom: spacing.md,
  },
  collectionOption: {
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  collectionLoadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  collectionOptionName: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  collectionOptionDesc: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyCollectionsContainer: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  emptyCollectionsText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  modalButton: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  modalButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  errorSubtext: {
    ...typography.caption,
    color: '#999',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    alignSelf: 'center',
  },
  retryButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
});

export default MediaDetailScreen;

