import React, { useState, useEffect, useMemo } from 'react';
import { View, Image, StyleSheet, TouchableOpacity, useWindowDimensions, Text } from 'react-native';
import { MediaContent } from '../../types/media.types';
import { getThumbnailUrl } from '../../services/api/mediaService';
import { colors, spacing, borderRadius } from '../../utils/theme';
import { useScrollContext } from '../../contexts/ScrollContext';
import { useSelectionContext } from '../../contexts/SelectionContext';
import ImagePlaceholder from './ImagePlaceholder';
import { performanceMonitor } from '../../utils/performanceMonitor';

const THUMBNAIL_ASPECT_RATIO = 1.0; // Square (1:1) aspect ratio for modern gallery

interface ThumbnailItemProps {
  media: MediaContent;
  onPress: (media: MediaContent) => void;
  onLongPress?: (media: MediaContent) => void;
  isVisible?: boolean;
}

/**
 * ThumbnailItem Component - Modern Gallery Style (Instagram/iOS Photos)
 * 
 * 3-column grid with square thumbnails and minimal spacing
 * - Square (1:1) aspect ratio
 * - 2-4px gaps between items
 * - Edge-to-edge layout
 */
// MOUNT COST FIX: Wrap in React.memo to prevent unnecessary re-renders during scroll
// This reduces mount/unmount costs that contribute to 641ms swipe delay
const ThumbnailItem: React.FC<ThumbnailItemProps> = React.memo(({
  media,
  onPress,
  onLongPress,
  isVisible = true,
}) => {
  const { width } = useWindowDimensions();
  const numColumns = 3;
  const horizontalPadding = spacing.sm * 2; // 8px left + 8px right = 16px total
  const horizontalGap = 2; // 2px gap between columns (space-between handles this)
  const totalGaps = horizontalGap * (numColumns - 1); // 2 gaps for 3 columns = 4px
  const availableWidth = width - horizontalPadding - totalGaps;
  const THUMBNAIL_WIDTH = Math.max(100, availableWidth / numColumns); // Ensure minimum 100px width
  const THUMBNAIL_HEIGHT = THUMBNAIL_WIDTH * THUMBNAIL_ASPECT_RATIO; // Square (1:1)

  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(true); // Start loading immediately
  
  // Get scroll state from context for performance optimization
  const { isFastScrolling } = useScrollContext();
  
  // Get selection context
  const {
    isSelectionMode,
    selectionMode,
    isSelected,
    toggleSelection,
  } = useSelectionContext();
  
  // Check if this item is selected
  const selected = isSelectionMode && selectionMode === 'media' && isSelected(media.id);
  
  // Get thumbnail URL
  const thumbnailUrl = getThumbnailUrl(media.thumbnailPath);
  
  // Debug: Log image URL and rendering state (only on mount, reduced frequency)
  useEffect(() => {
    // Only log occasionally in dev mode to reduce console spam
    if (__DEV__ && Math.random() < 0.1) { // Log 10% of mounts
      console.log('🖼️ ThumbnailItem mounted:', {
        mediaId: media.id,
        thumbnailPath: media.thumbnailPath,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only log on mount

  // JERKY SCROLL FIX: Always load images immediately (no delay during fast scroll)
  // The delay was causing jerky feeling - images should be ready when scrolling, not after
  // With virtualization fixes (windowSize, removeClippedSubviews=false), mount delays are eliminated
  // So we can safely load all images immediately without causing performance issues
  useEffect(() => {
    // Always load images immediately - no delay during fast scroll
    // This prevents the jerky "content pop-in" feeling
    setShouldLoad(true);
  }, []); // Only run once on mount - no dependency on isFastScrolling
  
  // CRITICAL FIX: Ensure images load after component mounts (fallback)
  useEffect(() => {
    // If shouldLoad is still false after 500ms, force it to true
    // This ensures images load even if isFastScrolling gets stuck
    const fallbackTimer = setTimeout(() => {
      if (!shouldLoad && !imageLoaded) {
        setShouldLoad(true);
      }
    }, 500);
    
    return () => clearTimeout(fallbackTimer);
  }, [shouldLoad, imageLoaded]);

  // JERKY SCROLL FIX: Don't show placeholder during fast scroll (causes jerky pop-in)
  // Since shouldLoad is always true now, placeholder should only show before image loads
  // This ensures images start loading immediately and appear as soon as ready
  const showPlaceholder = useMemo(() => {
    // Only show placeholder if image hasn't loaded yet AND not currently loading
    // No longer checking isFastScrolling to prevent delayed image appearance
    return !imageLoaded && !imageError && !shouldLoad;
  }, [imageLoaded, imageError, shouldLoad]);

  // Image error handling
  const handleImageError = (error: any) => {
    console.error('❌ Image load failed:', {
      mediaId: media.id,
      thumbnailUrl,
      error: error?.nativeEvent || error,
      thumbnailPath: media.thumbnailPath,
    });
    setImageError(true);
    setImageLoaded(false);
  };

  // Image load handler
  const handleImageLoad = () => {
    if (__DEV__) {
      console.log('✅ Image loaded successfully:', media.id);
    }
    setImageLoaded(true);
    
    // Performance monitoring: Track image load completion (with title)
    if (thumbnailUrl) {
      performanceMonitor.trackImageLoadEnd(media.id, media.title);
    }
  };

  const handlePress = () => {
    if (isSelectionMode && selectionMode === 'media') {
      // In selection mode, toggle selection instead of opening media
      toggleSelection(media.id);
    } else {
      // Normal mode, open media
      onPress(media);
    }
  };

  const handleLongPress = () => {
    if (!isSelectionMode && onLongPress) {
      // Long-press to enter selection mode
      onLongPress(media);
    }
  };

  return (
    <TouchableOpacity
      style={[
        {
          width: THUMBNAIL_WIDTH,
          height: THUMBNAIL_HEIGHT,
        },
        styles.thumbnail,
        selected && styles.thumbnailSelected,
      ]}
      onPress={handlePress}
      onLongPress={handleLongPress}
      activeOpacity={0.7}
    >
      <View style={[styles.imageContainer, selected && styles.imageContainerSelected]}>
        {/* Show placeholder during fast scrolling */}
        {showPlaceholder ? (
          <ImagePlaceholder width={THUMBNAIL_WIDTH} height={THUMBNAIL_HEIGHT} />
        ) : thumbnailUrl && (shouldLoad || imageLoaded) && !imageError ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={[styles.image, selected && styles.imageSelected]}
            resizeMode="cover"
            onError={handleImageError}
            onLoadStart={() => {
              // Performance monitoring: Track image load start (with title)
              performanceMonitor.trackImageLoadStart(media.id, thumbnailUrl, media.title);
            }}
            onLoad={handleImageLoad}
            // Start loading if shouldLoad is true OR image already loaded
          />
        ) : (
          <View style={styles.placeholderImage}>
            <Text style={styles.placeholderIcon}>
              {media.type === 'video' ? '🎬' : '🖼️'}
            </Text>
          </View>
        )}
        
        {/* Selection mode checkbox overlay */}
        {isSelectionMode && selectionMode === 'media' && (
          <View style={styles.checkboxOverlay}>
            <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
              {selected && (
                <Text style={styles.checkmark}>✓</Text>
              )}
            </View>
          </View>
        )}
        
        {/* Optional: Video play icon overlay (hide in selection mode) */}
        {media.type === 'video' && !imageError && !isSelectionMode && (
          <View style={styles.playIconContainer}>
            <View style={styles.playIcon}>
              <View style={styles.playTriangle} />
            </View>
          </View>
        )}
        
        {/* Optional: Premium badge overlay (hide in selection mode) */}
        {media.isPremium && !imageError && !isSelectionMode && (
          <View style={styles.premiumBadge}>
            <View style={styles.premiumDot} />
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}, (prevProps, nextProps) => {
  // MOUNT COST FIX: Custom comparison function for React.memo
  // Only re-render if media.id or isVisible changes (onPress/onLongPress are stable callbacks)
  return (
    prevProps.media.id === nextProps.media.id &&
    prevProps.media.thumbnailPath === nextProps.media.thumbnailPath &&
    prevProps.isVisible === nextProps.isVisible &&
    prevProps.onPress === nextProps.onPress &&
    prevProps.onLongPress === nextProps.onLongPress
  );
});

ThumbnailItem.displayName = 'ThumbnailItem';

const styles = StyleSheet.create({
  thumbnail: {
    marginBottom: 0, // No bottom margin (handled by row margin)
    borderRadius: 6, // Subtle 6px border radius (or fully square: 0)
    overflow: 'hidden',
    backgroundColor: colors.border,
    // Remove shadows/elevation for cleaner, modern look
  },
  thumbnailSelected: {
    borderWidth: 3,
    borderColor: colors.primary,
    elevation: 3,
  },
  imageContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  imageContainerSelected: {
    opacity: 0.7,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageSelected: {
    opacity: 0.8,
  },
  checkboxOverlay: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    zIndex: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.border,
  },
  placeholderIcon: {
    fontSize: 32,
  },
  playIconContainer: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -15 }, { translateY: -15 }],
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftColor: '#fff',
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    marginLeft: 2,
  },
  premiumBadge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: '#fff',
  },
  premiumDot: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
});

export default ThumbnailItem;

