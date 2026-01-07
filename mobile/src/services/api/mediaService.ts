import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import { MediaContent, MediaListResponse, MediaFilters } from '../../types/media.types';
import { transformMediaList, transformMedia } from '../../utils/mediaTransform';

/**
 * Get all media with filters and pagination
 */
export const getAllMedia = async (filters: MediaFilters = {}): Promise<MediaListResponse> => {
  const params = new URLSearchParams();
  
  if (filters.type) params.append('type', filters.type);
  if (filters.isPremium !== undefined) params.append('isPremium', String(filters.isPremium));
  if (filters.categoryId) params.append('categoryId', filters.categoryId);
  if (filters.tagId) params.append('tagId', filters.tagId);
  if (filters.search) params.append('search', filters.search);
  if (filters.page) params.append('page', String(filters.page));
  if (filters.limit) params.append('limit', String(filters.limit));
  if (filters.sortBy) params.append('sortBy', filters.sortBy);
  if (filters.sortOrder) params.append('sortOrder', filters.sortOrder);

  const response = await apiClient.get(`${API_ENDPOINTS.MEDIA.LIST}?${params.toString()}`);
  
  // Transform backend response (snake_case) to frontend format (camelCase)
  const transformedMedia = transformMediaList(response.data.data.media);
  
  return {
    media: transformedMedia,
    pagination: response.data.data.pagination,
  };
};

/**
 * Get media by ID
 */
export const getMediaById = async (id: string): Promise<MediaContent> => {
  const response = await apiClient.get(API_ENDPOINTS.MEDIA.DETAIL(id));
  // Transform backend response (snake_case) to frontend format (camelCase)
  return transformMedia(response.data.data.media);
};

/**
 * Search media
 */
export const searchMedia = async (query: string, filters: MediaFilters = {}): Promise<MediaListResponse> => {
  return getAllMedia({ ...filters, search: query });
};

/**
 * Get base URL without /api/v1
 */
const getBaseUrl = (): string => {
  const baseURL = apiClient.defaults.baseURL || '';
  // Remove /api/v1 from the end if present
  return baseURL.replace(/\/api\/v\d+\/?$/, '');
};

/**
 * Get media file URL (full resolution)
 * Backend stores paths relative to uploads dir (e.g., "images/full/uuid.jpg")
 * We need to construct: http://host:port/uploads/images/full/uuid.jpg
 */
export const getMediaFileUrl = (fullResPath: string | undefined): string => {
  if (!fullResPath) {
    return '';
  }
  
  const baseUrl = getBaseUrl();
  
  // Normalize path separators (Windows uses \, URLs need /)
  let cleanPath = fullResPath.replace(/\\/g, '/');
  
  // Remove leading slash if present
  cleanPath = cleanPath.startsWith('/') ? cleanPath.slice(1) : cleanPath;
  
  // Backend stores paths like "images/full/uuid.jpg" or "images\full\...", need to add /uploads/ prefix
  const url = `${baseUrl}/uploads/${cleanPath}`;
  
  return url;
};


/**
 * Get thumbnail URL
 * Backend stores paths relative to uploads dir (e.g., "thumbnails/thumb_uuid.jpg")
 * We need to construct: http://host:port/uploads/thumbnails/thumb_uuid.jpg
 */
export const getThumbnailUrl = (thumbnailPath: string | undefined): string | undefined => {
  if (!thumbnailPath) {
    return undefined;
  }
  
  const baseUrl = getBaseUrl();
  
  // Normalize path separators (Windows uses \, URLs need /)
  let cleanPath = thumbnailPath.replace(/\\/g, '/');
  
  // Remove leading slash if present
  cleanPath = cleanPath.startsWith('/') ? cleanPath.slice(1) : cleanPath;
  
  // Backend stores paths like "thumbnails/thumb_uuid.jpg" or "images\thumbnails\...", need to add /uploads/ prefix
  const url = `${baseUrl}/uploads/${cleanPath}`;
  
  return url;
};

/**
 * Get low quality image URL (40% JPEG quality, same dimensions as original)
 * Backend stores paths relative to uploads dir (e.g., "images/low/low_uuid.jpg")
 * We need to construct: http://host:port/uploads/images/low/low_uuid.jpg
 */
export const getLowQualityImageUrl = (lowQualityPath: string | undefined): string | undefined => {
  if (!lowQualityPath) {
    return undefined;
  }
  
  const baseUrl = getBaseUrl();
  
  // Normalize path separators (Windows uses \, URLs need /)
  let cleanPath = lowQualityPath.replace(/\\/g, '/');
  
  // Remove leading slash if present
  cleanPath = cleanPath.startsWith('/') ? cleanPath.slice(1) : cleanPath;
  
  // Backend stores paths like "images/low/low_uuid.jpg", need to add /uploads/ prefix
  const url = `${baseUrl}/uploads/${cleanPath}`;
  
  return url;
};

