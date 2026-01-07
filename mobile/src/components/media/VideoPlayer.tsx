import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Text,
  Image,
} from 'react-native';
import { colors, spacing, typography } from '../../utils/theme';

// Lazy import expo-av to avoid loading Audio/Recording modules
let Video: any = null;
let ResizeMode: any = null;

try {
  const expoAv = require('expo-av');
  Video = expoAv.Video;
  ResizeMode = expoAv.ResizeMode;
} catch (error) {
  console.warn('expo-av not available:', error);
}

interface VideoPlayerProps {
  videoUrl: string;
  hlsUrl?: string;
  thumbnailUrl?: string;
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onError?: (error: string) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = React.memo(({
  videoUrl,
  hlsUrl,
  thumbnailUrl,
  onLoadStart,
  onLoadEnd,
  onError,
}) => {
  const videoRef = useRef<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [avAvailable] = useState(!!Video);
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isLoadingRef = useRef(true);
  const hasLoadedRef = useRef(false); // Track if video ever loaded
  
  // FIX: Use refs for callbacks to prevent re-renders when callbacks change
  const onLoadStartRef = useRef(onLoadStart);
  const onLoadEndRef = useRef(onLoadEnd);
  const onErrorRef = useRef(onError);
  
  // Update refs when callbacks change (but don't trigger re-renders)
  useEffect(() => {
    onLoadStartRef.current = onLoadStart;
    onLoadEndRef.current = onLoadEnd;
    onErrorRef.current = onError;
  }, [onLoadStart, onLoadEnd, onError]);

  // FIX: Memoize sourceUri to prevent useEffect from re-running unnecessarily
  const sourceUri = useMemo(() => hlsUrl || videoUrl, [hlsUrl, videoUrl]);


  // Check if expo-av is available
  useEffect(() => {
    if (!Video) {
      const errorMsg = 'Video player not available. Please restart the app.';
      setHasError(true);
      setErrorMessage(errorMsg);
      setIsLoading(false);
      onErrorRef.current?.(errorMsg);
    }
  }, []);

  // Validate source URI
  if (!sourceUri || sourceUri.trim() === '') {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No video source available</Text>
      </View>
    );
  }

  // Validate URL format
  if (!sourceUri.startsWith('http://') && !sourceUri.startsWith('https://')) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Invalid video URL</Text>
        <Text style={styles.errorSubtext}>URL must start with http:// or https://</Text>
      </View>
    );
  }

  // If expo-av is not available, show fallback
  if (!Video || !avAvailable) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Video player not available</Text>
        <Text style={styles.errorSubtext}>
          Please restart the app or rebuild with: npx expo start --clear
        </Text>
        {thumbnailUrl && (
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.fallbackThumbnail}
            resizeMode="contain"
          />
        )}
      </View>
    );
  }

  // Define handlers before useEffect that uses them
  const handleError = useCallback((error: any) => {
    if (__DEV__) {
      console.error('Video error:', error, 'URL:', sourceUri);
    }
    
    // Clear loading timeout
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
      loadingTimeoutRef.current = null;
    }
    
    setIsLoading(false);
    isLoadingRef.current = false;
    setHasError(true);
    
    const errorMsg = typeof error === 'string' 
      ? error 
      : error?.error || error?.message || 'Unknown video loading error';
    
    setErrorMessage(errorMsg);
    onErrorRef.current?.(errorMsg);
  }, [sourceUri]); // FIX: Only depend on sourceUri, use ref for callback

  const handleLoadStart = useCallback(() => {
    setIsLoading(true);
    isLoadingRef.current = true;
    onLoadStartRef.current?.();
  }, []); // FIX: No dependencies - use ref instead

  const handleLoad = useCallback((_playbackStatus: any) => {
    // Clear loading timeout
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
      loadingTimeoutRef.current = null;
    }
    
    setIsLoading(false);
    isLoadingRef.current = false;
    hasLoadedRef.current = true;
    
    onLoadEndRef.current?.();
  }, []); // FIX: No dependencies - use ref instead

  useEffect(() => {
    // Reset state when source changes
    setIsLoading(true);
    isLoadingRef.current = true;
    hasLoadedRef.current = false;
    setHasError(false);
    setErrorMessage('');
    
    // Clear any existing timeout
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
    }
    
    // Set timeout to detect if video is taking too long to load (30 seconds)
    loadingTimeoutRef.current = setTimeout(() => {
      // Check current loading state via ref (not closure)
      if (isLoadingRef.current && !hasLoadedRef.current) {
        if (__DEV__) {
          console.warn('Video loading timeout after 30 seconds:', sourceUri);
        }
        handleError('Video loading timeout after 30 seconds. Please check your connection and try again.');
      }
    }, 30000);
    
    return () => {
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, [sourceUri, handleError]);

  if (hasError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Failed to load video</Text>
        <Text style={styles.errorSubtext}>{errorMessage}</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setHasError(false);
            setErrorMessage('');
            setIsLoading(true);
            isLoadingRef.current = true;
            hasLoadedRef.current = false;
            videoRef.current?.reloadAsync?.();
          }}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Video
        ref={videoRef}
        style={styles.video}
        source={{ uri: sourceUri }}
        useNativeControls={true}
        resizeMode={ResizeMode?.CONTAIN || 'contain'}
        shouldPlay={false}
        isLooping={false}
        videoStyle={styles.videoInner}
        onLoadStart={handleLoadStart}
        onLoad={handleLoad}
        onError={(error: any) => {
          handleError(error);
        }}
        onPlaybackStatusUpdate={(newStatus: any) => {
          // Check if video is loaded and hide loading spinner
          if (newStatus?.isLoaded && isLoadingRef.current) {
            // Video loaded but onLoad didn't fire - hide loading
            if (loadingTimeoutRef.current) {
              clearTimeout(loadingTimeoutRef.current);
              loadingTimeoutRef.current = null;
            }
            setIsLoading(false);
            isLoadingRef.current = false;
            hasLoadedRef.current = true;
            onLoadEnd?.();
          }
          
          // Check for errors in playback status
          if (newStatus?.error) {
            handleError(newStatus.error);
          }
        }}
      />

      {/* Loading indicator */}
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading video...</Text>
        </View>
      )}
    </View>
  );
}, (prevProps, nextProps) => {
  // FIX: Only re-render if video URLs actually change, not on callback changes
  return (
    prevProps.videoUrl === nextProps.videoUrl &&
    prevProps.hlsUrl === nextProps.hlsUrl &&
    prevProps.thumbnailUrl === nextProps.thumbnailUrl
  );
});

VideoPlayer.displayName = 'VideoPlayer';

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#000',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    aspectRatio: 16 / 9, // CRITICAL: Provides explicit dimensions
    minHeight: 200,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  videoInner: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  loadingText: {
    ...typography.body,
    color: '#fff',
    marginTop: spacing.md,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
    padding: spacing.xl,
    minHeight: 200,
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    marginBottom: spacing.md,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  errorSubtext: {
    ...typography.caption,
    color: '#999',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: 8,
    marginTop: spacing.lg,
  },
  retryButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  fallbackThumbnail: {
    width: '100%',
    height: 200,
    marginTop: spacing.lg,
  },
});

export default VideoPlayer;