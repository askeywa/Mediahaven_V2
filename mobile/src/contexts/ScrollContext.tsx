/**
 * PHASE 3: Scroll Context
 * 
 * Provides scroll state (velocity, fast scrolling) to child components
 * Allows MediaCard components to adapt loading behavior based on scroll speed
 */

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { ScrollMetrics } from '../utils/galleryPerformance';

interface ScrollContextValue {
  scrollMetrics: ScrollMetrics;
  updateScrollMetrics: (metrics: ScrollMetrics) => void;
  isFastScrolling: boolean;
}

const ScrollContext = createContext<ScrollContextValue | undefined>(undefined);

interface ScrollProviderProps {
  children: ReactNode;
}

export const ScrollProvider: React.FC<ScrollProviderProps> = ({ children }) => {
  const [scrollMetrics, setScrollMetrics] = useState<ScrollMetrics>({
    velocity: 0,
    direction: 'idle',
    isScrolling: false,
    isFastScrolling: false,
  });

  const updateScrollMetrics = useCallback((metrics: ScrollMetrics) => {
    setScrollMetrics(metrics);
  }, []);

  return (
    <ScrollContext.Provider
      value={{
        scrollMetrics,
        updateScrollMetrics,
        isFastScrolling: scrollMetrics.isFastScrolling,
      }}
    >
      {children}
    </ScrollContext.Provider>
  );
};

export const useScrollContext = (): ScrollContextValue => {
  const context = useContext(ScrollContext);
  if (!context) {
    throw new Error('useScrollContext must be used within ScrollProvider');
  }
  return context;
};

