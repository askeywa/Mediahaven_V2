import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import { Favorite } from '../../types/media.types';

/**
 * Get all favorites for current user
 */
export const getFavorites = async (): Promise<Favorite[]> => {
  const response = await apiClient.get(API_ENDPOINTS.FAVORITES.LIST);
  
  // FIX: Add safety checks and logging
  if (__DEV__) {
    console.log('❤️ getFavorites raw response:', {
      data: response.data,
      favorites: response.data?.data?.favorites,
      pagination: response.data?.data?.pagination,
    });
  }
  
  // Backend returns: { success: true, data: { favorites: [...], pagination: {...} } }
  const favorites = response.data?.data?.favorites || [];
  
  // FIX: Ensure it's an array
  return Array.isArray(favorites) ? favorites : [];
};

/**
 * Add media to favorites
 */
export const addFavorite = async (mediaId: string): Promise<Favorite> => {
  const response = await apiClient.post(API_ENDPOINTS.FAVORITES.ADD, { mediaId });
  return response.data.data;
};

/**
 * Remove media from favorites
 */
export const removeFavorite = async (mediaId: string): Promise<void> => {
  await apiClient.delete(API_ENDPOINTS.FAVORITES.REMOVE(mediaId));
};

/**
 * Check if media is favorited
 */
export const checkFavorite = async (mediaId: string): Promise<boolean> => {
  try {
    const response = await apiClient.get(API_ENDPOINTS.FAVORITES.CHECK(mediaId));
    // Backend returns: { success: true, data: { isFavorite: boolean } }
    const isFavorite = response.data?.data?.isFavorite ?? false;
    
    if (__DEV__) {
      console.log('🔍 checkFavorite response:', {
        mediaId,
        response: response.data,
        isFavorite,
      });
    }
    
    return isFavorite;
  } catch (error: any) {
    // FIX: Don't silently return false - throw error so caller can handle it
    // This prevents false negatives when API fails
    if (__DEV__) {
      console.error('❌ checkFavorite error:', {
        mediaId,
        error: error.message,
        status: error.response?.status,
        response: error.response?.data,
      });
    }
    
    // Only return false for 404 (not favorited), throw for other errors
    if (error.response?.status === 404) {
      return false; // Not favorited
    }
    
    // For other errors (401, 500, network), throw to let caller decide
    throw error;
  }
};

