import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import { MediaContent, MediaListResponse, MediaFilters } from '../../types/media.types';
import { transformMediaList, transformMedia } from '../../utils/mediaTransform';

// Retry configuration
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second
const RETRY_BACKOFF_MULTIPLIER = 2;

/**
 * Sleep utility for retry delays
 */
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Generic retry wrapper for API calls
 */
async function withRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxRetries: number = MAX_RETRIES
): Promise<T> {
  let lastError: any;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;

      // Don't retry on client errors (4xx) except network errors
      if (error.response?.status >= 400 && error.response?.status < 500 && error.response?.status !== 408) {
        throw error;
      }

      // Don't retry on the last attempt
      if (attempt === maxRetries) {
        break;
      }

      // Calculate delay with exponential backoff
      const delay = RETRY_DELAY * Math.pow(RETRY_BACKOFF_MULTIPLIER, attempt - 1);

      console.warn(`${operationName} failed (attempt ${attempt}/${maxRetries}), retrying in ${delay}ms:`, error.message);
      await sleep(delay);
    }
  }

  console.error(`${operationName} failed after ${maxRetries} attempts:`, lastError);
  throw lastError;
}

/**
 * Get all media with filters and pagination
 */
export const getAllMedia = async (filters: MediaFilters = {}): Promise<MediaListResponse> => {
  // Performance monitoring
  const { performanceMonitor } = require('../../utils/performanceMonitor');
  const requestId = performanceMonitor.trackApiCallStart(`${API_ENDPOINTS.MEDIA.LIST}?${filters.page ? `page=${filters.page}` : ''}`);

  return withRetry(async () => {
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
    if (filters.excludeInFolders) params.append('excludeInFolders', 'true');
    if (filters.folderId) params.append('folderId', filters.folderId);

    const response = await apiClient.get(`${API_ENDPOINTS.MEDIA.LIST}?${params.toString()}`);

    // Task 1: Comprehensive logging BEFORE transformation
    if (__DEV__) {
      console.log('🔍 RAW API Response:', JSON.stringify(response.data, null, 2));
    }

    // Task 1: Simplify response parsing to handle all cases
    const responseData = response.data?.data?.data || response.data?.data || response.data;
    
    if (!responseData || typeof responseData !== 'object') {
      console.error('❌ Invalid API response:', response.data);
      throw new Error('Invalid API response structure');
    }

    // Task 1: More robust media array extraction
    const mediaArray = Array.isArray(responseData.media) 
      ? responseData.media 
      : Array.isArray(responseData.data?.media)
        ? responseData.data.media
        : Array.isArray(responseData)
          ? responseData
          : [];

    // Task 1: Add validation for empty responses
    if (__DEV__) {
      console.log('✅ Extracted media array:', { 
        count: mediaArray.length, 
        sample: mediaArray[0] ? {
          id: mediaArray[0].id,
          type: mediaArray[0].type,
          thumbnailPath: mediaArray[0].thumbnail_path || mediaArray[0].thumbnailPath,
        } : null,
      });
      
      if (mediaArray.length === 0) {
        console.warn('⚠️ No media items in response');
      }
    }

    // Transform backend response (snake_case) to frontend format (camelCase)
    const transformedMedia = transformMediaList(mediaArray);

    // Track API call completion
    performanceMonitor.trackApiCallEnd(requestId);

    return {
      media: transformedMedia,
      pagination: responseData.pagination || {
        page: filters.page || 1,
        limit: filters.limit || 20,
        total: transformedMedia.length,
        totalPages: 1,
      },
    };
  }, 'getAllMedia');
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
  // Task 2: Add defensive checks and logging
  if (!thumbnailPath) {
    if (__DEV__) {
      console.warn('⚠️ No thumbnail path provided');
    }
    return undefined;
  }
  
  // CRITICAL FIX: Remove trailing slashes from baseUrl to prevent double slashes
  const baseUrl = getBaseUrl().replace(/\/+$/, '');
  
  if (__DEV__) {
    console.log('🔗 Base URL:', baseUrl);
  }
  
  // Task 2: Handle absolute URLs (if backend sends full URLs)
  if (thumbnailPath.startsWith('http://') || thumbnailPath.startsWith('https://')) {
    if (__DEV__) {
      console.log('✅ Using absolute URL:', thumbnailPath);
    }
    return thumbnailPath;
  }
  
  // Normalize path separators (Windows uses \, URLs need /)
  let cleanPath = thumbnailPath.replace(/\\/g, '/');
  
  // Remove leading slash if present
  cleanPath = cleanPath.startsWith('/') ? cleanPath.slice(1) : cleanPath;
  
  // Construct final URL and remove any double slashes
  const finalUrl = `${baseUrl}/uploads/${cleanPath}`.replace(/\/+/g, '/');
  
  // Task 2: Log URL generation (only in dev mode)
  if (__DEV__) {
    console.log('🖼️ Thumbnail URL generated:', { input: thumbnailPath, output: finalUrl });
  }
  
  return finalUrl;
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

