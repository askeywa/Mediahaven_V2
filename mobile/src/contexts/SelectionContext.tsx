/**
 * Selection Context - Centralized State Management for Multi-Select Functionality
 * 
 * Provides a single source of truth for selection mode across the entire app.
 * Similar to LikeContext pattern - one global state that all components subscribe to.
 * 
 * Features:
 * - Selection mode toggle
 * - Selected items tracking (Set for O(1) lookups)
 * - Selection limit (100 items)
 * - Batch operations support
 * - Automatic cleanup on mode exit
 */

import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo, ReactNode } from 'react';

/**
 * Selection mode type
 */
export type SelectionMode = 'media' | 'folders' | null;

/**
 * Selection context value
 */
interface SelectionContextValue {
  // Selection mode state
  isSelectionMode: boolean;
  selectionMode: SelectionMode;
  
  // Selected items
  selectedItems: Set<string>;
  selectedCount: number;
  
  // Selection limit
  maxSelectionLimit: number;
  isAtLimit: boolean;
  
  // Actions
  enterSelectionMode: (mode: SelectionMode) => void;
  exitSelectionMode: () => void;
  toggleSelection: (itemId: string) => void; // Toggles selection (use isSelected() to check state)
  selectItem: (itemId: string) => boolean; // Returns true if successful, false if at limit
  deselectItem: (itemId: string) => void;
  selectAll: (itemIds: string[]) => void;
  deselectAll: () => void;
  isSelected: (itemId: string) => boolean;
  
  // Batch operations
  selectMultiple: (itemIds: string[]) => number; // Returns number of items successfully selected
  deselectMultiple: (itemIds: string[]) => void;
  
  // Clear selection (keeps mode active)
  clearSelection: () => void;
}

const SelectionContext = createContext<SelectionContextValue | undefined>(undefined);

interface SelectionProviderProps {
  children: ReactNode;
  maxSelectionLimit?: number; // Default: 100
}

/**
 * Selection Provider - Manages global selection state
 */
export const SelectionProvider: React.FC<SelectionProviderProps> = ({
  children,
  maxSelectionLimit = 100,
}) => {
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null);
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const selectedCount = selectedItems.size;
  const isAtLimit = selectedCount >= maxSelectionLimit;

  // Memoize context value to prevent unnecessary re-renders
  const contextValue = useMemo<SelectionContextValue>(() => ({
    // Selection mode state
    isSelectionMode,
    selectionMode,

    // Selected items
    selectedItems,
    selectedCount,

    // Selection limit
    maxSelectionLimit,
    isAtLimit,

    // Actions
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectItem,
    deselectItem,
    selectAll,
    deselectAll,
    isSelected,

    // Batch operations
    selectMultiple,
    deselectMultiple,

    // Clear selection
    clearSelection,
  }), [
    isSelectionMode,
    selectionMode,
    selectedItems,
    selectedCount,
    maxSelectionLimit,
    isAtLimit,
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectItem,
    deselectItem,
    selectAll,
    deselectAll,
    isSelected,
    selectMultiple,
    deselectMultiple,
    clearSelection,
  ]);

  /**
   * Enter selection mode
   */
  const enterSelectionMode = useCallback((mode: SelectionMode) => {
    if (!isMountedRef.current) return;
    setIsSelectionMode(true);
    setSelectionMode(mode);
    setSelectedItems(new Set());
  }, []);

  /**
   * Exit selection mode and clear selection
   */
  const exitSelectionMode = useCallback(() => {
    if (!isMountedRef.current) return;
    setIsSelectionMode(false);
    setSelectionMode(null);
    setSelectedItems(new Set());
  }, []);

  /**
   * Toggle item selection
   * Note: Return value is unreliable due to async state updates.
   * Use isSelected() to check selection state after calling this.
   */
  const toggleSelection = useCallback((itemId: string): void => {
    if (!isMountedRef.current || !isSelectionMode) return;

    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
        return next;
      } else {
        // Check limit before adding
        if (next.size >= maxSelectionLimit) {
          return next; // At limit, don't add
        }
        next.add(itemId);
        return next;
      }
    });
  }, [isSelectionMode, maxSelectionLimit]);

  /**
   * Select a single item
   * Returns true if item was successfully selected, false if at limit or already selected
   */
  const selectItem = useCallback((itemId: string): boolean => {
    if (!isMountedRef.current || !isSelectionMode) return false;

    let wasAdded = false;
    setSelectedItems((prev) => {
      if (prev.has(itemId)) {
        return prev; // Already selected
      }
      if (prev.size >= maxSelectionLimit) {
        return prev; // At limit
      }
      const next = new Set(prev);
      next.add(itemId);
      wasAdded = true;
      return next;
    });

    return wasAdded;
  }, [isSelectionMode, maxSelectionLimit]);

  /**
   * Deselect a single item
   */
  const deselectItem = useCallback((itemId: string) => {
    if (!isMountedRef.current || !isSelectionMode) return;

    setSelectedItems((prev) => {
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
  }, [isSelectionMode]);

  /**
   * Select all items (respects limit)
   */
  const selectAll = useCallback((itemIds: string[]) => {
    if (!isMountedRef.current || !isSelectionMode) return;

    setSelectedItems((prev) => {
      const next = new Set(prev);
      itemIds.slice(0, maxSelectionLimit - next.size).forEach((id) => next.add(id));
      return next;
    });
  }, [isSelectionMode, maxSelectionLimit]);

  /**
   * Deselect all items
   */
  const deselectAll = useCallback(() => {
    if (!isMountedRef.current || !isSelectionMode) return;
    setSelectedItems(new Set());
  }, [isSelectionMode]);

  /**
   * Check if item is selected
   */
  const isSelected = useCallback((itemId: string): boolean => {
    // Note: This reads from state directly, which is fine for read operations
    // The callback is recreated when selectedItems changes, which is expected
    return selectedItems.has(itemId);
  }, [selectedItems]);

  /**
   * Select multiple items (respects limit)
   */
  const selectMultiple = useCallback((itemIds: string[]): number => {
    if (!isMountedRef.current || !isSelectionMode) return 0;

    let addedCount = 0;
    setSelectedItems((prev) => {
      const next = new Set(prev);

      for (const id of itemIds) {
        if (next.size >= maxSelectionLimit) break;
        if (!next.has(id)) {
          next.add(id);
          addedCount++;
        }
      }
      
      return next;
    });

    return addedCount;
  }, [isSelectionMode, maxSelectionLimit]);

  /**
   * Deselect multiple items
   */
  const deselectMultiple = useCallback((itemIds: string[]) => {
    if (!isMountedRef.current || !isSelectionMode) return;

    setSelectedItems((prev) => {
      const next = new Set(prev);
      itemIds.forEach((id) => next.delete(id));
      return next;
    });
  }, [isSelectionMode]);

  /**
   * Clear selection (keeps mode active)
   */
  const clearSelection = useCallback(() => {
    if (!isMountedRef.current) return;
    setSelectedItems(new Set());
  }, []);

  const value = useMemo<SelectionContextValue>(() => ({
    isSelectionMode,
    selectionMode,
    selectedItems,
    selectedCount,
    maxSelectionLimit,
    isAtLimit,
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectItem,
    deselectItem,
    selectAll,
    deselectAll,
    isSelected,
    selectMultiple,
    deselectMultiple,
    clearSelection,
  }), [
    isSelectionMode,
    selectionMode,
    selectedItems,
    selectedCount,
    maxSelectionLimit,
    isAtLimit,
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectItem,
    deselectItem,
    selectAll,
    deselectAll,
    isSelected,
    selectMultiple,
    deselectMultiple,
    clearSelection,
  ]);

  return (
    <SelectionContext.Provider value={value}>
      {children}
    </SelectionContext.Provider>
  );
};

/**
 * Hook to use selection context
 */
export const useSelectionContext = (): SelectionContextValue => {
  const context = useContext(SelectionContext);
  if (context === undefined) {
    throw new Error('useSelectionContext must be used within a SelectionProvider');
  }
  return context;
};

