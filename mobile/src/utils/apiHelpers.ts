import { MediaContent } from '../types/media.types';

/**
 * Ensures data is an array, handling various response formats
 */
export const ensureArray = <T>(data: any, fallback: T[] = []): T[] => {
  if (Array.isArray(data)) return data;
  if (data?.data && Array.isArray(data.data)) return data.data;
  if (data?.items && Array.isArray(data.items)) return data.items;
  if (data?.collections && Array.isArray(data.collections)) return data.collections;
  if (data?.favorites && Array.isArray(data.favorites)) return data.favorites;
  if (__DEV__) {
    console.warn('ensureArray: data is not an array', data);
  }
  return fallback;
};

/**
 * Extracts media array from various API response formats
 */
export const extractMediaArray = (response: any): MediaContent[] => {
  // Handle different API response formats
  if (Array.isArray(response)) {
    return response.filter((item): item is MediaContent => 
      item && typeof item === 'object' && item.id
    );
  }
  
  if (response?.data?.media) return ensureArray(response.data.media);
  if (response?.data?.items) return ensureArray(response.data.items);
  if (response?.media) return ensureArray(response.media);
  if (response?.items) return ensureArray(response.items);
  
  return [];
};

/**
 * Extracts favorites array from API response
 */
export const extractFavoritesArray = (response: any): any[] => {
  if (Array.isArray(response)) return response;
  if (response?.data?.favorites) return ensureArray(response.data.favorites);
  if (response?.favorites) return ensureArray(response.favorites);
  return [];
};

/**
 * Extracts collections array from API response
 */
export const extractCollectionsArray = (response: any): any[] => {
  if (Array.isArray(response)) return response;
  if (response?.data?.collections) return ensureArray(response.data.collections);
  if (response?.collections) return ensureArray(response.collections);
  return [];
};

