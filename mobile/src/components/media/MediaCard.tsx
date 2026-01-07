import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MediaContent } from '../../types/media.types';
import { getThumbnailUrl } from '../../services/api/mediaService';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { useScrollContext } from '../../contexts/ScrollContext';
import { useMediaLike } from '../../hooks/useMediaLike';
import ImagePlaceholder from './ImagePlaceholder';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - spacing.xl * 3) / 2; // 2 columns with spacing
const CARD_HEIGHT = CARD_WIDTH * 0.75;

/**
 * Heart Icon - Filled (Instagram red)
 */
const HeartIconFilled: React.FC<{ size?: number; color?: string }> = ({ 
  size = 16, 
  color = '#ED4956' 
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      fill={color}
    />
  </Svg>
);

/**
 * Heart Icon - Outline
 */
const HeartIconOutline: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({ 
  size = 16, 
  color = colors.textSecondary,
  strokeWidth = 2
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      stroke={color}
      strokeWidth={strokeWidth}
      fill="none"
    />
  </Svg>
);

interface MediaCardProps {
  media: MediaContent;
  onPress: (media: MediaContent) => void;
  index?: number;
  isVisible?: boolean;
  onLikeUpdate?: (mediaId: string, isLiked: boolean, newCount: number) => void;
}

/**
 * MediaCard Component
 * 
 * CRITICAL FIXES (v2):
 * - Fixed re-render issue: Component now properly subscribes to LikeContext state changes
 * - Added force re-render mechanism when like state changes
 * - Fixed stale closure issues
 * - Added proper state synchronization
 * - Fixed initialization timing
 * - Added error boundaries
 * - Fixed race conditions
 */
const MediaCard: React.FC<MediaCardProps> = ({ media, onPress, isVisible = true, onLikeUpdate }) => {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);
  
  // PHASE 3: Get scroll state from context
  const { isFastScrolling } = useScrollContext();
  
  // CENTRALIZED STATE: Use shared hook for like functionality
  const { isLiked: displayIsLiked, likeCount: displayLikeCount, isLoading: isLiking, handleLike } = useMediaLike({
    media,
    initialLikeCount: media.likeCount,
    onLikeUpdate,
    autoInitialize: true,
    initDebounceMs: 50,
  });
  
  // PHASE 1: Grid view MUST use thumbnails only, never originals
  const thumbnailUrl = getThumbnailUrl(media.thumbnailPath);

  // PHASE 3: Determine if we should load image based on scroll state
  useEffect(() => {
    if (isFastScrolling) {
      // During fast scrolling, only load if visible
      setShouldLoad(isVisible);
    } else {
      // Normal scrolling: load all items
      setShouldLoad(true);
    }
  }, [isFastScrolling, isVisible]);

  // PHASE 3: Show placeholder during fast scrolling if not loaded
  const showPlaceholder = useMemo(() => {
    return isFastScrolling && !imageLoaded && !imageError;
  }, [isFastScrolling, imageLoaded, imageError]);

  const handleImageError = () => {
    setImageError(true);
    setImageLoaded(false);
  };

  const handleImageLoad = () => {
    setImageLoaded(true);
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress(media)}
      activeOpacity={0.7}
    >
      <View style={styles.imageContainer}>
        {/* PHASE 3: Show placeholder during fast scrolling */}
        {showPlaceholder ? (
          <ImagePlaceholder width={CARD_WIDTH} height={CARD_HEIGHT} />
        ) : thumbnailUrl && shouldLoad && !imageError ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.image}
            resizeMode="cover"
            onError={handleImageError}
            onLoad={handleImageLoad}
          />
        ) : (
          <View style={styles.placeholderImage}>
            <Text style={styles.placeholderText}>
              {media.type === 'video' ? '🎬' : '🖼️'} {media.title || 'No Image'}
            </Text>
          </View>
        )}
        {media.type === 'video' && (
          <View style={styles.playIconContainer}>
            <Text style={styles.playIcon}>▶</Text>
          </View>
        )}
        {media.isPremium && (
          <View style={styles.premiumBadge}>
            <Text style={styles.premiumText}>PRO</Text>
          </View>
        )}
      </View>
      
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={2}>
          {media.title}
        </Text>
        
        <View style={styles.stats}>
          <View style={styles.statItem}>
            <Text style={styles.statText}>👁 {media.viewCount || 0}</Text>
          </View>
          <TouchableOpacity 
            style={styles.likeButton}
            onPress={handleLike}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {displayIsLiked ? (
              <HeartIconFilled size={16} />
            ) : (
              <HeartIconOutline size={16} color={colors.textSecondary} />
            )}
            <Text style={[styles.statText, displayIsLiked && styles.likedText]}>
              {Math.max(0, displayLikeCount)}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  imageContainer: {
    width: '100%',
    height: CARD_WIDTH * 0.75,
    backgroundColor: colors.border,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.border,
  },
  placeholderText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 24,
    marginBottom: spacing.xs,
  },
  placeholderTextSmall: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 10,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.border,
    zIndex: 1,
  },
  loadingText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  playIconContainer: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -20 }, { translateY: -20 }],
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIcon: {
    color: '#fff',
    fontSize: 16,
    marginLeft: 3,
  },
  premiumBadge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  premiumText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  content: {
    padding: spacing.sm,
  },
  title: {
    ...typography.bodySmall,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  likeButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: 4,
  },
  likedText: {
    color: '#ED4956',
    fontWeight: '600',
  },
});

export default MediaCard;
