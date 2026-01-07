/**
 * PHASE 5: Image Display & Zoom Rules
 * 
 * Defines clear rules for image display and zoom behavior
 * Ensures consistent, predictable behavior matching iPhone Photos standards
 */

import { Dimensions } from 'react-native';

export type ZoomState = 'width-fit' | 'height-fit' | 'custom';

export interface ImageDisplayConfig {
  initialWidth: number;
  initialHeight: number;
  aspectRatio: number;
  zoomState: ZoomState;
}

export interface ZoomLevels {
  widthFit: number; // Scale to fit width (100% screen width)
  heightFit: number; // Scale to fit height (100% screen height)
  doubleZoom: number; // 2× zoom
  maxZoom: number; // Maximum zoom (4×)
}

/**
 * PHASE 5: Calculate initial display size for image
 * Rule: Always display at 100% screen width, adjust height proportionally
 */
export function calculateInitialDisplaySize(
  imageWidth: number,
  imageHeight: number,
  screenWidth: number = Dimensions.get('window').width,
  _screenHeight: number = Dimensions.get('window').height // Unused but kept for API consistency
): ImageDisplayConfig {
  const aspectRatio = imageHeight / imageWidth;
  
  // Always use 100% screen width
  const initialWidth = screenWidth;
  const initialHeight = screenWidth * aspectRatio;
  
  return {
    initialWidth,
    initialHeight,
    aspectRatio,
    zoomState: 'width-fit',
  };
}

/**
 * PHASE 5: Calculate zoom levels for an image
 */
export function calculateZoomLevels(
  imageWidth: number,
  imageHeight: number,
  screenWidth: number = Dimensions.get('window').width,
  screenHeight: number = Dimensions.get('window').height
): ZoomLevels {
  const aspectRatio = imageHeight / imageWidth;
  
  // Width-fit: 100% screen width (initial display)
  const widthFit = 1.0;
  
  // Height-fit: Scale to fit 100% screen height
  const heightFit = screenHeight / (screenWidth * aspectRatio);
  
  // Double zoom: 2×
  const doubleZoom = 2.0;
  
  // Maximum zoom: 4×
  const maxZoom = 4.0;
  
  return {
    widthFit,
    heightFit: Math.max(heightFit, 1.0), // Never zoom out below width-fit
    doubleZoom,
    maxZoom,
  };
}

/**
 * PHASE 5: Determine next zoom state based on current state
 */
export function getNextZoomState(
  currentState: ZoomState,
  currentScale: number,
  zoomLevels: ZoomLevels
): { nextState: ZoomState; targetScale: number } {
  const threshold = 0.1; // Small threshold for comparison
  
  // Check if currently at width-fit
  const isAtWidthFit = Math.abs(currentScale - zoomLevels.widthFit) < threshold;
  
  // Check if currently at height-fit
  const isAtHeightFit = Math.abs(currentScale - zoomLevels.heightFit) < threshold;
  
  // Check if currently at 2×
  const isAtDoubleZoom = Math.abs(currentScale - zoomLevels.doubleZoom) < threshold;
  
  if (currentState === 'width-fit' || isAtWidthFit) {
    // From width-fit: go to height-fit
    return {
      nextState: 'height-fit',
      targetScale: zoomLevels.heightFit,
    };
  } else if (currentState === 'height-fit' || isAtHeightFit) {
    // From height-fit: go to 2×
    return {
      nextState: 'custom',
      targetScale: zoomLevels.doubleZoom,
    };
  } else if (isAtDoubleZoom) {
    // From 2×: go back to width-fit
    return {
      nextState: 'width-fit',
      targetScale: zoomLevels.widthFit,
    };
  } else {
    // Custom zoom: go to width-fit
    return {
      nextState: 'width-fit',
      targetScale: zoomLevels.widthFit,
    };
  }
}

/**
 * PHASE 5: Constrain pan position within image bounds
 */
export function constrainPanPosition(
  translateX: number,
  translateY: number,
  scale: number,
  imageWidth: number,
  imageHeight: number,
  screenWidth: number = Dimensions.get('window').width,
  screenHeight: number = Dimensions.get('window').height
): { x: number; y: number } {
  const scaledWidth = imageWidth * scale;
  const scaledHeight = imageHeight * scale;
  
  // Calculate overflow (how much image extends beyond screen)
  const overflowX = Math.max(0, (scaledWidth - screenWidth) / 2);
  const overflowY = Math.max(0, (scaledHeight - screenHeight) / 2);
  
  // Constrain to bounds
  const constrainedX = Math.max(-overflowX, Math.min(overflowX, translateX));
  const constrainedY = Math.max(-overflowY, Math.min(overflowY, translateY));
  
  return {
    x: constrainedX,
    y: constrainedY,
  };
}

