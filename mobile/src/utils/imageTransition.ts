/**
 * PHASE 4: Image Transition Utilities
 * 
 * Utilities for smooth thumbnail → detail view transitions
 * Ensures no visual jumps or flickers
 */

import { Dimensions } from 'react-native';

export interface ImageTransitionState {
  thumbnailUrl: string;
  previewUrl?: string; // Medium quality preview
  originalUrl: string;
  currentStage: 'thumbnail' | 'preview' | 'original';
  thumbnailLoaded: boolean;
  previewLoaded: boolean;
  originalLoaded: boolean;
}

/**
 * Calculate initial display size for image
 * Ensures no size jump when transitioning from thumbnail to detail
 */
export function calculateInitialImageSize(
  imageWidth: number,
  imageHeight: number,
  screenWidth: number = Dimensions.get('window').width,
  _screenHeight: number = Dimensions.get('window').height
): { width: number; height: number } {
  // If image is wider than screen, fit to screen width
  if (imageWidth > screenWidth) {
    const aspectRatio = imageHeight / imageWidth;
    return {
      width: screenWidth,
      height: screenWidth * aspectRatio,
    };
  }
  
  // If image is narrower than screen, scale up to screen width
  // This ensures consistent sizing
  const aspectRatio = imageHeight / imageWidth;
  return {
    width: screenWidth,
    height: screenWidth * aspectRatio,
  };
}

/**
 * Progressive image loading sequence
 * Returns URLs in order: thumbnail → preview → original
 */
export function getProgressiveImageUrls(
  thumbnailPath: string | undefined,
  mediumPath: string | undefined,
  originalPath: string | undefined,
  getThumbnailUrl: (path?: string) => string | undefined,
  getMediumImageUrl: (path?: string) => string | undefined,
  getMediaFileUrl: (path?: string) => string
): {
  thumbnailUrl?: string;
  previewUrl?: string;
  originalUrl?: string;
} {
  return {
    thumbnailUrl: thumbnailPath ? getThumbnailUrl(thumbnailPath) : undefined,
    previewUrl: mediumPath ? getMediumImageUrl(mediumPath) : undefined, // Use medium as preview
    originalUrl: originalPath ? getMediaFileUrl(originalPath) : undefined,
  };
}

