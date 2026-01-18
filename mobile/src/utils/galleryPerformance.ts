/**
 * PHASE 2: Gallery Performance Utilities
 * 
 * Utilities for calculating visible items, tracking scroll, and managing memory windows
 */

import { Dimensions, ScaledSize } from 'react-native';
import { spacing } from './theme';

export interface VisibleItemCalculation {
  visibleCount: number;
  cardWidth: number;
  cardHeight: number;
  itemsPerRow: number;
  rowsPerScreen: number;
}

export interface ScrollMetrics {
  velocity: number; // pixels per second
  direction: 'up' | 'down' | 'idle';
  isScrolling: boolean;
  isFastScrolling: boolean;
}

export interface MemoryWindow {
  previousZone: number[]; // indices
  currentZone: number[];  // indices
  nextZone: number[];     // indices
  windowSize: number;
}

/**
 * Calculate how many items are visible on screen at runtime
 * Accounts for screen dimensions, grid layout, and spacing
 */
export function calculateVisibleItems(
  screenDimensions?: ScaledSize,
  numColumns: number = 3
): VisibleItemCalculation {
  const { width, height } = screenDimensions || Dimensions.get('window');
  
  // Calculate card dimensions (same logic as ThumbnailItem)
  // 3-column layout with minimal spacing (2px gaps, 8px padding)
  const horizontalPadding = spacing.sm * 2; // 8px left + 8px right = 16px total
  const horizontalGap = 2; // 2px gap between columns
  const totalGaps = horizontalGap * (numColumns - 1); // 2 gaps for 3 columns = 4px
  const cardWidth = (width - horizontalPadding - totalGaps) / numColumns;
  const cardHeight = cardWidth * 1.0; // Square (1:1) aspect ratio
  
  // Account for header height (approximate)
  const headerHeight = 100; // Approximate header height
  const availableHeight = height - headerHeight;
  
  // Calculate how many rows fit on screen
  const verticalSpacing = 2; // 2px gap between rows (minimal spacing)
  const rowsPerScreen = Math.floor(
    availableHeight / (cardHeight + verticalSpacing)
  );
  
  // Calculate visible items
  const visibleCount = rowsPerScreen * numColumns;
  
  return {
    visibleCount: Math.max(visibleCount, numColumns), // At least one row
    cardWidth,
    cardHeight,
    itemsPerRow: numColumns,
    rowsPerScreen: Math.max(rowsPerScreen, 1),
  };
}

/**
 * Calculate memory window based on visible count
 * Uses 3× strategy: previous zone + current zone + next zone
 */
export function calculateMemoryWindow(
  visibleCount: number,
  totalItems: number,
  currentIndex: number = 0
): MemoryWindow {
  const windowSize = visibleCount * 3; // 3× visible count
  
  // Calculate zone boundaries
  const zoneSize = visibleCount;
  const startIndex = Math.max(0, currentIndex - zoneSize);
  const endIndex = Math.min(totalItems, currentIndex + zoneSize * 2);
  
  // Previous zone (items just scrolled past)
  const previousZoneStart = Math.max(0, startIndex);
  const previousZoneEnd = Math.min(currentIndex, startIndex + zoneSize);
  const previousZone: number[] = [];
  for (let i = previousZoneStart; i < previousZoneEnd; i++) {
    previousZone.push(i);
  }
  
  // Current zone (currently visible)
  const currentZoneStart = previousZoneEnd;
  const currentZoneEnd = Math.min(currentIndex + zoneSize, endIndex);
  const currentZone: number[] = [];
  for (let i = currentZoneStart; i < currentZoneEnd; i++) {
    currentZone.push(i);
  }
  
  // Next zone (items about to become visible)
  const nextZoneStart = currentZoneEnd;
  const nextZoneEnd = Math.min(endIndex, nextZoneStart + zoneSize);
  const nextZone: number[] = [];
  for (let i = nextZoneStart; i < nextZoneEnd; i++) {
    nextZone.push(i);
  }
  
  return {
    previousZone,
    currentZone,
    nextZone,
    windowSize,
  };
}

/**
 * Track scroll position and calculate velocity
 */
export class ScrollTracker {
  private lastScrollY: number = 0;
  private lastScrollTime: number = Date.now();
  private scrollHistory: Array<{ y: number; time: number }> = [];
  private readonly historySize: number = 5;
  private readonly fastScrollThreshold: number = 500; // pixels per second

  updateScrollPosition(scrollY: number): ScrollMetrics {
    const now = Date.now();
    const timeDelta = (now - this.lastScrollTime) / 1000; // Convert to seconds
    const positionDelta = scrollY - this.lastScrollY;
    
    // Calculate velocity (pixels per second)
    const velocity = timeDelta > 0 ? Math.abs(positionDelta / timeDelta) : 0;
    
    // Determine direction
    let direction: 'up' | 'down' | 'idle' = 'idle';
    if (Math.abs(positionDelta) > 1) {
      direction = positionDelta > 0 ? 'down' : 'up';
    }
    
    // Update history
    this.scrollHistory.push({ y: scrollY, time: now });
    if (this.scrollHistory.length > this.historySize) {
      this.scrollHistory.shift();
    }
    
    // Update last values
    this.lastScrollY = scrollY;
    this.lastScrollTime = now;
    
    // Determine if scrolling
    const isScrolling = velocity > 10; // Minimum threshold to consider scrolling
    const isFastScrolling = velocity > this.fastScrollThreshold;
    
    return {
      velocity,
      direction,
      isScrolling,
      isFastScrolling,
    };
  }

  reset(): void {
    this.lastScrollY = 0;
    this.lastScrollTime = Date.now();
    this.scrollHistory = [];
  }
}

/**
 * Get item layout for FlatList optimization
 * Returns fixed dimensions for each item to improve performance
 * Note: For numColumns > 1, FlatList uses columnWrapperStyle, so we calculate row-based offsets
 */
export function getItemLayout(
  cardHeight: number,
  verticalSpacing: number = 2, // 2px vertical gap (minimal spacing)
  numColumns: number = 3
) {
  const rowHeight = cardHeight + verticalSpacing;
  
  return (_data: any, index: number) => {
    const rowIndex = Math.floor(index / numColumns);
    return {
      length: rowHeight,
      offset: rowIndex * rowHeight,
      index,
    };
  };
}

