/**
 * Swiper-specific types for Instagram-style media viewer
 * Extends existing MediaContent type
 */

import type { MediaContent } from './media.types';

/**
 * Context for filtering media in swiper
 */
export type SwiperContext = 'gallery' | 'favorites' | 'collection' | 'search';

/**
 * Route parameters for MediaSwiper screen
 */
export type SwiperRouteParams = {
  mediaItems: MediaContent[];
  initialIndex: number;
  context: SwiperContext;
  collectionId?: string;
  searchQuery?: string;
};

/**
 * Boundary item for "End of..." message
 * Added to FlatList data when no more items available
 */
export type BoundaryItem = {
  id: 'boundary';
  type: 'boundary';
  _stableId: 'boundary';
  title?: string;
};

/**
 * Union type for items that can be rendered in FlatList
 */
export type RenderableItem = MediaContent | BoundaryItem;

/**
 * Extended MediaContent with stable ID for FlatList keys
 * This is added during data preparation to prevent unnecessary re-renders
 */
export type MediaContentWithStableId = MediaContent & {
  _stableId: string;
};

