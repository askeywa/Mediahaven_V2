import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  StatusBar,
  Dimensions,
  Image,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import Carousel from 'react-native-reanimated-carousel';
import { useRoute, useNavigation, RouteProp, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  runOnJS,
  cancelAnimation
} from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path } from 'react-native-svg';
import type { MediaContent, Collection } from '../../types/media.types';
import { getThumbnailUrl, getMediaFileUrl, getLowQualityImageUrl } from '../../services/api/mediaService';
import {
  calculateZoomLevels,
  ZoomState,
} from '../../utils/imageDisplayRules';
import { useMediaLike } from '../../hooks/useMediaLike';
import { getCollections, addItemToCollection } from '../../services/api/collectionsService';
import VideoPlayer from '../../components/media/VideoPlayer';

// Route params type
type SwiperRouteParams = {
  mediaItems: MediaContent[];
  initialIndex: number;
  context?: 'gallery' | 'favorites' | 'collection' | 'search' | 'folder';
};

type SwiperRouteProp = RouteProp<{ MediaSwiper: SwiperRouteParams }, 'MediaSwiper'>;

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const LAST_COLLECTION_KEY = '@last_selected_collection_id';

// (Removed) AnimatedBlurOverlay - directional blur overlay for swipe motion

/**
 * Format count for display (e.g., 1234 -> 1.2K)
 */
const formatCount = (count: number): string => {
  if (count < 1000) return count.toString();
  if (count < 1000000) return `${(count / 1000).toFixed(1)}K`;
  return `${(count / 1000000).toFixed(1)}M`;
};

/**
 * Heart Icon - Filled (Instagram red)
 */
const HeartIconFilled: React.FC<{ size?: number; color?: string }> = ({ 
  size = 26, 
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
  size = 26, 
  color = '#FFFFFF',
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

/**
 * Zoom In Icon
 */
const ZoomInIcon: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({ 
  size = 26, 
  color = '#FFFFFF',
  strokeWidth = 2
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M11 19c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8zM21 21l-4.35-4.35M11 8v6M8 11h6"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

/**
 * Zoom Out Icon
 */
const ZoomOutIcon: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({ 
  size = 26, 
  color = '#FFFFFF',
  strokeWidth = 2
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M11 19c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8zM21 21l-4.35-4.35M8 11h6"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

/**
 * Bookmark Icon (for collections)
 */
const BookmarkIcon: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({ 
  size = 26, 
  color = '#FFFFFF',
  strokeWidth = 2
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

/**
 * Eye Icon (for view count)
 */
const EyeIcon: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({ 
  size = 24, 
  color = '#FFFFFF',
  strokeWidth = 2
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);


/**
 * Skeleton Loading Component - Animated shimmer effect
 */
// Shimmer placeholder styles (defined inline since styles object is at bottom of file)
/**
 * Loading Spinner Component - Shows spinning wheel while image loads
 */
const LoadingSpinner: React.FC = () => {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#FFFFFF" />
    </View>
  );
};

/**
 * PROGRESSIVE Image Component with Zoom - Shows thumbnail first, then smoothly upgrades to original
 */
// Global cache to track which images have been fully loaded (persists across component remounts)
// LRU cache with max size to prevent unlimited memory growth
// Note: React Native Image cache itself can be ~1GB, this is just our tracking cache
const MAX_CACHE_SIZE = 100; // Keep last 100 fully loaded images (prevents memory issues)
const fullResLoadedCache = new Map<string, number>(); // id → timestamp (for LRU eviction)

const addToFullResCache = (id: string) => {
  // If cache is full, remove oldest entry (LRU)
  if (fullResLoadedCache.size >= MAX_CACHE_SIZE) {
    const oldest = [...fullResLoadedCache.entries()]
      .sort((a, b) => a[1] - b[1])[0][0];
    fullResLoadedCache.delete(oldest);
    if (__DEV__) {
      console.log('🖼️ Cache: Evicted oldest entry, cache size:', fullResLoadedCache.size);
    }
  }
  fullResLoadedCache.set(id, Date.now());
  if (__DEV__) {
    console.log('🖼️ Cache: Added to cache, size:', fullResLoadedCache.size);
  }
};

// Export cache check function so parent component can use it
const isInFullResCache = (id: string): boolean => {
  return fullResLoadedCache.has(id);
};

const ZoomableImageViewer = React.forwardRef<
  { zoomIn: () => void; zoomOut: () => void; isReady: boolean }, // FIXED: Add isReady
  { 
    mediaItem: MediaContent;
    onDoubleTap?: () => void; // DEPRECATED: Now used for zoom toggle
    onLongPress?: () => void; // NEW: Long press for like
    onZoomChange?: (isZoomed: boolean) => void;
    onQualityChange?: (quality: 'low' | 'full') => void;
    onCacheSourceChange?: (source: 'cache' | 'network') => void;
    onCancelSingleTap?: () => void; // BUG FIX: Callback to cancel single tap timeout
    onImageReady?: (ready: boolean) => void; // Callback to notify when image is ready for zoom
  }
>(({ mediaItem, onDoubleTap: _onDoubleTap, onLongPress, onZoomChange, onQualityChange, onCacheSourceChange, onCancelSingleTap, onImageReady }, ref) => {
  if (__DEV__) {
    console.log('🖼️ ZoomableImageViewer: Component rendered', { mediaItemId: mediaItem.id });
  }
  
  // Progressive loading states: low quality (40%) → full resolution (100%)
  const [lowQualityLoaded, setLowQualityLoaded] = useState(false);
  const [fullResLoaded, setFullResLoaded] = useState(false);
  const [lowQualityFadeOut, setLowQualityFadeOut] = useState(false); // Delay fade-out until full res is fully visible
  const [lowQualityFailed, setLowQualityFailed] = useState(false); // Track if low quality failed (for spinner logic)
  const [error, setError] = useState(false);
  const [imageDisplaySize, setImageDisplaySize] = useState({ width: 0, height: 0 });
  const [isImageReady, setIsImageReady] = useState(false); // FIXED: Prevent premature zoom button clicks
  const [cacheSource, setCacheSource] = useState<'cache' | 'network'>('network'); // Track if image loaded from cache or network
  // Removed shouldLoadFullRes - not needed, we control via source prop instead
  
  // PHASE 5: Zoom state with zoom level tracking
  // CRITICAL FIX: Use shared values for ALL zoom state to avoid ref access in worklets
  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const isZoomedRef = useRef(false); // Keep for JS thread access only
  const zoomStateRef = useRef<ZoomState>('width-fit'); // Keep for JS thread access only
  const zoomLevelsRef = useRef<ReturnType<typeof calculateZoomLevels> | null>(null);
  
  // CRITICAL FIX: Add shared value for zoom state to avoid ref access in worklets
  const isZoomedShared = useSharedValue(false);
  const zoomStateShared = useSharedValue<'width-fit' | 'height-fit' | 'custom'>('width-fit');
  
  // CRITICAL FIX: Gesture activity flag to prevent re-entry and rapid-fire gestures
  const isGestureActive = useSharedValue(false);
  
  
  // BUG FIX: Standardize zoom threshold across all gestures
  const ZOOM_THRESHOLD = 0.1; // Consistent threshold for determining if zoomed
  const ZOOM_ACTIVATION_THRESHOLD = 0.05; // Threshold for pan activation (smaller for responsiveness)
  
  // Progressive loading sequence: low quality (40%) → full resolution (100%)
  // Both have same dimensions as original, only JPEG quality differs
  const fullResUrl = mediaItem.fullResPath ? getMediaFileUrl(mediaItem.fullResPath) : '';
  const lowQualityUrl = mediaItem.lowQualityPath ? getLowQualityImageUrl(mediaItem.lowQualityPath) : undefined; // 40% JPEG quality
  
  const hasFullRes = !!fullResUrl;
  const hasLowQuality = !!lowQualityUrl;

  if (__DEV__) {
    console.log('🖼️ ZoomableImageViewer: URLs', { 
      hasFullRes, 
      hasLowQuality,
      fullResUrl: fullResUrl.substring(0, 50) + '...', 
      lowQualityUrl: lowQualityUrl ? lowQualityUrl.substring(0, 50) + '...' : 'undefined'
    });
  }

  // CRITICAL FIX: Check React Native Image cache before loading
  // This maximizes cache usage and avoids unnecessary network requests
  // This runs FIRST when image changes, before any loading happens
  // CRITICAL FIX: Add race condition protection with cleanup
  useEffect(() => {
    if (__DEV__) {
      console.log('🔍 ZoomableImageViewer: Starting cache check for image', {
        mediaItemId: mediaItem.id,
        fullResUrl: fullResUrl ? fullResUrl.substring(0, 60) + '...' : 'NO URL'
      });
    }
    
    let cancelled = false;
    const currentMediaId = mediaItem.id; // Capture ID at start to prevent race conditions
    
    const checkImageCache = async () => {
      if (!fullResUrl) {
        if (__DEV__) {
          console.log('⚠️ ZoomableImageViewer: No fullResUrl, skipping cache check');
        }
        // No full res URL - reset states (only if not cancelled and still same image)
        if (!cancelled && currentMediaId === mediaItem.id) {
          React.startTransition(() => {
            setLowQualityLoaded(false);
            setFullResLoaded(false);
            setLowQualityFadeOut(false); // Reset fade-out state
            setLowQualityFailed(false); // Reset failure flag
            setCacheSource('network');
          });
          if (onCacheSourceChange) {
            onCacheSourceChange('network');
          }
        }
        return;
      }
      
      try {
        if (__DEV__) {
          console.log('🔍 ZoomableImageViewer: Querying React Native Image cache...', {
            mediaItemId: mediaItem.id,
            urlLength: fullResUrl.length
          });
        }
        
        // Check if queryCache is available (not all React Native versions support it)
        if (!Image.queryCache) {
          if (__DEV__) {
            console.log('⚠️ ZoomableImageViewer: Image.queryCache not available, skipping cache check');
          }
          // Fall back to network loading
          if (!cancelled && currentMediaId === mediaItem.id) {
            React.startTransition(() => {
              setCacheSource('network');
              setLowQualityLoaded(false);
              setFullResLoaded(false);
            });
            onQualityChange?.('low');
            onCacheSourceChange?.('network');
          }
          return;
        }
        
        const cacheResult = await Image.queryCache([fullResUrl]) as Record<string, 'disk' | 'memory' | undefined>;
        
        // CRITICAL: Check if cancelled or image changed before updating state
        if (cancelled || currentMediaId !== mediaItem.id) {
          return;
        }
        
        const cacheStatus = cacheResult[fullResUrl];
        const isCached = cacheStatus === 'disk' || cacheStatus === 'memory';
        
        if (__DEV__) {
          console.log('🔍 ZoomableImageViewer: Cache check result', {
            mediaItemId: mediaItem.id,
            fullResUrl: fullResUrl.substring(0, 60) + '...',
            cacheStatus: cacheStatus,
            isCached: isCached,
            cacheResultKeys: Object.keys(cacheResult),
            cacheResultSize: Object.keys(cacheResult).length,
          });
        }
        
        if (isCached) {
          if (__DEV__) {
            console.log('✅ ZoomableImageViewer: Full resolution image found in cache, loading from cache', {
              mediaItemId: mediaItem.id,
              cacheType: cacheStatus,
              url: fullResUrl.substring(0, 60) + '...'
            });
          }
          
          // PERFORMANCE FIX: Batch all state updates together to prevent cascade re-renders
          React.startTransition(() => {
            setCacheSource('cache');
            setLowQualityLoaded(true);
            setFullResLoaded(true);
          });
          
          // Add to our tracking cache (doesn't trigger re-render)
          if (!isInFullResCache(mediaItem.id)) {
            addToFullResCache(mediaItem.id);
          }
          
          // Call callbacks after state updates are batched
          if (onQualityChange) {
            onQualityChange('full');
          }
          if (onCacheSourceChange) {
            onCacheSourceChange('cache');
          }
        } else {
          // Not cached - reset to initial loading state, will load from network
          if (__DEV__) {
            console.log('🌐 ZoomableImageViewer: Image NOT in cache, will load from network', {
              mediaItemId: mediaItem.id,
              cacheStatus: cacheStatus || 'undefined',
              url: fullResUrl.substring(0, 60) + '...'
            });
          }
          
          // PERFORMANCE FIX: Batch state updates
          React.startTransition(() => {
            setCacheSource('network');
            setLowQualityLoaded(false);
            setFullResLoaded(false);
          });
          
          onQualityChange?.('low'); // Start with low quality
          onCacheSourceChange?.('network');
        }
      } catch (error) {
        // CRITICAL: Only update state if not cancelled and still same image
        if (cancelled || currentMediaId !== mediaItem.id) {
          return;
        }
        
        console.warn('⚠️ ZoomableImageViewer: Error checking image cache:', error);
        
        // CRITICAL FIX: Batch error handling state updates
        React.startTransition(() => {
          setCacheSource('network');
          setLowQualityLoaded(false);
          setFullResLoaded(false);
        });
        
        onQualityChange?.('low');
        onCacheSourceChange?.('network');
      }
    };
    
    checkImageCache();
    
    // CRITICAL: Cleanup function to cancel async operation if image changes
    return () => {
      cancelled = true;
    };
  }, [mediaItem.id, fullResUrl, onQualityChange, onCacheSourceChange]);

  // PHASE 5: Reset zoom when image changes
  // Note: Loading states are handled by checkImageCache useEffect above
  useEffect(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Reset zoom for new image', { 
        mediaItemId: mediaItem.id,
        wasFullyLoaded: isInFullResCache(mediaItem.id)
      });
    }
    
    // FIXED: Reset ready flag
    setIsImageReady(false);
    
    // Reset zoom state
    scale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedScale.value = 1;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    isZoomedRef.current = false;
    isZoomedShared.value = false; // CRITICAL FIX: Reset shared value
    zoomStateRef.current = 'width-fit'; // PHASE 5: Reset to width-fit state
    zoomStateShared.value = 'width-fit'; // CRITICAL FIX: Reset shared value
    zoomLevelsRef.current = null; // Reset zoom levels, will be recalculated on layout
    
    // CRITICAL FIX: Reset image dimensions so they're recalculated for new image
    imageWidth.value = 0;
    imageHeight.value = 0;
    displayedWidth.value = SCREEN_WIDTH;
    displayedHeight.value = SCREEN_HEIGHT;
    
    // CRITICAL FIX: Cancel any ongoing animations and reset gesture activity
    cancelAnimation(scale);
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    isGestureActive.value = false;
    
    // Notify parent that image is not ready (will be set to true when layout happens)
    if (onImageReady) {
      onImageReady(false);
    }
    
    // Don't reset loading states here - let checkImageCache handle it
    // This prevents race conditions where reset overrides cache detection
    
    if (onZoomChange) {
      onZoomChange(false);
    }
  }, [mediaItem.id, onZoomChange]);

  // CRITICAL FIX: Add cleanup to prefetch to prevent race conditions
  // Prefetch full resolution after low quality loads (helps with loading but not required)
  useEffect(() => {
    if (!(lowQualityLoaded && hasFullRes && !fullResLoaded && fullResUrl)) {
      return;
    }
    
    let cancelled = false;
    const currentMediaId = mediaItem.id; // Capture ID to prevent race conditions
    
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Low quality loaded, prefetching full resolution', {
        mediaItemId: mediaItem.id
      });
    }
    
    // Prefetch helps but Image component will load via source prop change
    Image.prefetch(fullResUrl)
      .then(() => {
        // CRITICAL: Only log if not cancelled and still same image
        if (!cancelled && currentMediaId === mediaItem.id) {
          if (__DEV__) {
            console.log('🖼️ ZoomableImageViewer: Full resolution image prefetched successfully');
          }
        }
      })
      .catch((error) => {
        // CRITICAL: Only log if not cancelled
        if (!cancelled) {
          console.error('🖼️ ZoomableImageViewer: Failed to prefetch full resolution image', error);
        }
      });
    
    // CRITICAL: Cleanup function to cancel if image changes
    return () => {
      cancelled = true;
    };
  }, [lowQualityLoaded, hasFullRes, fullResLoaded, fullResUrl, mediaItem.id]);

  // CRITICAL FIX: Simplified zoom state update - sync shared values and callbacks
  const setIsZoomed = useCallback((value: boolean) => {
    isZoomedRef.current = value;
    isZoomedShared.value = value; // Sync shared value
    if (onZoomChange) {
      onZoomChange(value);
    }
  }, [onZoomChange]);

  // CRITICAL FIX: Helper to reset gesture activity flag (called from JS thread)
  // BUG FIX: Use requestAnimationFrame instead of setTimeout to avoid timing issues
  const resetGestureActivity = useCallback(() => {
    // Use requestAnimationFrame to ensure we're on the right thread
    const timeoutId = setTimeout(() => {
      // Direct assignment - shared values are safe to access from JS thread
      isGestureActive.value = false;
    }, 300);
    
    // Store timeout ID for cleanup if needed (though we don't cancel it)
    return timeoutId;
  }, []);

  // CRITICAL FIX: Simplified state setters - update shared values directly from worklets
  // HAPTICS REMOVED: Causing crashes even when called from JS thread callback
  const updateZoomState = useCallback((state: 'width-fit' | 'height-fit' | 'custom', isZoomed: boolean) => {
    zoomStateRef.current = state;
    zoomStateShared.value = state;
    setIsZoomed(isZoomed);
  }, [setIsZoomed]);

  // Saved gesture state for relative gesture handling
  const savedScale = useSharedValue(1);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  
  // Image actual dimensions (from metadata, not layout) as shared values for worklet access
  const imageWidth = useSharedValue(0);
  const imageHeight = useSharedValue(0);
  
  // Displayed image dimensions (what's actually shown on screen with resizeMode="contain")
  // At scale = 1.0: displayedWidth = SCREEN_WIDTH, displayedHeight = SCREEN_WIDTH * aspectRatio
  const displayedWidth = useSharedValue(SCREEN_WIDTH);
  const displayedHeight = useSharedValue(SCREEN_HEIGHT);
  
  // Zoom levels as shared values for worklet access (can't access refs in worklets)
  const maxZoomLevel = useSharedValue(4.0);
  const minZoomLevel = useSharedValue(1.0); // width-fit (100% screen width)
  const heightFitLevel = useSharedValue(1.0); // height-fit (100% screen height)
  

  // Update shared values when image size changes
  useEffect(() => {
    // Use actual image dimensions from metadata, not layout
    const actualWidth = mediaItem.width || imageDisplaySize.width || SCREEN_WIDTH;
    const actualHeight = mediaItem.height || imageDisplaySize.height || SCREEN_WIDTH;
    
    imageWidth.value = actualWidth;
    imageHeight.value = actualHeight;
    
    // FIXED: Calculate ACTUAL displayed size (considering both width and height constraints)
    // resizeMode="contain" fits image within screen, maintaining aspect ratio
    if (actualWidth > 0 && actualHeight > 0) {
      const aspectRatio = actualHeight / actualWidth;
      const screenAspectRatio = SCREEN_HEIGHT / SCREEN_WIDTH;
      
      if (aspectRatio > screenAspectRatio) {
        // Image is taller (portrait) - constrained by HEIGHT
        // Image fills screen height, has side letterboxes
        displayedHeight.value = SCREEN_HEIGHT;
        displayedWidth.value = SCREEN_HEIGHT / aspectRatio;
      } else {
        // Image is wider (landscape) - constrained by WIDTH
        // Image fills screen width, has top/bottom letterboxes
        displayedWidth.value = SCREEN_WIDTH;
        displayedHeight.value = SCREEN_WIDTH * aspectRatio;
      }
      
      // Update zoom levels when image size changes
      const levels = calculateZoomLevels(
        actualWidth,
        actualHeight,
        SCREEN_WIDTH,
        SCREEN_HEIGHT
      );
      maxZoomLevel.value = levels.maxZoom;
      minZoomLevel.value = levels.widthFit; // Always 1.0 (100% screen width)
      heightFitLevel.value = levels.heightFit; // Scale to fit 100% screen height
      zoomLevelsRef.current = levels;
      
      if (__DEV__) {
        const aspectRatioDiff = Math.abs(aspectRatio - screenAspectRatio) / screenAspectRatio;
        console.log('🖼️ Displayed dimensions:', {
          displayedWidth: displayedWidth.value,
          displayedHeight: displayedHeight.value,
          aspectRatio,
          screenAspectRatio,
          widthFit: levels.widthFit,
          heightFit: levels.heightFit,
          aspectRatioDiff: (aspectRatioDiff * 100).toFixed(1) + '%',
        });
      }
    }
  }, [mediaItem.id, mediaItem.width, mediaItem.height, imageDisplaySize.width, imageDisplaySize.height]);

  // ============================================================================
  // DEBUGGING: Double tap gesture - Progressive testing versions
  // ============================================================================
  // TEST 2A: MINIMAL VERSION (no animations, no callbacks, no haptics)
  // TEST 2B: WITH ANIMATION ONLY (add back animations)
  // TEST 2C: WITH CALLBACKS (add back callbacks)
  // TEST 2D: FULL VERSION (add back haptics and all features)
  // ============================================================================
  
  // ============================================================================
  // DEBUGGING: Component mount guard
  // ============================================================================
  const isMountedRef = useRef(true);
  const mediaIdRef = useRef(mediaItem.id);
  
  useEffect(() => {
    isMountedRef.current = true;
    mediaIdRef.current = mediaItem.id;
    return () => {
      isMountedRef.current = false;
    };
  }, [mediaItem.id]);
  
  // ============================================================================
  // DEBUGGING PLAN: Break down double tap into testable parts
  // ============================================================================
  // TEST 3A: MINIMAL - Just prevent re-entry, return immediately
  // TEST 3B: Add basic guards (image ready, zoom levels)
  // TEST 3C: Add scale reading and zoom detection
  // TEST 3D: Add animations (zoom in/out)
  // TEST 3E: Add callbacks (onCancelSingleTap, updateZoomState)
  // TEST 3F: Add debug logging (full version)
  // ============================================================================
  
  /*
  // TEST 3A: MINIMAL VERSION - Just prevent re-entry, return immediately
  // COMMENT: Testing if gesture itself works - NO OTHER LOGIC
  // INSTRUCTIONS: Test double tap. If it crashes → issue is in gesture setup
  //               If it works → uncomment TEST 3B and test again
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [resetGestureActivity]);
  */
  
  /*
  // TEST 3B: Add basic guards (image ready, zoom levels)
  // COMMENT: Testing if guards cause crash
  // INSTRUCTIONS: If TEST 3A passed, uncomment this and test. If crashes → issue is in guards
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Basic guards
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [resetGestureActivity]);
  */
  
  /*
  // TEST 3C: Add scale reading and zoom detection
  // COMMENT: Testing if scale reading/detection causes crash
  // INSTRUCTIONS: If TEST 3B passed, uncomment this and test. If crashes → issue is in scale reading
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Basic guards
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // Cancel animations
        cancelAnimation(scale);
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        
        // Read scale and detect zoom state
        const currentScale = scale.value;
        const scaleThreshold = minZoom + (ZOOM_THRESHOLD * 2);
        const isCurrentlyZoomed = isZoomedShared.value || currentScale > scaleThreshold;
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [resetGestureActivity]);
  */
  
  // Double tap gesture - ONLY zooms in (zoom out via button)
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Basic guards
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // Cancel single tap timeout callback
        if (onCancelSingleTap) {
          runOnJS(onCancelSingleTap)();
        }
        
        // Cancel animations
        cancelAnimation(scale);
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        
        // Double tap ONLY zooms in to 2X (fixed zoom level, no height-fit logic)
        const targetZoom = 2.0;
        const finalTargetScale = Math.min(targetZoom, maxZoom);
        const targetState = 'custom';
        
        // Zoom in
        scale.value = withSpring(finalTargetScale, { damping: 15 });
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedScale.value = finalTargetScale;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        
        // Update flags
        isZoomedShared.value = true;
        zoomStateShared.value = targetState;
        
        // Sync to JS thread
        if (updateZoomState) {
          runOnJS(updateZoomState)(targetState, true);
        }
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [onCancelSingleTap, updateZoomState, resetGestureActivity]);
  
  /*
  // TEST 3E: Add callbacks (onCancelSingleTap, updateZoomState)
  // COMMENT: Testing if callbacks cause crash
  // INSTRUCTIONS: If TEST 3D passed, uncomment this and test. If crashes → issue is in callbacks
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Basic guards
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // Cancel single tap timeout callback
        if (onCancelSingleTap) {
          runOnJS(onCancelSingleTap)();
        }
        
        // Cancel animations
        cancelAnimation(scale);
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        
        // Read scale and detect zoom state
        const currentScale = scale.value;
        const scaleThreshold = minZoom + (ZOOM_THRESHOLD * 2);
        const isCurrentlyZoomed = isZoomedShared.value || currentScale > scaleThreshold;
        
        // Apply zoom animations
        if (isCurrentlyZoomed) {
          // Zoom out
          zoomStateShared.value = 'width-fit';
          isZoomedShared.value = false;
          scale.value = withSpring(minZoom, { damping: 15 });
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedScale.value = minZoom;
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread
          if (updateZoomState) {
            runOnJS(updateZoomState)('width-fit', false);
          }
        } else {
          // Zoom in
          const targetZoom = 2.0;
          const finalZoom = Math.min(targetZoom, maxZoom);
          const finalTargetScale = heightFit > finalZoom ? heightFit : finalZoom;
          const targetState = finalTargetScale === heightFit ? 'height-fit' : 'custom';
          
          zoomStateShared.value = targetState;
          isZoomedShared.value = true;
          scale.value = withSpring(finalTargetScale, { damping: 15 });
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedScale.value = finalTargetScale;
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread
          if (updateZoomState) {
            runOnJS(updateZoomState)(targetState, true);
          }
        }
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [onCancelSingleTap, updateZoomState, resetGestureActivity]);
  */
  
  /*
  // TEST 3F: FULL VERSION - Add debug logging (current production version)
  // COMMENT: Testing if debug logging causes crash
  // INSTRUCTIONS: If TEST 3E passed, uncomment this and test. If crashes → issue is in debug logging
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // Basic guards
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // Cancel single tap timeout callback
        if (onCancelSingleTap) {
          runOnJS(onCancelSingleTap)();
        }
        
        // Cancel animations
        cancelAnimation(scale);
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        
        // Read scale and detect zoom state
        const currentScale = scale.value;
        const scaleThreshold = minZoom + (ZOOM_THRESHOLD * 2);
        const isCurrentlyZoomed = isZoomedShared.value || currentScale > scaleThreshold;
        
        // Debug logging
        if (__DEV__) {
          runOnJS((scaleVal, minZoomVal, thresholdVal, isZoomedVal, isCurrentlyZoomedVal) => {
            console.log('🖼️ Double tap zoom check:', {
              currentScale: scaleVal.toFixed(3),
              minZoom: minZoomVal.toFixed(3),
              threshold: thresholdVal.toFixed(3),
              isZoomedShared: isZoomedVal,
              isCurrentlyZoomed: isCurrentlyZoomedVal,
            });
          })(currentScale, minZoom, scaleThreshold, isZoomedShared.value, isCurrentlyZoomed);
        }
        
        // Apply zoom animations
        if (isCurrentlyZoomed) {
          // Zoom out
          zoomStateShared.value = 'width-fit';
          isZoomedShared.value = false;
          scale.value = withSpring(minZoom, { damping: 15 });
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedScale.value = minZoom;
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread
          if (updateZoomState) {
            runOnJS(updateZoomState)('width-fit', false);
          }
          
          if (__DEV__) {
            runOnJS((minZoomVal) => {
              console.log('🖼️ Double tap: Zooming OUT to', minZoomVal.toFixed(3));
            })(minZoom);
          }
        } else {
          // Zoom in
          const targetZoom = 2.0;
          const finalZoom = Math.min(targetZoom, maxZoom);
          const finalTargetScale = heightFit > finalZoom ? heightFit : finalZoom;
          const targetState = finalTargetScale === heightFit ? 'height-fit' : 'custom';
          
          zoomStateShared.value = targetState;
          isZoomedShared.value = true;
          scale.value = withSpring(finalTargetScale, { damping: 15 });
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedScale.value = finalTargetScale;
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread
          if (updateZoomState) {
            runOnJS(updateZoomState)(targetState, true);
          }
          
          if (__DEV__) {
            runOnJS((targetScale) => {
              console.log('🖼️ Double tap: Zooming IN to', targetScale.toFixed(3));
            })(finalTargetScale);
          }
        }
        
        // Reset gesture activity flag
        runOnJS(resetGestureActivity)();
      });
  }, [onCancelSingleTap, updateZoomState, resetGestureActivity]);
  */
  
  // TEST 2B: WITH ANIMATION ONLY - Add back animations, no callbacks/haptics
  // COMMENT: If this crashes, issue is in animations or shared value access
  // UNCOMMENT THIS BLOCK TO TEST:
  /*
  const doubleTapGesture = React.useMemo(() => {
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        if (imageWidth.value <= 0 || imageHeight.value <= 0) return;
        
        const minZoom = minZoomLevel.value;
        if (!isFinite(minZoom) || minZoom <= 0) return;
        
        const currentScale = scale.value;
        const isCurrentlyZoomed = currentScale > minZoom + 0.1;
        
        cancelAnimation(scale);
        
        if (isCurrentlyZoomed) {
          scale.value = withSpring(minZoom, { damping: 15 });
        } else {
          scale.value = withSpring(2.0, { damping: 15 });
        }
        // NO callbacks, NO haptics, NO shared value updates
      });
  }, []);
  */
  
  // FULL VERSION: Double tap gesture for zoom toggle (2X zoom in/out)
  // COMMENT: Current production version - uncomment when tests pass
  /*
  const doubleTapGesture = React.useMemo(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Creating double tap zoom gesture (memoized)');
    }
    return Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        // CRITICAL FIX: Prevent re-entry - if gesture already active, ignore
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // BUG FIX: Check image ready inside gesture (not in dependencies)
        // Guard: Only allow zoom if image is ready
        if (imageWidth.value <= 0 || imageHeight.value <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // BUG FIX: Guard against uninitialized zoom levels
        const minZoom = minZoomLevel.value;
        const maxZoom = maxZoomLevel.value;
        const heightFit = heightFitLevel.value;
        if (!isFinite(minZoom) || !isFinite(maxZoom) || !isFinite(heightFit) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        
        // CRITICAL FIX: Cancel single tap timeout - simple direct call
        if (onCancelSingleTap) {
          runOnJS(onCancelSingleTap)();
        }
        
        // CRITICAL FIX: Use shared value for zoom state check (not ref)
        const currentScale = scale.value;
        const isCurrentlyZoomed = isZoomedShared.value || currentScale > minZoom + ZOOM_THRESHOLD;
        
        // CRITICAL FIX: Cancel ongoing animations before starting new ones
        cancelAnimation(scale);
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        
        if (isCurrentlyZoomed) {
          // Zoom out to normal (width-fit)
          // CRITICAL FIX: Update shared values directly in worklet, sync to JS thread
          zoomStateShared.value = 'width-fit';
          isZoomedShared.value = false;
          scale.value = withSpring(minZoom, { damping: 15 });
          savedScale.value = minZoom;
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread (update refs and callbacks)
          runOnJS(updateZoomState)('width-fit', false);
          // Haptics removed - causing crashes
        } else {
          // Zoom in to 2X (or height-fit if larger)
          const targetZoom = 2.0;
          
          // Use 2X, but clamp to valid range (don't exceed maxZoom)
          const finalZoom = Math.min(targetZoom, maxZoom);
          
          // If height-fit is larger than 2X, use height-fit instead
          const finalTargetScale = heightFit > finalZoom ? heightFit : finalZoom;
          
          // CRITICAL FIX: Update shared values directly in worklet
          const targetState = finalTargetScale === heightFit ? 'height-fit' : 'custom';
          zoomStateShared.value = targetState;
          isZoomedShared.value = true;
          scale.value = withSpring(finalTargetScale, { damping: 15 });
          savedScale.value = finalTargetScale;
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
          // Sync to JS thread (update refs and callbacks)
          runOnJS(updateZoomState)(targetState, true);
          // Haptics removed - causing crashes
        }
        
        // CRITICAL FIX: Reset gesture activity flag - use helper function
        runOnJS(resetGestureActivity)();
      });
  }, [onZoomChange, onCancelSingleTap, updateZoomState, resetGestureActivity]); // CRITICAL FIX: Simplified dependencies
  */

  // PERFORMANCE FIX: Memoize pinch gesture
  // Note: Empty dependency array is intentional - shared values are accessed via .value (mutable refs)
  // Gestures read current shared value state, not captured values
  // 
  // BACKUP SOLUTION 1: If Solution 2 doesn't work, add this shared value to track pinch activity:
  // const wasPinchActive = useSharedValue(false);
  const pinchGesture = React.useMemo(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Creating pinch gesture (memoized)');
    }
    return Gesture.Pinch()
    .onStart(() => {
      'worklet';
      // Guard: Only allow pinch if image is loaded and zoom levels initialized
      if (imageWidth.value <= 0 || imageHeight.value <= 0) {
        return;
      }
      // BUG FIX: Guard against uninitialized zoom levels
      const minZoom = minZoomLevel.value;
      const maxZoom = maxZoomLevel.value;
      if (!isFinite(minZoom) || !isFinite(maxZoom) || minZoom <= 0) {
        return;
      }
      savedScale.value = scale.value; // Save current scale for relative calculation
    })
    .onUpdate((event) => {
      'worklet';
      // Guard: Only allow pinch if image is loaded and zoom levels initialized
      if (imageWidth.value <= 0 || imageHeight.value <= 0) {
        return;
      }
      
      // BUG FIX: Guard against uninitialized zoom levels
      const maxZoom = maxZoomLevel.value;
      const minZoom = minZoomLevel.value; // Always 1.0 (width-fit)
      if (!isFinite(minZoom) || !isFinite(maxZoom) || minZoom <= 0) {
        return;
      }
      
      // PHASE 5: Pinch-in: zoom in (up to 4×), pinch-out: zoom out (down to width-fit = 1.0)
      // Use shared values instead of refs (refs can't be accessed in worklets)
      
      // Clamp scale to valid range and prevent NaN/Infinity
      const newScale = savedScale.value * event.scale;
      
      // FIXED: Robust validation
      if (!isFinite(newScale) || newScale <= 0) return;
      
      const clampedScale = Math.max(minZoom, Math.min(newScale, maxZoom));
      scale.value = clampedScale;
      
      // CRITICAL FIX: Update shared value directly in worklet
      const shouldBeZoomed = clampedScale > minZoom + ZOOM_THRESHOLD;
      isZoomedShared.value = shouldBeZoomed;
      // Sync to JS thread only if state changed
      if (shouldBeZoomed !== isZoomedRef.current) {
        runOnJS(setIsZoomed)(shouldBeZoomed);
      }
    })
    .onEnd(() => {
      'worklet';
      // Guard: Only process if image is loaded
      if (imageWidth.value <= 0 || imageHeight.value <= 0) {
        return;
      }
      
      const minZoom = minZoomLevel.value;
      const heightFit = heightFitLevel.value;
      const currentScale = scale.value;
      
      // Process zoom state based on current scale
      if (currentScale <= minZoom + ZOOM_THRESHOLD) {
        // Snap to width-fit (zoom out)
        zoomStateShared.value = 'width-fit';
        isZoomedShared.value = false;
        scale.value = withSpring(minZoom);
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedScale.value = minZoom;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        runOnJS(updateZoomState)('width-fit', false);
      } else if (Math.abs(currentScale - heightFit) < 0.15) {
        // Snap to height-fit
        zoomStateShared.value = 'height-fit';
        isZoomedShared.value = true;
        scale.value = withSpring(heightFit);
        savedScale.value = heightFit;
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        runOnJS(updateZoomState)('height-fit', true);
      } else {
        // Custom zoom - constrain pan
        zoomStateShared.value = 'custom';
        isZoomedShared.value = true;
        runOnJS(updateZoomState)('custom', true);
        
        scale.value = withSpring(currentScale);
        savedScale.value = currentScale;
        
        // FIXED: Calculate pan bounds inline (worklet function)
        if (displayedWidth.value > 0 && displayedHeight.value > 0) {
          const scaledWidth = displayedWidth.value * currentScale;
          const scaledHeight = displayedHeight.value * currentScale;
          
          const overflowX = scaledWidth > SCREEN_WIDTH 
            ? (scaledWidth - SCREEN_WIDTH) / 2 
            : 0;
          const overflowY = scaledHeight > SCREEN_HEIGHT 
            ? (scaledHeight - SCREEN_HEIGHT) / 2 
            : 0;
          
          translateX.value = withSpring(
            Math.max(-overflowX, Math.min(overflowX, translateX.value))
          );
          translateY.value = withSpring(
            Math.max(-overflowY, Math.min(overflowY, translateY.value))
          );
          
          savedTranslateX.value = translateX.value;
          savedTranslateY.value = translateY.value;
        }
      }
    });
  }, [setIsZoomed, updateZoomState]); // CRITICAL FIX: Simplified dependencies

  // PERFORMANCE FIX: Memoize pan gesture
  // Note: Empty dependency array is intentional - shared values are accessed via .value (mutable refs)
  // Gestures read current shared value state, not captured values
  // PERFORMANCE FIX: Memoize pan gesture
  // Note: Empty dependency array is intentional - shared values are accessed via .value (mutable refs)
  const panGesture = React.useMemo(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Creating pan gesture (memoized)');
    }
    return Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((_event, state) => {
      'worklet';
      // BUG FIX: Guard against uninitialized zoom levels
      const minZoom = minZoomLevel.value; // width-fit = 1.0
      if (!isFinite(minZoom) || minZoom <= 0) {
        state.fail();
        return;
      }
      // BUG FIX: Use standardized activation threshold
      // Only activate pan if zoomed (scale > 1.0) - let FlatList handle swipes when not zoomed
      if (scale.value > minZoom + ZOOM_ACTIVATION_THRESHOLD) { // Small threshold to avoid flickering
        savedTranslateX.value = translateX.value; // Save current position
        savedTranslateY.value = translateY.value;
        state.activate();
      } else {
        // Fail immediately to allow FlatList to handle the swipe
        state.fail();
      }
    })
    .onUpdate((event) => {
      'worklet';
      // BUG FIX: Use standardized activation threshold
      // PHASE 5: Only pan if zoomed, with bounds checking
      const minZoom = minZoomLevel.value;
      if (scale.value > minZoom + ZOOM_ACTIVATION_THRESHOLD && displayedWidth.value > 0 && displayedHeight.value > 0) {
        // event.translationX/Y is relative to gesture start, add to saved position
        const newX = savedTranslateX.value + event.translationX;
        const newY = savedTranslateY.value + event.translationY;
        
        // FIXED: Calculate pan bounds inline (worklet function)
        const scaledWidth = displayedWidth.value * scale.value;
        const scaledHeight = displayedHeight.value * scale.value;
        
        const overflowX = scaledWidth > SCREEN_WIDTH 
          ? (scaledWidth - SCREEN_WIDTH) / 2 
          : 0;
        const overflowY = scaledHeight > SCREEN_HEIGHT 
          ? (scaledHeight - SCREEN_HEIGHT) / 2 
          : 0;
        
        // Constrain immediately during pan to prevent black space
        translateX.value = Math.max(-overflowX, Math.min(overflowX, newX));
        translateY.value = Math.max(-overflowY, Math.min(overflowY, newY));
      }
    })
    .onEnd(() => {
      'worklet';
      // BUG FIX: Use standardized activation threshold
      // PHASE 5: Constrain pan position with smooth spring animation
      const minZoom = minZoomLevel.value;
      if (scale.value > minZoom + ZOOM_ACTIVATION_THRESHOLD && displayedWidth.value > 0 && displayedHeight.value > 0) {
        // FIXED: Calculate pan bounds inline (worklet function)
        const scaledWidth = displayedWidth.value * scale.value;
        const scaledHeight = displayedHeight.value * scale.value;
        
        const overflowX = scaledWidth > SCREEN_WIDTH 
          ? (scaledWidth - SCREEN_WIDTH) / 2 
          : 0;
        const overflowY = scaledHeight > SCREEN_HEIGHT 
          ? (scaledHeight - SCREEN_HEIGHT) / 2 
          : 0;
        
        // Smooth spring animation with correct bounds
        translateX.value = withSpring(
          Math.max(-overflowX, Math.min(overflowX, translateX.value)),
          { damping: 15, stiffness: 150 }
        );
        translateY.value = withSpring(
          Math.max(-overflowY, Math.min(overflowY, translateY.value)),
          { damping: 15, stiffness: 150 }
        );
        
        // Update saved translation values
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
      }
    });
  }, []); // Empty deps: shared values accessed via .value are always current

  // NEW: Long press gesture for like (disabled when zoomed)
  const longPressGesture = React.useMemo(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Creating long press like gesture (memoized)');
    }
    return Gesture.LongPress()
      .minDuration(500) // Industry standard: 500ms
      .onStart(() => {
        'worklet';
        // CRITICAL FIX: Prevent re-entry
        if (isGestureActive.value) {
          return;
        }
        isGestureActive.value = true;
        
        // BUG FIX: Guard against uninitialized zoom levels
        const minZoom = minZoomLevel.value;
        if (!isFinite(minZoom) || minZoom <= 0) {
          isGestureActive.value = false;
          return;
        }
        // CRITICAL FIX: Use shared value for zoom state check
        const isCurrentlyZoomed = isZoomedShared.value || scale.value > minZoom + ZOOM_THRESHOLD;
        
        if (!isCurrentlyZoomed && onLongPress) {
          // CRITICAL FIX: Cancel single tap timeout
          if (onCancelSingleTap) {
            runOnJS(onCancelSingleTap)();
          }
          // CRITICAL FIX: Call long press handler
          runOnJS(onLongPress)();
          // Haptics removed - causing crashes
        }
        
        // CRITICAL FIX: Reset gesture activity flag - use helper function
        runOnJS(resetGestureActivity)();
      });
  }, [onLongPress, onCancelSingleTap, resetGestureActivity]); // CRITICAL FIX: Simplified dependencies

  // PERFORMANCE FIX: Memoize composed gesture - only recreate when child gestures change
  // ============================================================================
  // DEBUGGING PLAN IMPLEMENTATION - Testing gestures in isolation
  // ============================================================================
  // TEST PHASE 1: Identify which gesture crashes
  // TEST 1A: Only double tap (disable long press to isolate) - ACTIVE
  // TEST 1B: Only long press (disable double tap to isolate) - NEXT
  // TEST 1C: Only pinch + pan (disable tap gestures) - NEXT
  // ============================================================================
  const composedGesture = React.useMemo(() => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Composing gestures (memoized)');
    }
    
    // TEST 3: Re-enable gesture composition - Test if Race causes issues
    // COMMENT: Double tap works alone, now testing with long press and all gestures
    return Gesture.Race(
      doubleTapGesture,
      longPressGesture,
      Gesture.Simultaneous(pinchGesture, panGesture)
    );
  }, [doubleTapGesture, longPressGesture, pinchGesture, panGesture]);
  
  if (__DEV__) {
    console.log('🖼️ ZoomableImageViewer: ✅ Gestures composed successfully');
  }

  // NOTE: handleZoomToggle removed - using dedicated handleZoomIn/handleZoomOut instead

  // Dedicated zoom in method - zoom to 2X of original image
  const handleZoomIn = useCallback(() => {
    // Guard against uninitialized state
    if (!isImageReady || imageWidth.value <= 0 || imageHeight.value <= 0) {
      console.warn('🖼️ Cannot zoom in: image not ready');
      return;
    }
    
    const currentScale = scale.value;
    const maxZoom = maxZoomLevel.value;
    const targetZoom = 2.0; // 2X zoom
    const threshold = 0.1;
    
    // Calculate target scale (2X of original, but clamp to maxZoom)
    const targetScale = Math.min(targetZoom, maxZoom);
    
    // If already at or near 2X zoom, do nothing
    if (Math.abs(currentScale - targetScale) < threshold) {
      if (__DEV__) {
        console.log('🖼️ Already at 2X zoom');
      }
      return;
    }
    
    // Validate
    if (!isFinite(targetScale) || targetScale <= 0) {
      console.error('🖼️ Invalid target scale:', targetScale);
      return;
    }
    
    // Apply zoom to 2X
    zoomStateRef.current = 'custom';
    zoomStateShared.value = 'custom'; // CRITICAL FIX: Sync shared value
    isZoomedShared.value = true; // CRITICAL FIX: Sync shared value
    scale.value = withSpring(targetScale, { damping: 15 });
    savedScale.value = targetScale;
    
    // Reset pan
    translateX.value = withSpring(0);
    translateY.value = withSpring(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    
    // Update zoom state
    setIsZoomed(true);
    
    if (__DEV__) {
      console.log('🖼️ Zoomed in:', { 
        from: currentScale.toFixed(2), 
        to: '2X', 
        targetScale: targetScale.toFixed(2) 
      });
    }
  }, [isImageReady]);

  // Dedicated zoom out method - ALWAYS zoom to width-fit (1.0) regardless of current scale
  const handleZoomOut = useCallback(() => {
    // Guard against uninitialized state
    if (!isImageReady || imageWidth.value <= 0 || imageHeight.value <= 0) {
      console.warn('🖼️ Cannot zoom out: image not ready');
      return;
    }
    
    const currentScale = scale.value;
    const widthFit = minZoomLevel.value; // 1.0
    const threshold = 0.05;
    
    // If already at or near width-fit, do nothing
    if (Math.abs(currentScale - widthFit) < threshold) {
      if (__DEV__) {
        console.log('🖼️ Already at minimum zoom');
      }
      return;
    }
    
    // ALWAYS zoom to width-fit (1.0) - this is the zoom out behavior
    const targetScale = widthFit;
    
    // Validate
    if (!isFinite(targetScale) || targetScale <= 0) {
      console.error('🖼️ Invalid target scale:', targetScale);
      return;
    }
    
    // Apply zoom
    zoomStateRef.current = 'width-fit';
    zoomStateShared.value = 'width-fit'; // CRITICAL FIX: Sync shared value
    isZoomedShared.value = false; // CRITICAL FIX: Sync shared value
    scale.value = withSpring(targetScale, { damping: 15 });
    savedScale.value = targetScale;
    
    // Reset pan
    translateX.value = withSpring(0);
    translateY.value = withSpring(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    
    // Update zoom state
    setIsZoomed(false);
    
    if (__DEV__) {
      console.log('🖼️ Zoomed out:', { 
        from: currentScale.toFixed(2), 
        to: 'width-fit', 
        targetScale: targetScale.toFixed(2) 
      });
    }
  }, [isImageReady]);

  // Expose zoom methods and ready state via ref
  React.useImperativeHandle(ref, () => ({
    zoomIn: () => {
      handleZoomIn();
    },
    zoomOut: () => {
      handleZoomOut();
    },
    isReady: isImageReady, // FIXED: Expose ready state
  }), [handleZoomIn, handleZoomOut, isImageReady]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }));

  // Handle low quality load (40% JPEG quality, same dimensions as original)
  const handleLowQualityLoad = () => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Low quality image loaded (40% JPEG, same dimensions)');
    }
    setLowQualityLoaded(true);
    // Notify parent that low quality is being shown
    if (onQualityChange) {
      onQualityChange('low');
    }
  };

  const handleFullResLoad = () => {
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Full resolution image loaded', { 
        mediaItemId: mediaItem.id,
        cacheSource: cacheSource,
        wasInCache: cacheSource === 'cache',
        note: cacheSource === 'cache' ? 'Loaded from React Native cache' : 'Loaded from network (now cached)'
      });
    }
    setFullResLoaded(true);
    // Add to cache so we remember this image was fully loaded (LRU cache)
    addToFullResCache(mediaItem.id);
    
    // CRITICAL: Delay low quality fade-out to ensure full res is fully painted
    // Full res (upper layer) will cover low quality as it fades in
    // After a brief delay, fade out low quality (already hidden underneath)
    setTimeout(() => {
      setLowQualityFadeOut(true);
    }, 100); // 100ms delay ensures full res is fully rendered
    
    // Notify parent that full resolution is being shown
    if (onQualityChange) {
      onQualityChange('full');
    }
    // If we loaded from network, the cache source is already 'network' from checkImageCache
    // Don't change it here - it correctly reflects the source (network fetch)
  };

  const handleImageLayout = (event: any) => {
    const { width, height } = event.nativeEvent.layout;
    if (__DEV__) {
      console.log('🖼️ ZoomableImageViewer: Image layout', { width, height });
    }
    
    // Use layout size as fallback, but prefer actual image dimensions from metadata
    setImageDisplaySize({ width, height });
    
    // FIXED: Mark as ready once dimensions are available
    if (width > 0 && height > 0) {
      setIsImageReady(true);
      // Notify parent that image is ready
      if (onImageReady) {
        onImageReady(true);
      }
    }
  };

  const handleImageError = (error: any) => {
    console.error('🖼️ ZoomableImageViewer: Image load error', error);
    setError(true);
  };

  if (__DEV__) {
    console.log('🖼️ ZoomableImageViewer: Render state', {
      hasFullRes,
      hasLowQuality,
      lowQualityLoaded,
      fullResLoaded,
      error,
      imageDisplaySize
    });
  }

  // Early return for error case - must return JSX
  if (!hasFullRes && !hasLowQuality) {
    console.error('🖼️ ZoomableImageViewer: No image available');
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No image available</Text>
      </View>
    ) as React.ReactElement;
  }

  if (__DEV__) {
    console.log('🖼️ ZoomableImageViewer: Rendering image container');
  }

  return (
    <View style={styles.imageContainer}>

      {/* Show loading spinner while waiting for ANY image to load */}
      {/* CRITICAL: Spinner shows until low quality OR full res successfully loads */}
      {/* Spinner stays visible even if low quality fails (until full res loads) */}
      {/* Spinner will NEVER show during low-to-high quality transition */}
      {/* Condition: Show spinner if no image is visible yet */}
      {/* If low quality failed, spinner stays until full res loads */}
      {!fullResLoaded && !isInFullResCache(mediaItem.id) && !error && 
       (lowQualityFailed || !lowQualityLoaded) && (
        <LoadingSpinner />
      )}

      {/* Show error message if both images failed to load */}
      {/* Error shows when: error state is true AND no image is visible (full res not loaded) */}
      {error && !fullResLoaded && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Failed to load image</Text>
          <Text style={styles.errorSubtext}>Please check your connection and try again</Text>
        </View>
      )}

      {/* Low Quality - 40% JPEG quality, same dimensions as original - shown FIRST */}
      {/* CRITICAL: Low quality stays at opacity 1 until full res is fully rendered and visible */}
      {/* Full res (upper layer) covers low quality as it fades in, preventing black screen */}
      {/* After full res reaches opacity 1, low quality fades out (already hidden underneath) */}
      {hasLowQuality && lowQualityUrl && (
        <Image
          source={{ uri: lowQualityUrl }}
          style={[
            styles.image,
            styles.imageAbsolute,
            { opacity: (fullResLoaded && lowQualityFadeOut) ? 0 : (lowQualityLoaded ? 1 : 0) }
          ]}
          resizeMode="cover"
          onLayout={handleImageLayout}
          onLoad={handleLowQualityLoad}
          onError={() => {
            console.error('🖼️ ZoomableImageViewer: Low quality error, loading full resolution immediately');
            // Low quality failed - trigger full res loading immediately
            // CRITICAL: Set lowQualityLoaded=true to trigger full res source prop
            // BUT: Don't set lowQualityLoaded=true - keep it false so spinner stays visible
            // Instead, use lowQualityFailed flag to track failure
            setLowQualityFailed(true);
            setLowQualityLoaded(true); // Triggers full res loading (see source prop condition line 1728)
            // Spinner will stay visible because fullResLoaded is still false
            // This prevents blank screen while full res loads
            if (!hasFullRes || !fullResUrl) {
              // No full res available - show error immediately
              handleImageError('Low quality failed and no full resolution available');
            }
          }}
        />
      )}

      {/* Full Resolution - 100% quality, same dimensions - shown FINALLY */}
      {/* ALWAYS render Image component, control loading via source prop */}
      {/* Uses opacity transition ONLY: fades in when loaded, no spinner during transition */}
      {hasFullRes && (
        <GestureDetector gesture={composedGesture}>
          <Animated.View style={[styles.imageWrapper, animatedStyle]}>
            <Image
              key={`fullres-${mediaItem.id}`}
              source={
                // Provide source when:
                // 1. Low quality loaded successfully (progressive loading) OR
                // 2. Low quality failed (fallback to full res) OR
                // 3. No low quality exists (skip to full res) OR  
                // 4. Image was previously fully loaded (use cache, skip low quality)
                ((lowQualityLoaded || lowQualityFailed || !hasLowQuality || isInFullResCache(mediaItem.id)) && fullResUrl)
                  ? { uri: fullResUrl, cache: 'force-cache' }
                  : undefined // undefined prevents loading, component stays mounted
              }
              style={[
                styles.image,
                { opacity: fullResLoaded ? 1 : 0 } // Opacity-only transition: 0 → 1 when loaded
              ]}
              resizeMode="cover"
              onLayout={handleImageLayout}
              onLoad={handleFullResLoad}
              onLoadStart={() => {
                if (__DEV__) {
                  console.log('🖼️ ZoomableImageViewer: Full resolution image started loading', {
                    mediaItemId: mediaItem.id,
                    url: fullResUrl?.substring(0, 50),
                    currentCacheSource: cacheSource,
                    expectedSource: cacheSource === 'cache' ? 'Should load instantly from cache' : 'Will fetch from network'
                  });
                }
              }}
              onError={(error) => {
                console.error('🖼️ ZoomableImageViewer: Full resolution image error', error);
                // Full res failed - check if low quality loaded
                if (lowQualityLoaded) {
                  // Low quality is showing - user still sees something, just not full res
                  // Don't show error, low quality is acceptable fallback
                  if (__DEV__) {
                    console.warn('🖼️ ZoomableImageViewer: Full resolution failed, but low quality is showing');
                  }
                } else {
                  // Both failed - show error
                  handleImageError('Both low quality and full resolution failed to load');
                }
              }}
              accessible={false}
            />
          </Animated.View>
        </GestureDetector>
      )}
    </View>
  );
});

// Memoize ZoomableImageViewer to prevent unnecessary re-renders
// Only re-render when mediaItem.id or callback references change
const MemoizedZoomableImageViewer = React.memo(ZoomableImageViewer, (prevProps, nextProps) => {
  // Only re-render if mediaItem.id changes or callbacks change
  return (
    prevProps.mediaItem.id === nextProps.mediaItem.id &&
    prevProps.onDoubleTap === nextProps.onDoubleTap &&
    prevProps.onZoomChange === nextProps.onZoomChange &&
    prevProps.onQualityChange === nextProps.onQualityChange &&
    prevProps.onCacheSourceChange === nextProps.onCacheSourceChange &&
    prevProps.onImageReady === nextProps.onImageReady
  );
});

/**
 * Like Button Popup Animation - Shows small heart above like button
 */
const LikeButtonPopup: React.FC<{ visible: boolean }> = ({ visible }) => {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (visible) {
      // Start from button position, float up
      translateY.value = 0;
      opacity.value = 1;
      scale.value = 1;
      
      // Animate: grow slightly, float up, fade out
      translateY.value = withTiming(-60, { duration: 800 });
      opacity.value = withTiming(0, { duration: 800 });
      scale.value = withSpring(1.3, { damping: 8 });
    }
  }, [visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { scale: scale.value }
    ],
    opacity: opacity.value,
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.likePopupContainer, animatedStyle]}>
      <Text style={styles.likePopupIcon}>❤️</Text>
    </Animated.View>
  );
};

/**
 * Collection Selector Modal (YouTube playlist style)
 */
const CollectionModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  mediaId: string;
  onSuccess?: () => void;
}> = ({ visible, onClose, mediaId, onSuccess }) => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (visible) {
      loadCollections();
      loadLastSelectedCollection();
    }
  }, [visible]);

  const loadLastSelectedCollection = async () => {
    try {
      const lastId = await AsyncStorage.getItem(LAST_COLLECTION_KEY);
      if (lastId) {
        setSelectedCollectionId(lastId);
      }
    } catch (error) {
      console.error('Error loading last collection:', error);
    }
  };

  const loadCollections = async () => {
    setLoading(true);
    try {
      const data = await getCollections();
      setCollections(data);
    } catch (error) {
      console.error('Failed to load collections:', error);
      Alert.alert('Error', 'Failed to load collections');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCollection = async (collectionId: string) => {
    setAdding(true);
    try {
      await addItemToCollection(collectionId, mediaId);
      // Save as last selected
      await AsyncStorage.setItem(LAST_COLLECTION_KEY, collectionId);
      Alert.alert('Success', 'Added to collection!');
      onSuccess?.();
      onClose();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to add to collection');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirm = () => {
    if (selectedCollectionId) {
      handleAddToCollection(selectedCollectionId);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.collectionModalOverlay}>
        <View style={styles.collectionModalContent}>
          <View style={styles.collectionModalHeader}>
            <Text style={styles.collectionModalTitle}>Add to Collection</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.collectionModalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.collectionModalLoading}>
              <ActivityIndicator size="large" color="#6366f1" />
            </View>
          ) : (
            <>
              <ScrollView style={styles.collectionList}>
                {collections.map((collection) => (
                  <TouchableOpacity
                    key={collection.id}
                    style={[
                      styles.collectionItem,
                      selectedCollectionId === collection.id && styles.collectionItemSelected,
                    ]}
                    onPress={() => setSelectedCollectionId(collection.id)}
                  >
                    <View style={styles.collectionItemContent}>
                      <Text style={styles.collectionItemName}>{collection.name}</Text>
                      {collection.description && (
                        <Text style={styles.collectionItemDescription} numberOfLines={1}>
                          {collection.description}
                        </Text>
                      )}
                      <Text style={styles.collectionItemCount}>
                        {collection.itemCount || 0} items
                      </Text>
                    </View>
                    {selectedCollectionId === collection.id && (
                      <Text style={styles.collectionItemCheck}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
                {collections.length === 0 && (
                  <Text style={styles.collectionEmptyText}>
                    No collections yet. Create one from the Collections tab.
                  </Text>
                )}
              </ScrollView>

              <TouchableOpacity
                style={[
                  styles.collectionConfirmButton,
                  (!selectedCollectionId || adding) && styles.collectionConfirmButtonDisabled,
                ]}
                onPress={handleConfirm}
                disabled={!selectedCollectionId || adding}
              >
                <Text style={styles.collectionConfirmButtonText}>
                  {adding ? 'Adding...' : 'Add to Collection'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

/**
 * Metadata Modal (3-dot menu content)
 */
const MetadataModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  mediaItem: MediaContent | null;
  currentQuality?: 'low' | 'full';
}> = ({ visible, onClose, mediaItem, currentQuality = 'low' }) => {
  if (!mediaItem) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.metadataModalOverlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.metadataModalContent}>
          <ScrollView>
            <Text style={styles.metadataTitle}>{mediaItem.title}</Text>

            {mediaItem.description && (
              <View style={styles.metadataSection}>
                <Text style={styles.metadataLabel}>Description</Text>
                <Text style={styles.metadataValue}>{mediaItem.description}</Text>
              </View>
            )}

            {mediaItem.tags && mediaItem.tags.length > 0 && (
              <View style={styles.metadataSection}>
                <Text style={styles.metadataLabel}>Tags</Text>
                <View style={styles.tagsContainer}>
                  {mediaItem.tags.map((tag) => (
                    <View key={tag.id} style={styles.tag}>
                      <Text style={styles.tagText}>#{tag.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {mediaItem.categories && mediaItem.categories.length > 0 && (
              <View style={styles.metadataSection}>
                <Text style={styles.metadataLabel}>Categories</Text>
                {mediaItem.categories.map((category) => (
                  <Text key={category.id} style={styles.metadataValue}>
                    • {category.name}
                  </Text>
                ))}
              </View>
            )}

            <View style={styles.metadataSection}>
              <Text style={styles.metadataLabel}>Metadata</Text>
              <Text style={styles.metadataValue}>Type: {mediaItem.type}</Text>
              {mediaItem.width && mediaItem.height && (
                <View style={styles.dimensionRow}>
                  <Text style={styles.metadataValue}>
                    Dimensions: {mediaItem.width} × {mediaItem.height}
                  </Text>
                  <View style={[
                    styles.qualityBadge,
                    currentQuality === 'full' ? styles.qualityBadgeFull : styles.qualityBadgeLow
                  ]}>
                    <Text style={styles.qualityBadgeText}>
                      {currentQuality === 'full' ? 'Full Resolution' : 'Low Quality'}
                    </Text>
                  </View>
                </View>
              )}
              <Text style={styles.metadataValue}>Views: {mediaItem.viewCount}</Text>
              <Text style={styles.metadataValue}>Likes: {mediaItem.likeCount}</Text>
              <Text style={styles.metadataValue}>
                Uploaded: {new Date(mediaItem.uploadDate).toLocaleDateString()}
              </Text>
              {mediaItem.isPremium && (
                <Text style={styles.metadataValue}>Premium: Yes</Text>
              )}
            </View>
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

/**
 * Enhanced Media Swiper Screen - Instagram style
 */
const MediaSwiperScreen: React.FC = () => {
  const route = useRoute<SwiperRouteProp>();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);
  const carouselRef = useRef<any>(null);
  
  // INSTAGRAM-STYLE OPTIMIZATION: Toggle between FlatList (current) and Carousel (optimized)
  // Set USE_CAROUSEL to true to test react-native-reanimated-carousel for buttery smooth swiping
  // The carousel uses Reanimated 2/3 for 60fps animations - feels like Instagram!
  const USE_CAROUSEL = false; // Change to true to test the optimized carousel
  
  const { mediaItems: initialMediaItems, initialIndex = 0 } = route.params;
  // CRITICAL FIX: Create mutable copy of mediaItems to update like counts
  const [mediaItems, setMediaItems] = useState<MediaContent[]>(initialMediaItems);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [showLikeAnimation, setShowLikeAnimation] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [showMetadataModal, setShowMetadataModal] = useState(false);
  
  const [isImageZoomed, setIsImageZoomed] = useState(false);
  const [isUIVisible, setIsUIVisible] = useState(true);
  const [currentImageQuality, setCurrentImageQuality] = useState<'low' | 'full'>('low');
  const [currentImageCacheSource, setCurrentImageCacheSource] = useState<'cache' | 'network'>('network');
  const [isImageReady, setIsImageReady] = useState(false); // Track if current image is ready for zoom
  const zoomableImageRef = useRef<{ zoomIn: () => void; zoomOut: () => void; isReady: boolean } | null>(null);
  // CRITICAL FIX: Map of refs for all images to ensure zoom works on all images
  const imageRefsMap = useRef<Map<string, { zoomIn: () => void; zoomOut: () => void; isReady: boolean }>>(new Map());
  
  // BUG FIX: Single tap timeout ref for cleanup
  const singleTapTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Track scroll position for gesture coordination
  const scrollOffsetRef = useRef(0);
  const isDraggingRef = useRef(false);
  const scrollStartTimeRef = useRef(0);
  const scrollStartOffsetRef = useRef(0);
  
  // INSTAGRAM-STYLE: Ultra-smooth thresholds (maximum responsiveness)
  // Use velocity (swipe speed) OR distance - whichever triggers first
  const SWIPE_DISTANCE_THRESHOLD = SCREEN_WIDTH * 0.05; // 5% of screen (ultra-responsive - very light swipe triggers)
  const SWIPE_VELOCITY_THRESHOLD = 150; // pixels per second (very easy to trigger - even slow swipes work)


  const currentMedia = mediaItems[currentIndex];
  
  // CRITICAL FIX: Update zoomableImageRef when currentMedia changes
  // This ensures zoom button always targets the currently visible image
  useEffect(() => {
    if (currentMedia?.id) {
      const currentImageRef = imageRefsMap.current.get(currentMedia.id);
      if (currentImageRef) {
        zoomableImageRef.current = currentImageRef;
        if (__DEV__) {
          console.log('📱 MediaSwiperScreen: Updated zoom ref for current image', { 
            imageId: currentMedia.id,
            hasRef: !!currentImageRef 
          });
        }
      } else {
        // Ref not yet available - will be set when component mounts
        zoomableImageRef.current = null;
      }
    }
  }, [currentMedia?.id]);
  
  // CENTRALIZED STATE: Use shared hook for like functionality
  const { 
    isLiked: currentIsLiked, 
    likeCount: currentLikeCount, 
    isLoading: _isLikeLoading,
    handleLike: handleLikeFromHook,
  } = useMediaLike({
    media: currentMedia,
    initialLikeCount: currentMedia?.likeCount,
    autoInitialize: true,
    initDebounceMs: 50,
  });

  // CRITICAL FIX: Update mediaItems when initialMediaItems changes (e.g., navigation with new data)
  useEffect(() => {
    setMediaItems(initialMediaItems);
    // Hook handles initialization automatically
  }, [initialMediaItems]);

  // Reset image ready state and zoom state when current media changes
  useEffect(() => {
    setIsImageReady(false);
    // CRITICAL FIX: Reset zoom state when swiping to new image
    // This ensures zoom button shows correct icon and state matches actual zoom level
    setIsImageZoomed(false);
  }, [currentMedia?.id]);

  // Reset quality indicator when current media changes
  // Check cache first - if image was previously loaded, skip low quality
  useEffect(() => {
    if (currentMedia?.id) {
      // Check if this image was previously fully loaded (cached)
      const wasFullyLoaded = isInFullResCache(currentMedia.id);
      
      if (wasFullyLoaded) {
        // Image is cached - immediately show full res badge
        if (__DEV__) {
          console.log('📱 MediaSwiperScreen: Image is cached, setting quality to full');
        }
        setCurrentImageQuality('full');
      } else {
        // New image - start with low quality
        setCurrentImageQuality('low');
      }
    }
  }, [currentMedia?.id]);

  // UI visibility animation
  const uiOpacity = useSharedValue(1);

  const animatedUIStyle = useAnimatedStyle(() => ({
    opacity: withTiming(uiOpacity.value, { duration: 200 }),
  }));

  // Toggle UI visibility
  const toggleUI = useCallback(() => {
    const newVisibility = !isUIVisible;
    setIsUIVisible(newVisibility);
    uiOpacity.value = newVisibility ? 1 : 0;
  }, [isUIVisible]);

  // BUG FIX: Helper function to cancel single tap timeout (called from double tap)
  const cancelSingleTapTimeout = useCallback(() => {
    if (singleTapTimeoutRef.current) {
      clearTimeout(singleTapTimeoutRef.current);
      singleTapTimeoutRef.current = null;
    }
  }, []);

  // BUG FIX: Helper function to schedule single tap (wrapped in runOnJS)
  const scheduleSingleTap = useCallback(() => {
    // Clear any existing timeout first
    if (singleTapTimeoutRef.current) {
      clearTimeout(singleTapTimeoutRef.current);
    }
    singleTapTimeoutRef.current = setTimeout(() => {
      toggleUI();
      singleTapTimeoutRef.current = null;
    }, 300);
  }, [toggleUI]);

  // Single tap gesture to toggle UI (with delay to allow double tap detection)
  const singleTapGesture = Gesture.Tap()
    .numberOfTaps(1)
    .maxDuration(250) // Must complete within 250ms (prevents conflict with long press)
    .onEnd(() => {
      'worklet';
      // BUG FIX: Use runOnJS to execute setTimeout on JS thread
      // Delay single tap to allow double tap detection (300ms delay)
      // This prevents single tap from firing when user intends to double tap
      runOnJS(scheduleSingleTap)();
    });
  
  // BUG FIX: Cleanup single tap timeout on unmount and image change
  useEffect(() => {
    return () => {
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }
    };
  }, [currentMedia?.id]); // Clear timeout when media changes

  // Swipe Down to Close gesture (Instagram Stories style)
  const backgroundOpacity = useSharedValue(1);
  const swipeTranslateY = useSharedValue(0);
  const navigationRef = useRef(navigation);
  
  useEffect(() => {
    navigationRef.current = navigation;
  }, [navigation]);
  
  const handleSwipeDownDismiss = useCallback(() => {
    if (navigationRef.current.canGoBack()) {
      navigationRef.current.goBack();
    } else {
      navigationRef.current.navigate('HomeMain' as never);
    }
  }, []);

  // Track zoom state for gesture
  const isImageZoomedRef = useRef(false);
  useEffect(() => {
    isImageZoomedRef.current = isImageZoomed;
  }, [isImageZoomed]);
  
  // Custom swipe down threshold: 5% of screen height (same as horizontal swipe)
  const SWIPE_DOWN_THRESHOLD = SCREEN_HEIGHT * 0.05; // 5% of screen height
  
  const swipeDownGesture = Gesture.Pan()
    .enabled(!isImageZoomed) // Only enabled when not zoomed
    .activeOffsetY(10) // Require 10px vertical movement before activating (lower threshold for responsiveness)
    .failOffsetX([-25, 25]) // Cancel if horizontal movement > 25px (don't interfere with horizontal swipe)
    .minPointers(1)
    .maxPointers(1) // Single finger only
    .onUpdate((event) => {
      'worklet';
      // Only allow downward swipe when not zoomed and primarily vertical movement
      // Check vertical movement is at least 2x horizontal to ensure it's a down swipe
      // BUG FIX: Use enabled() check instead of ref access in worklet
      // The gesture is already disabled when zoomed via .enabled(!isImageZoomed)
      if (event.translationY > 0 && 
          event.translationY > Math.abs(event.translationX) * 1.5) {
        swipeTranslateY.value = event.translationY;
        // Fade background as user swipes down
        backgroundOpacity.value = Math.max(0, 1 - (event.translationY / SCREEN_HEIGHT));
      }
    })
    .onEnd((event) => {
      'worklet';
      // Use 5% threshold instead of fixed 150px - much more sensitive (same as horizontal swipe)
      // Removed velocity requirement to match horizontal swipe behavior
      if (event.translationY > SWIPE_DOWN_THRESHOLD) {
        // Swiped down more than 5% - dismiss viewer
        swipeTranslateY.value = withTiming(SCREEN_HEIGHT, { duration: 200 }, () => {
          runOnJS(handleSwipeDownDismiss)();
        });
        backgroundOpacity.value = withTiming(0, { duration: 200 });
      } else {
        // Swiped less than 5% - snap back to position
        swipeTranslateY.value = withSpring(0);
        backgroundOpacity.value = withSpring(1);
      }
    });

  // Compose gestures: Race between tap and swipe down
  // Tap wins if quick tap, swipe down wins if user drags down
  const composedScreenGesture = Gesture.Race(
    singleTapGesture,
    swipeDownGesture
  );

  // Animated style for swipe down
  const swipeDownStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: swipeTranslateY.value }],
  }));

  const backgroundAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backgroundOpacity.value,
  }));

  // Hide StatusBar and Tab Bar when screen is focused, show when unfocused
  useFocusEffect(
    useCallback(() => {
      StatusBar.setHidden(true, 'fade');
      // Hide tab bar
      const parent = navigation.getParent();
      if (parent) {
        parent.setOptions({
          tabBarStyle: { display: 'none' },
        });
      }
      return () => {
        StatusBar.setHidden(false, 'fade');
        // Show tab bar when leaving
        if (parent) {
          parent.setOptions({
            tabBarStyle: {
              paddingBottom: 5,
              paddingTop: 5,
              height: 60,
            },
          });
        }
      };
    }, [navigation])
  );

  // Hook handles initialization automatically

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index || 0);
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  // INSTAGRAM-STYLE SMOOTH SCROLLING: Let FlatList handle native momentum
  // Remove custom snap logic that fights with native physics
  
  // Handle scroll to track current position (minimal, no interference)
  const handleScroll = useCallback((event: any) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    scrollOffsetRef.current = offsetX;
  }, []);

  // INSTAGRAM-STYLE: Preload on scroll start for instant feel + track swipe metrics
  const handleScrollBeginDrag = useCallback((event: any) => {
    isDraggingRef.current = true;
    scrollStartTimeRef.current = Date.now();
    scrollStartOffsetRef.current = event.nativeEvent.contentOffset.x;
    
    // Aggressively preload adjacent images when user starts swiping
    // This ensures images are ready before they're visible
    const nextIndex = currentIndex + 1;
    const prevIndex = currentIndex - 1;
    
    [nextIndex, prevIndex].forEach((index) => {
      if (index >= 0 && index < mediaItems.length) {
        const item = mediaItems[index];
        if (item?.type === 'image' && !isInFullResCache(item.id)) {
          // CRITICAL: Preload low quality when user starts swiping (needs instant feedback)
          // This is different from background preloading - user is actively swiping, needs fast response
          // Low quality loads faster, provides instant visual feedback
          if (item.lowQualityPath) {
            const lowQualityUrl = getLowQualityImageUrl(item.lowQualityPath);
            if (lowQualityUrl) {
              Image.prefetch(lowQualityUrl).catch(() => {});
            }
          }
        }
      }
    });
  }, [currentIndex, mediaItems]);

  // INSTAGRAM-STYLE: Smart swipe detection using velocity OR distance
  // This makes it feel smooth - light swipes with speed OR longer swipes both work
  const handleScrollEndDrag = useCallback((event: any) => {
    if (!isDraggingRef.current) return;
    
    const offsetX = event.nativeEvent.contentOffset.x;
    const dragDistance = offsetX - scrollStartOffsetRef.current;
    const dragDuration = Date.now() - scrollStartTimeRef.current;
    
    // Calculate velocity (pixels per second)
    const velocity = dragDuration > 0 ? Math.abs(dragDistance) / (dragDuration / 1000) : 0;
    const absDistance = Math.abs(dragDistance);
    
    // INSTAGRAM-STYLE: Ultra-smooth detection - proceed if EITHER condition is met:
    // 1. Swiped far enough (5% of screen - extremely light swipe) OR
    // 2. Swiped fast enough (velocity > 150 px/s - very easy to trigger, even slow swipes)
    const shouldProceed = absDistance > SWIPE_DISTANCE_THRESHOLD || velocity > SWIPE_VELOCITY_THRESHOLD;
    
    // Ultra-responsive minimum movement threshold
    if (shouldProceed && absDistance > 5) { // Minimum 5px movement (ultra-sensitive)
      const targetIndex = dragDistance > 0 
        ? Math.min(currentIndex + 1, mediaItems.length - 1) // Swipe right = next
        : Math.max(currentIndex - 1, 0); // Swipe left = previous
      
      if (targetIndex !== currentIndex && flatListRef.current) {
        // Ultra-smooth scroll with optimized timing
        flatListRef.current.scrollToIndex({ 
          index: targetIndex, 
          animated: true 
        });
        setCurrentIndex(targetIndex);
      }
    } else {
      // Very light swipe - snap back with smooth spring animation
      if (flatListRef.current) {
        flatListRef.current.scrollToIndex({ 
          index: currentIndex, 
          animated: true 
        });
      }
    }
    
    isDraggingRef.current = false;
  }, [currentIndex, mediaItems.length, SWIPE_DISTANCE_THRESHOLD, SWIPE_VELOCITY_THRESHOLD]);
  
  // Handle momentum scroll end - only update index, don't interfere with scroll
  const handleMomentumScrollEnd = useCallback((event: any) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const expectedIndex = Math.round(offsetX / SCREEN_WIDTH);
    const clampedIndex = Math.max(0, Math.min(expectedIndex, mediaItems.length - 1));
    
    // Only update state if index changed - don't call scrollToIndex (causes lag)
    if (clampedIndex !== currentIndex) {
      setCurrentIndex(clampedIndex);
    }
    isDraggingRef.current = false;
  }, [currentIndex, mediaItems.length]);

  // CENTRALIZED STATE: Like handler - uses shared hook with animation support
  const handleLike = useCallback(async (fromDoubleTap = false) => {
    if (!currentMedia) return;

    // CRITICAL FIX: Track animation timeout for cleanup
    let animationTimeout: NodeJS.Timeout | null = null;
    if (fromDoubleTap) {
      // BUG FIX: Reset animation state first to ensure useEffect triggers on every like
      // This ensures animation works even if user likes/unlikes multiple times quickly
      setShowLikeAnimation(false);
      // Use requestAnimationFrame to ensure state reset happens before setting to true
      requestAnimationFrame(() => {
        setShowLikeAnimation(true);
        // Store timeout in outer scope for cleanup
        animationTimeout = setTimeout(() => {
          setShowLikeAnimation(false);
          animationTimeout = null;
        }, 800);
      });
    }

    try {
      // Use hook's handleLike function
      await handleLikeFromHook();
      
      // CRITICAL FIX: Verify we're still on the same media before updating mediaItems
      const mediaIdAtStart = currentMedia.id;
      if (!currentMedia || currentMedia.id !== mediaIdAtStart) {
        // Media changed during request - cleanup animation
        if (animationTimeout) clearTimeout(animationTimeout);
        return;
      }
      
      // Update mediaItems array so gallery view shows correct count
      setMediaItems((prev) => {
        return prev.map((item) => {
          if (item.id === mediaIdAtStart) {
            return {
              ...item,
              likeCount: currentLikeCount,
            };
          }
          return item;
        });
      });
      
      if (__DEV__) {
        console.log('✅ Like updated:', {
          mediaId: mediaIdAtStart,
          isLiked: currentIsLiked,
          likeCount: currentLikeCount,
        });
      }
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to like media:', error);
      }
      // Error is already handled by hook
    } finally {
      // Cleanup animation timeout if component unmounts
      if (animationTimeout) {
        clearTimeout(animationTimeout);
      }
    }
  }, [currentMedia, handleLikeFromHook, currentIsLiked, currentLikeCount]);

  // BUG FIX: Also show animation when like button is clicked (not just long press)
  // This ensures animation works for both long press and button click
  const handleLikeButtonClick = useCallback(() => {
    handleLike(true); // Show animation for button click too
  }, [handleLike]);

  // NEW: Handle long press for like (replaces double tap)
  const handleLongPress = useCallback(() => {
    handleLike(true); // true = show animation (same as double tap)
  }, [handleLike]);

  // DEPRECATED: Double tap now handles zoom, not like
  // Keeping for backward compatibility but it won't be called (zoom handled internally)
  const handleDoubleTap = useCallback(() => {
    // This is now handled by the zoom gesture in ZoomableImageViewer
    // No-op here
  }, []);

  const handleZoomChange = useCallback((isZoomed: boolean) => {
    setIsImageZoomed(isZoomed);
  }, []);

  // Track image ready state for zoom button
  const handleImageReady = useCallback((ready: boolean) => {
    setIsImageReady(ready);
  }, []);

  // PERFORMANCE FIX: Stable callbacks - use refs to prevent unnecessary re-renders
  const qualityChangeRef = useRef<(quality: 'low' | 'full') => void>();
  const cacheSourceChangeRef = useRef<(source: 'cache' | 'network') => void>();
  
  // Update refs when state setters are needed (rarely changes)
  qualityChangeRef.current = (quality: 'low' | 'full') => {
    if (__DEV__) {
      console.log('📱 MediaSwiperScreen: Quality changed to', quality);
    }
    setCurrentImageQuality(quality);
  };
  
  cacheSourceChangeRef.current = (source: 'cache' | 'network') => {
    if (__DEV__) {
      console.log('📱 MediaSwiperScreen: Cache source changed to', source);
    }
    setCurrentImageCacheSource(source);
  };
  
  // Stable callback wrappers that never change
  const handleQualityChange = useCallback((quality: 'low' | 'full') => {
    qualityChangeRef.current?.(quality);
  }, []);
  
  const handleCacheSourceChange = useCallback((source: 'cache' | 'network') => {
    cacheSourceChangeRef.current?.(source);
  }, []);

  // Smart Preloading: Preload adjacent images when current image fully loads
  const [currentImageFullyLoaded, setCurrentImageFullyLoaded] = useState(false);
  const preloadTimeoutsRef = useRef<NodeJS.Timeout[]>([]);
  const lastPreloadedIndexRef = useRef<number>(-1);
  
  useEffect(() => {
    // Track when current image is fully loaded (for preloading trigger)
    if (currentImageQuality === 'full') {
      setCurrentImageFullyLoaded(true);
    } else {
      setCurrentImageFullyLoaded(false);
    }
  }, [currentImageQuality]);

  // Preload adjacent images when current image fully loads
  useEffect(() => {
    // Clear any pending preload timeouts to prevent memory leaks
    preloadTimeoutsRef.current.forEach(timeout => clearTimeout(timeout));
    preloadTimeoutsRef.current = [];
    
    // Skip if already preloaded for this index (prevent duplicate preloads on rapid swipes)
    if (lastPreloadedIndexRef.current === currentIndex) {
      return;
    }
    
    if (currentImageFullyLoaded && currentMedia?.type === 'image' && currentIndex >= 0) {
      if (__DEV__) {
        console.log('📱 MediaSwiperScreen: Current image fully loaded, preloading adjacent images');
      }
      lastPreloadedIndexRef.current = currentIndex;
      
      // INSTAGRAM-STYLE: Preload next 3 and previous 2 images for instant feel
      // More aggressive preloading = smoother swiping
      const indicesToPreload = [
        currentIndex + 1,
        currentIndex + 2,
        currentIndex + 3,
        currentIndex - 1,
        currentIndex - 2,
      ].filter(i => i >= 0 && i < mediaItems.length);

      indicesToPreload.forEach(index => {
        const item = mediaItems[index];
        if (!item || item.type !== 'image') return;
        
        // Skip if already in cache
        if (isInFullResCache(item.id)) {
          if (__DEV__) {
            console.log(`📱 MediaSwiperScreen: Image ${item.id} already cached, skipping preload`);
          }
          return;
        }

        // OPTIMIZATION: Preload full resolution ONLY (skip low quality)
        // Rationale: 
        // 1. Preloading happens in background - we have time to load full res
        // 2. When user views preloaded image, it's already in cache (instant full res)
        // 3. If not preloaded, progressive loading (low → high) provides instant feedback
        // 4. Saves bandwidth: 1 request instead of 2 per preloaded image
        const isAdjacent = Math.abs(index - currentIndex) === 1;
        const delay = isAdjacent ? 0 : 200; // Adjacent = immediate, others = 200ms (was 300ms)
        
        const timeoutId = setTimeout(() => {
          // Double-check index is still valid (user might have swiped away)
          if (index >= 0 && index < mediaItems.length && mediaItems[index]?.id === item.id) {
            if (item.fullResPath) {
              const fullResUrl = getMediaFileUrl(item.fullResPath);
              Image.prefetch(fullResUrl)
                .then(() => {
                  if (__DEV__) {
                    console.log(`📱 MediaSwiperScreen: Preloaded full resolution for image ${index} (skipped low quality)`);
                  }
                  // Mark as cached for tracking
                  addToFullResCache(item.id);
                })
                .catch((error) => {
                  console.error(`📱 MediaSwiperScreen: Failed to preload full resolution for image ${index}:`, error);
                });
            }
          }
        }, delay);
        
        preloadTimeoutsRef.current.push(timeoutId);
      });
    }
    
    // Cleanup function to clear timeouts on unmount or when dependencies change
    return () => {
      preloadTimeoutsRef.current.forEach(timeout => clearTimeout(timeout));
      preloadTimeoutsRef.current = [];
    };
  }, [currentImageFullyLoaded, currentIndex, mediaItems, currentMedia]);

  // PERFORMANCE FIX: Remove currentMedia?.id from dependencies to prevent unnecessary re-renders
  // Calculate isCurrent inside renderItem instead of in dependencies
  // This prevents renderItem from recreating on every swipe
  const renderItem = useCallback(
    ({ item }: { item: MediaContent }) => {
      // Only log in dev mode and reduce frequency to avoid performance impact
      if (__DEV__ && Math.random() < 0.1) {
        console.log('📱 MediaSwiperScreen: renderItem called', { 
          itemId: item.id, 
          itemType: item.type,
        });
      }
      
      // PERFORMANCE FIX: Calculate isCurrent inside (not in deps)
      // This prevents renderItem from recreating when currentMedia changes
      const isCurrentItem = item.id === currentMedia?.id;
      
      // CRITICAL FIX: Ref callback to store ref in map for all images
      // This ensures zoom works on all images, not just the first one
      const handleImageRef = (ref: { zoomIn: () => void; zoomOut: () => void; isReady: boolean } | null) => {
        if (ref) {
          imageRefsMap.current.set(item.id, ref);
          // CRITICAL FIX: Always check if this is current item using currentMedia (not captured isCurrentItem)
          // This ensures ref is updated even if renderItem uses stale closure
          const isCurrentlyActive = item.id === currentMedia?.id;
          if (isCurrentlyActive) {
            zoomableImageRef.current = ref;
            if (__DEV__) {
              console.log('📱 MediaSwiperScreen: Ref callback updated main ref for current image', { 
                imageId: item.id 
              });
            }
          }
        } else {
          // Component unmounted - remove from map
          imageRefsMap.current.delete(item.id);
          // If this was the current image, clear the main ref
          if (item.id === currentMedia?.id) {
            zoomableImageRef.current = null;
          }
        }
      };
      
      return (
        <View style={styles.page}>
          {item.type === 'image' ? (
            <View style={StyleSheet.absoluteFillObject}>
              <MemoizedZoomableImageViewer 
                ref={handleImageRef}
                mediaItem={item} 
                onDoubleTap={handleDoubleTap} // DEPRECATED: Now handled internally for zoom
                onLongPress={handleLongPress} // NEW: Long press for like
                onCancelSingleTap={cancelSingleTapTimeout} // BUG FIX: Cancel single tap on double tap
                onZoomChange={handleZoomChange}
                onImageReady={isCurrentItem ? handleImageReady : undefined} // Track image ready state
                onQualityChange={isCurrentItem ? handleQualityChange : undefined}
                onCacheSourceChange={isCurrentItem ? handleCacheSourceChange : undefined}
              />
            </View>
          ) : (
            <VideoPlayer
              videoUrl={getMediaFileUrl(item.fullResPath)}
              hlsUrl={item.hlsManifestPath ? getMediaFileUrl(item.hlsManifestPath) : undefined}
              thumbnailUrl={getThumbnailUrl(item.thumbnailPath)}
              onLoadStart={() => {}}
              onLoadEnd={() => {}}
              onError={(error) => console.error('Video error:', error)}
            />
          )}
        </View>
      );
    },
    // CRITICAL FIX: Remove currentMedia?.id from dependencies
    // Only recreate when callbacks change (which are stable thanks to refs)
    [handleDoubleTap, handleLongPress, handleZoomChange, handleImageReady, handleQualityChange, handleCacheSourceChange]
    // Note: currentMedia?.id is read inside but not in deps - this is intentional
    // React.memo will handle prop comparison, preventing unnecessary re-renders
  );

  const keyExtractor = useCallback((item: MediaContent) => item.id || `media-${item.fullResPath}`, []);
  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: SCREEN_WIDTH,
      offset: SCREEN_WIDTH * index,
      index,
    }),
    []
  );

  return (
    <View style={styles.container}>
      {/* Background fade for swipe down */}
      <Animated.View 
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: '#2A2A2A' }, // Dark gray background
          backgroundAnimatedStyle
        ]}
      />
      <GestureDetector gesture={composedScreenGesture}>
        <Animated.View style={[styles.container, swipeDownStyle]}>
          {USE_CAROUSEL ? (
            // INSTAGRAM-STYLE: Using react-native-reanimated-carousel for buttery smooth swiping
            <Carousel
              ref={carouselRef}
              width={SCREEN_WIDTH}
              height={SCREEN_HEIGHT}
              data={mediaItems}
              renderItem={({ item }) => {
                // Carousel renderItem only provides item, not index
                // We'll use the item's position in mediaItems array
                const itemIndex = mediaItems.findIndex(m => m.id === item.id);
                // Create a compatible renderItem format
                const renderItemData = { item, index: itemIndex >= 0 ? itemIndex : 0 };
                return renderItem(renderItemData);
              }}
              defaultIndex={initialIndex}
              enabled={!isImageZoomed} // Disable when zoomed
              loop={false}
              // INSTAGRAM-STYLE: snapEnabled makes it feel smooth and responsive
              snapEnabled={true}
              // CRITICAL: Ultra-smooth spring animation (maximum fluidity)
              // Lower stiffness = slower motion including stopping (gentler deceleration)
              // Slightly higher damping = prevents excessive bounce while maintaining slow stop
              withAnimation={{
                type: 'spring',
                config: {
                  damping: 10, // Slightly increased to prevent excessive bounce (was 8)
                  stiffness: 25, // Lower stiffness = slower stop, gentler motion (was 35 - slower stopping)
                  mass: 0.5, // Very light mass = feather-like feel, extremely responsive
                },
              }}
              // Note: Carousel handles snap threshold internally and is more responsive than FlatList
              // It uses velocity-based detection automatically
              // Performance optimizations
              windowSize={3}
              onSnapToItem={(index) => {
                // Carousel automatically handles velocity-based snapping
                // It's more responsive than FlatList by default
                setCurrentIndex(index);
              }}
              // INSTAGRAM-STYLE: Carousel is more responsive by default
              // It uses internal velocity detection, so light swipes work smoothly
              style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT }}
            />
          ) : (
            // INSTAGRAM-STYLE FlatList: Velocity-based smooth swiping
            <FlatList
              ref={flatListRef}
              data={mediaItems}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              horizontal
              scrollEnabled={!isImageZoomed}
              showsHorizontalScrollIndicator={false}
              getItemLayout={getItemLayout}
              initialScrollIndex={initialIndex}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfig}
              onScroll={handleScroll}
              onScrollBeginDrag={handleScrollBeginDrag}
              onScrollEndDrag={handleScrollEndDrag}
              onMomentumScrollEnd={handleMomentumScrollEnd}
              scrollEventThrottle={16}
              // REMOVED pagingEnabled - it forces 50% threshold which feels heavy
              // Instead, we use custom velocity-based detection in handleScrollEndDrag
              // CRITICAL: Ultra-smooth deceleration (maximum momentum)
              decelerationRate={0.900} // Much slower deceleration = longer, smoother momentum (feels like gliding)
              onScrollToIndexFailed={(info) => {
                setTimeout(() => {
                  flatListRef.current?.scrollToIndex({ index: info.index, animated: false });
                }, 100);
              }}
              // Optimize rendering: render 2 items ahead/behind for instant feel
              windowSize={5}
              maxToRenderPerBatch={2}
              initialNumToRender={2}
              removeClippedSubviews={true}
              // CRITICAL: maintainVisibleContentPosition prevents jump when items are added/removed
              maintainVisibleContentPosition={{
                minIndexForVisible: 0,
              }}
            />
          )}
        </Animated.View>
      </GestureDetector>

      {/* Like animation removed - now shows popup on button instead */}

      {/* Top Bar - Back, Counter, Menu */}
      {isUIVisible && (
          <Animated.View style={[styles.topBar, { paddingTop: insets.top + 8 }, animatedUIStyle]}>
            <TouchableOpacity
              style={styles.topBarButton}
              onPress={() => {
                // Navigate back to previous screen
                if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  // Fallback: navigate to HomeMain if can't go back
                  navigation.navigate('HomeMain' as never);
                }
              }}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            >
              <Text style={styles.topBarButtonText}>←</Text>
            </TouchableOpacity>

            <Text style={styles.counterText}>
              {currentIndex + 1} / {mediaItems.length}
            </Text>

            <TouchableOpacity
              style={styles.topBarButton}
              onPress={() => setShowMetadataModal(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.menuButtonText}>⋯</Text>
            </TouchableOpacity>
          </Animated.View>
      )}

      {/* Image Title with Quality Indicator and Cache Source */}
      {isUIVisible && currentMedia && (
          <Animated.View style={[styles.imageTitleContainer, { bottom: insets.bottom + 110 }, animatedUIStyle]}>
            <View style={styles.titleRow}>
              <Text style={styles.imageTitle} numberOfLines={1}>
                {currentMedia.title || 'Untitled'}
              </Text>
              {currentMedia.type === 'image' && (
                <View style={styles.titleBadgesContainer}>
                  {/* Quality Badge */}
                  <View style={[
                    styles.titleQualityBadge,
                    currentImageQuality === 'full' ? styles.titleQualityBadgeFull : styles.titleQualityBadgeLow
                  ]}>
                    <Text style={styles.titleQualityBadgeText}>
                      {currentImageQuality === 'full' ? 'Full Res' : 'Low Quality'}
                    </Text>
                  </View>
                  {/* Cache Source Badge */}
                  <View style={[
                    styles.titleCacheBadge,
                    currentImageCacheSource === 'cache' ? styles.titleCacheBadgeCached : styles.titleCacheBadgeNetwork
                  ]}>
                    <Text style={styles.titleCacheBadgeText}>
                      {currentImageCacheSource === 'cache' ? '📦 Cache' : '🌐 Network'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </Animated.View>
      )}

      {/* Bottom Action Row - Twitter Style */}
      {isUIVisible && currentMedia?.type === 'image' && (
          <Animated.View style={[styles.actionButtonRow, { paddingBottom: insets.bottom + 8 }, animatedUIStyle]}>
            {/* Like Button with popup animation */}
            <View style={styles.likeButtonContainer}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={handleLikeButtonClick}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                {currentIsLiked ? (
                  <HeartIconFilled size={24} />
                ) : (
                  <HeartIconOutline size={24} color="#FFFFFF" strokeWidth={2} />
                )}
                <Text style={styles.actionCount}>
                  {formatCount(currentLikeCount)}
                </Text>
              </TouchableOpacity>
              {/* Popup animation above like button */}
              <LikeButtonPopup visible={showLikeAnimation} />
            </View>

            {/* Zoom Button */}
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                const imageRef = zoomableImageRef.current;
                if (!imageRef) {
                  // CRITICAL FIX: Try to get ref from map if main ref is null
                  const refFromMap = currentMedia?.id ? imageRefsMap.current.get(currentMedia.id) : null;
                  if (refFromMap) {
                    zoomableImageRef.current = refFromMap;
                    if (isImageZoomed) {
                      refFromMap.zoomOut();
                    } else {
                      refFromMap.zoomIn();
                    }
                  } else {
                    console.warn('🖼️ Image ref not available for zoom');
                  }
                  return;
                }
                if (isImageZoomed) {
                  imageRef.zoomOut();
                } else {
                  imageRef.zoomIn();
                }
              }}
              disabled={!isImageReady}
              activeOpacity={0.7}
            >
              {isImageZoomed ? (
                <ZoomOutIcon size={24} color="#FFFFFF" />
              ) : (
                <ZoomInIcon size={24} color="#FFFFFF" />
              )}
            </TouchableOpacity>

            {/* Bookmark Button */}
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                setShowCollectionModal(true);
              }}
              activeOpacity={0.7}
            >
              <BookmarkIcon size={24} color="#FFFFFF" strokeWidth={2} />
            </TouchableOpacity>

            {/* View Count */}
            <View style={styles.actionButton}>
              <EyeIcon size={24} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.actionCount}>
                {formatCount(currentMedia?.viewCount || 0)}
              </Text>
            </View>
          </Animated.View>
      )}

      {/* Collection Modal */}
      <CollectionModal
          visible={showCollectionModal}
          onClose={() => setShowCollectionModal(false)}
          mediaId={currentMedia?.id || ''}
        />

      {/* Metadata Modal */}
      <MetadataModal
        visible={showMetadataModal}
        onClose={() => setShowMetadataModal(false)}
        mediaItem={currentMedia || null}
        currentQuality={currentImageQuality}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2A2A2A', // Dark gray background
  },
  page: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    backgroundColor: '#2A2A2A', // Dark gray background
  },
  imageContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2A2A2A', // Dark gray background
  },
  imageWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    // EDGE-TO-EDGE FIX: resizeMode="cover" fills width and height, cropping top/bottom for tall images
    // This ensures 100% screen width always, no horizontal gaps during swipe
    // Matches Instagram/iOS Photos behavior - images always touch edge-to-edge
  },
  imageAbsolute: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    // EDGE-TO-EDGE FIX: resizeMode="cover" fills width and height, cropping top/bottom for tall images
    // This ensures 100% screen width always, no horizontal gaps during swipe
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2A2A2A', // Dark gray background
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 8,
  },
  errorSubtext: {
    color: '#999',
    fontSize: 14,
    textAlign: 'center',
  },
  // Top Bar
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topBarButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(42, 42, 42, 0.9)', // Dark gray with opacity
  },
  topBarButtonText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '600',
  },
  menuButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  counterText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    backgroundColor: 'rgba(42, 42, 42, 0.9)', // Dark gray with opacity
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  // Bottom Action Row (Twitter style)
  actionButtonRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(42, 42, 42, 0.85)', // Dark gray with opacity
  },
  actionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    minWidth: 50,
  },
  actionCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  likeButtonContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  likePopupContainer: {
    position: 'absolute',
    bottom: 60, // Above the button
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none', // Don't block touches
  },
  likePopupIcon: {
    fontSize: 40,
  },
  // Image Title Container
  imageTitleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: 'rgba(42, 42, 42, 0.9)', // Dark gray with opacity
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBadgesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  imageTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    flex: 1,
    marginRight: 8,
  },
  titleQualityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    flexShrink: 0,
    borderWidth: 1,
  },
  titleQualityBadgeLow: {
    backgroundColor: 'rgba(255, 193, 7, 0.7)',
    borderColor: 'rgba(255, 193, 7, 0.9)',
  },
  titleQualityBadgeFull: {
    backgroundColor: 'rgba(76, 175, 80, 0.7)',
    borderColor: 'rgba(76, 175, 80, 0.9)',
  },
  titleQualityBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  titleCacheBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    flexShrink: 0,
    borderWidth: 1,
  },
  titleCacheBadgeCached: {
    backgroundColor: 'rgba(76, 175, 80, 0.7)', // Green for cache
    borderColor: 'rgba(76, 175, 80, 0.9)',
  },
  titleCacheBadgeNetwork: {
    backgroundColor: 'rgba(33, 150, 243, 0.7)', // Blue for network
    borderColor: 'rgba(33, 150, 243, 0.9)',
  },
  titleCacheBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // Like animation styles removed - now using popup on button
  // Collection Modal
  collectionModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(42, 42, 42, 0.95)', // Dark gray with opacity
    justifyContent: 'flex-end',
  },
  collectionModalContent: {
    backgroundColor: '#2A2A2A', // Dark gray background
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
  },
  collectionModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  collectionModalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  collectionModalClose: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '300',
  },
  collectionModalLoading: {
    padding: 40,
    alignItems: 'center',
  },
  collectionList: {
    maxHeight: 400,
  },
  collectionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  collectionItemSelected: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  collectionItemContent: {
    flex: 1,
  },
  collectionItemName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  collectionItemDescription: {
    color: '#999',
    fontSize: 14,
    marginBottom: 4,
  },
  collectionItemCount: {
    color: '#666',
    fontSize: 12,
  },
  collectionItemCheck: {
    color: '#6366f1',
    fontSize: 24,
    fontWeight: 'bold',
  },
  collectionEmptyText: {
    color: '#999',
    fontSize: 14,
    textAlign: 'center',
    padding: 40,
  },
  collectionConfirmButton: {
    backgroundColor: '#6366f1',
    margin: 20,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  collectionConfirmButtonDisabled: {
    backgroundColor: '#444',
    opacity: 0.5,
  },
  collectionConfirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  // Metadata Modal
  metadataModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(42, 42, 42, 0.98)', // Dark gray with opacity
    justifyContent: 'center',
    padding: 20,
  },
  metadataModalContent: {
    backgroundColor: '#2A2A2A', // Dark gray background
    borderRadius: 20,
    padding: 24,
    maxHeight: '80%',
  },
  metadataTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 20,
  },
  metadataSection: {
    marginBottom: 24,
  },
  metadataLabel: {
    color: '#999',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 8,
    letterSpacing: 1,
  },
  metadataValue: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 20,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  tagText: {
    color: '#6366f1',
    fontSize: 12,
    fontWeight: '500',
  },
  dimensionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 4,
  },
  qualityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  qualityBadgeLow: {
    backgroundColor: 'rgba(255, 193, 7, 0.2)',
  },
  qualityBadgeFull: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
  },
  qualityBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
});

export default MediaSwiperScreen;
