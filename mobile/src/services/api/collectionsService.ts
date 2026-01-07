import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import { Collection, CollectionItem } from '../../types/media.types';

/**
 * Get all collections for current user
 */
export const getCollections = async (): Promise<Collection[]> => {
  const response = await apiClient.get(API_ENDPOINTS.COLLECTIONS.LIST);
  // Backend returns: { success: true, data: { collections: [...] } }
  return response.data.data?.collections || [];
};

/**
 * Get collection by ID
 */
export const getCollectionById = async (id: string): Promise<Collection> => {
  const response = await apiClient.get(API_ENDPOINTS.COLLECTIONS.GET(id));
  return response.data.data.collection;
};

/**
 * Get collection items with media
 */
export const getCollectionItems = async (
  collectionId: string,
  page: number = 1,
  limit: number = 50
): Promise<{ items: CollectionItem[]; pagination: any }> => {
  const params = new URLSearchParams();
  params.append('page', String(page));
  params.append('limit', String(limit));
  
  const response = await apiClient.get(
    `${API_ENDPOINTS.COLLECTIONS.GET_ITEMS(collectionId)}?${params.toString()}`
  );
  
  // FIX: Add safety checks and logging
  if (__DEV__) {
    console.log('📦 getCollectionItems raw response:', {
      data: response.data,
      items: response.data?.data?.items,
      pagination: response.data?.data?.pagination,
    });
  }
  
  // FIX: Ensure response structure is correct
  const items = response.data?.data?.items || [];
  const pagination = response.data?.data?.pagination || {
    page,
    limit,
    total: 0,
    totalPages: 0,
  };
  
  return {
    items: Array.isArray(items) ? items : [],
    pagination,
  };
};

/**
 * Create a new collection
 */
export const createCollection = async (
  name: string,
  description?: string,
  isPublic: boolean = false
): Promise<Collection> => {
  const response = await apiClient.post(API_ENDPOINTS.COLLECTIONS.CREATE, {
    name,
    description,
    isPublic,
  });
  return response.data.data;
};

/**
 * Update collection
 */
export const updateCollection = async (
  id: string,
  updates: { name?: string; description?: string; isPublic?: boolean }
): Promise<Collection> => {
  const response = await apiClient.put(API_ENDPOINTS.COLLECTIONS.UPDATE(id), updates);
  return response.data.data;
};

/**
 * Delete collection
 */
export const deleteCollection = async (id: string): Promise<void> => {
  await apiClient.delete(API_ENDPOINTS.COLLECTIONS.DELETE(id));
};

/**
 * Add media to collection
 */
export const addItemToCollection = async (
  collectionId: string,
  mediaId: string
): Promise<CollectionItem> => {
  const response = await apiClient.post(API_ENDPOINTS.COLLECTIONS.ADD_ITEM(collectionId), {
    mediaId,
  });
  return response.data.data;
};

/**
 * Remove media from collection
 */
export const removeItemFromCollection = async (
  collectionId: string,
  mediaId: string
): Promise<void> => {
  await apiClient.delete(API_ENDPOINTS.COLLECTIONS.REMOVE_ITEM(collectionId, mediaId));
};

