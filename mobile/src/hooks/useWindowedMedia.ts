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
        
        // If window exceeds size, remove oldest items
        let windowStart = prev.windowStart;
        let windowEnd = newItems.length;
        
        if (newItems.length > windowSize) {
          // Remove items from the start
          const itemsToRemove = newItems.length - windowSize;
          windowStart += itemsToRemove;
          
          // Remove oldest pages from loadedPagesRef
          const pagesToRemove: number[] = [];
          let itemsRemoved = 0;
          
          for (const [page, items] of Array.from(loadedPagesRef.current.entries()).sort(
            (a, b) => a[0] - b[0]
          )) {
            if (itemsRemoved + items.length <= itemsToRemove) {
              pagesToRemove.push(page);
              itemsRemoved += items.length;
            } else {
              break;
            }
          }
          
          pagesToRemove.forEach((page) => loadedPagesRef.current.delete(page));
        }

        return {
          items: newItems.slice(windowStart),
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

