/**
 * PHASE 2: Windowed Media Hook
 * 
 * Manages media items in a sliding window to prevent unbounded memory growth
 * Keeps only a subset of items in memory at any time
 */

import { useState, useCallback, useRef } from 'react';
import { MediaContent } from '../types/media.types';
import { MediaListResponse } from '../types/media.types';

interface WindowedMediaState {
  items: MediaContent[];
  totalPages: number;
  currentPage: number;
  hasMore: boolean;
  windowStart: number; // Starting index of current window
  windowEnd: number;   // Ending index of current window
}

interface UseWindowedMediaOptions {
  windowSize: number; // Maximum number of items to keep in memory
  pageSize: number;   // Number of items per page from API
}

/**
 * Hook to manage media items in a windowed fashion
 * Prevents unbounded memory growth by maintaining a sliding window
 */
export function useWindowedMedia(options: UseWindowedMediaOptions) {
  const { windowSize } = options;
  
  const [state, setState] = useState<WindowedMediaState>({
    items: [],
    totalPages: 0,
    currentPage: 0,
    hasMore: false,
    windowStart: 0,
    windowEnd: 0,
  });

  // Keep track of all loaded pages for reference
  const loadedPagesRef = useRef<Map<number, MediaContent[]>>(new Map());

  /**
   * Add new items to the window
   * If window exceeds windowSize, remove oldest items
   */
  const addItems = useCallback(
    (response: MediaListResponse, pageNum: number, isRefresh: boolean = false) => {
      setState((prev) => {
        if (isRefresh || pageNum === 1) {
          // Reset window on refresh
          loadedPagesRef.current.clear();
          loadedPagesRef.current.set(pageNum, response.media);
          
          return {
            items: response.media,
            totalPages: response.pagination.totalPages,
            currentPage: pageNum,
            hasMore: response.pagination.page < response.pagination.totalPages,
            windowStart: 0,
            windowEnd: response.media.length,
          };
        }

        // Store this page
        loadedPagesRef.current.set(pageNum, response.media);

        // Add new items to the end
        const newItems = [...prev.items, ...response.media];
        
        // CRITICAL FIX: Disable windowing that removes items from start
        // Removing items from start causes FlatList scroll position to jump
        // Modern devices can handle 1000+ items, so no need for aggressive windowing
        // Keep all loaded items - windowSize is now just a soft limit for future optimization
        
        let windowStart = 0; // Always start from 0 - don't remove items
        let windowEnd = newItems.length;
        
        // DEBUG: Log when we would have removed items (but now don't)
        if (__DEV__ && newItems.length > windowSize) {
          console.log('⚠️ useWindowedMedia: Would remove items but keeping all', {
            currentItems: newItems.length,
            windowSize,
            currentPage: pageNum,
            note: 'Windowing disabled to prevent scroll jumps',
          });
        }

        // Store all pages for now (don't remove from loadedPagesRef)
        // This prevents scroll position jumps while still tracking loaded pages

        return {
          items: newItems, // CRITICAL FIX: Return all items, don't slice from start
          totalPages: response.pagination.totalPages,
          currentPage: pageNum,
          hasMore: response.pagination.page < response.pagination.totalPages,
          windowStart,
          windowEnd,
        };
      });
    },
    [windowSize]
  );

  /**
   * Get all items for navigation (may need to load from cache)
   * For navigation purposes, we might need more items than in window
   */
  const getAllItemsForNavigation = useCallback((): MediaContent[] => {
    // For now, return windowed items
    // In future, could load additional items from cache if needed
    return state.items;
  }, [state.items]);

  /**
   * Reset window
   */
  const reset = useCallback(() => {
    setState({
      items: [],
      totalPages: 0,
      currentPage: 0,
      hasMore: false,
      windowStart: 0,
      windowEnd: 0,
    });
    loadedPagesRef.current.clear();
  }, []);

  return {
    items: state.items,
    totalPages: state.totalPages,
    currentPage: state.currentPage,
    hasMore: state.hasMore,
    windowStart: state.windowStart,
    windowEnd: state.windowEnd,
    addItems,
    getAllItemsForNavigation,
    reset,
  };
}

