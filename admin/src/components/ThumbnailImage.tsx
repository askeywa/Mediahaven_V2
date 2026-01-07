import React, { useState } from 'react';
import { Box } from '@mui/material';
import { Image as ImageIcon, VideoLibrary } from '@mui/icons-material';

interface ThumbnailImageProps {
  src: string;
  alt: string;
  type: 'image' | 'video';
  width?: number;
  height?: number;
}

const ThumbnailImage: React.FC<ThumbnailImageProps> = ({
  src,
  alt,
  type,
  width = 120,
  height = 80,
}) => {
  const [imageError, setImageError] = useState(false);
  const [loading, setLoading] = useState(true);
  const imageRef = React.useRef<HTMLImageElement | null>(null);

  // Reset state when src changes
  React.useEffect(() => {
    if (!src) {
      setImageError(true);
      setLoading(false);
      return;
    }
    
    // Reset state when src changes
    setImageError(false);
    setLoading(true);
    
    // Timeout fallback - if image doesn't load within 10 seconds, show error
    // Use a ref to track if image already loaded to prevent timeout from clearing loaded state
    let timeoutId: NodeJS.Timeout;
    let isMounted = true;
    
    timeoutId = setTimeout(() => {
      if (isMounted) {
        // Check if image actually loaded by checking the ref
        if (imageRef.current && imageRef.current.complete && imageRef.current.naturalWidth > 0) {
          // Image loaded successfully, don't set error
          setLoading(false);
          setImageError(false);
        } else {
          // Image didn't load, show error
          setImageError(true);
          setLoading(false);
        }
      }
    }, 10000);
    
    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.target as HTMLImageElement;
    // Only set error if image truly failed (not just loading)
    if (target.complete && target.naturalWidth === 0 && target.naturalHeight === 0) {
      console.error('Thumbnail failed to load:', src);
      setImageError(true);
      setLoading(false);
    } else {
      // Image might still be loading, don't set error yet
      console.warn('Thumbnail load error (might be temporary):', src);
    }
  };

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.target as HTMLImageElement;
    // Only clear loading if image actually loaded successfully
    if (target.complete && target.naturalWidth > 0 && target.naturalHeight > 0) {
      setLoading(false);
      setImageError(false);
    }
  };

  return (
    <Box
      sx={{
        width,
        height,
        position: 'relative',
        borderRadius: 1,
        overflow: 'hidden',
        bgcolor: 'grey.200',
        border: '1px solid #e0e0e0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {!imageError && src ? (
        <>
          {loading && (
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'rgba(255,255,255,0.8)',
                zIndex: 1,
              }}
            >
              <Box
                sx={{
                  width: 20,
                  height: 20,
                  border: '2px solid #1976d2',
                  borderTop: '2px solid transparent',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                  '@keyframes spin': {
                    '0%': { transform: 'rotate(0deg)' },
                    '100%': { transform: 'rotate(360deg)' },
                  },
                }}
              />
            </Box>
          )}
          <img
            ref={imageRef}
            src={src}
            alt={alt}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              opacity: loading ? 0 : 1,
              transition: 'opacity 0.2s ease-in-out',
            }}
            onLoad={handleLoad}
            onError={handleError}
            loading="lazy"
            decoding="async"
          />
          {type === 'video' && !imageError && (
            <Box
              sx={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                bgcolor: 'rgba(0,0,0,0.6)',
                borderRadius: '50%',
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                zIndex: 2,
              }}
            >
              <VideoLibrary sx={{ color: 'white', fontSize: 16 }} />
            </Box>
          )}
        </>
      ) : (
        <Box
          sx={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'grey.100',
          }}
        >
          {type === 'image' ? (
            <ImageIcon sx={{ fontSize: 40, color: 'grey.400' }} />
          ) : (
            <VideoLibrary sx={{ fontSize: 40, color: 'grey.400' }} />
          )}
        </Box>
      )}
    </Box>
  );
};

export default ThumbnailImage;

