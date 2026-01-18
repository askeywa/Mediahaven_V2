import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import { MediaListResponse, MediaFilters } from '../../types/media.types';
import { transformMediaList } from '../../utils/mediaTransform';

export interface ReactionCounts {
  likes: number;
  dislikes: number;
}

export interface ReactionResponse {
  reaction: {
    id: string;
    userId: string;
    mediaId: string;
    reactionType: 'like' | 'dislike';
    createdAt: string;
    updatedAt: string;
  } | null;
  counts: ReactionCounts;
}

/**
 * Like media
 */
export const likeMedia = async (mediaId: string): Promise<ReactionResponse> => {
  // CRITICAL FIX: Validate mediaId before making request
  if (!mediaId || typeof mediaId !== 'string' || mediaId.trim() === '') {
    throw new Error('Invalid mediaId provided to likeMedia');
  }
  
  const response = await apiClient.post(`${API_ENDPOINTS.REACTIONS.LIKE(mediaId)}`);
  
  // CRITICAL FIX: Validate response structure before returning
  if (!response?.data?.data) {
    throw new Error('Invalid response structure from like media endpoint');
  }
  
  return response.data.data;
};

/**
 * Dislike media
 */
export const dislikeMedia = async (mediaId: string): Promise<ReactionResponse> => {
  const response = await apiClient.post(`${API_ENDPOINTS.REACTIONS.DISLIKE(mediaId)}`);
  return response.data.data;
};

/**
 * Get reaction counts for media
 */
export const getMediaReactions = async (mediaId: string): Promise<ReactionCounts> => {
  const response = await apiClient.get(`${API_ENDPOINTS.REACTIONS.GET(mediaId)}`);
  return response.data.data;
};

/**
 * Get user's reaction for media
 */
export const getUserReaction = async (mediaId: string): Promise<'like' | 'dislike' | null> => {
  try {
    const response = await apiClient.get(`${API_ENDPOINTS.REACTIONS.USER(mediaId)}`);
    return response.data.data?.reactionType || null;
  } catch (error) {
    return null;
  }
};

/**
 * Validate and sanitize filter parameters
 * CRITICAL FIX: Prevent invalid query parameters
 */
const sanitizeFilters = (filters: MediaFilters = {}): MediaFilters => {
  const sanitized: MediaFilters = {};
  
  // CRITICAL FIX: Validate page number
  if (filters.page !== undefined) {
    const page = Number(filters.page);
    if (isFinite(page) && page >= 1) {
      sanitized.page = Math.floor(page);
    }
  }
  
  // CRITICAL FIX: Validate limit
  if (filters.limit !== undefined) {
    const limit = Number(filters.limit);
    if (isFinite(limit) && limit >= 1 && limit <= 100) {
      sanitized.limit = Math.floor(limit);
    }
  }
  
  // CRITICAL FIX: Validate sortBy
  const validSortBy = ['created_at', 'upload_date', 'view_count', 'like_count'];
  if (filters.sortBy && validSortBy.includes(filters.sortBy)) {
    sanitized.sortBy = filters.sortBy;
  }
  
  // CRITICAL FIX: Validate sortOrder
  if (filters.sortOrder === 'ASC' || filters.sortOrder === 'DESC') {
    sanitized.sortOrder = filters.sortOrder;
  }
  
  return sanitized;
};

/**
 * Get all media that the user has liked
 * 
 * CRITICAL FIXES (v2):
 * - Input validation and sanitization
 * - URL encoding safety
 * - Transform error handling
 * - Response structure validation
 * - Empty array handling
 * - Pagination validation
 * - Network error handling
 * - Type safety
 */
export const getLikedMedia = async (filters: MediaFilters = {}): Promise<MediaListResponse> => {
  try {
    // CRITICAL FIX: Sanitize filter parameters
    const sanitizedFilters = sanitizeFilters(filters);
    
    // CRITICAL FIX: Build query parameters safely
    const params = new URLSearchParams();
    
    if (sanitizedFilters.page) {
      params.append('page', String(sanitizedFilters.page));
    }
    
    if (sanitizedFilters.limit) {
      params.append('limit', String(sanitizedFilters.limit));
    }
    
    if (sanitizedFilters.sortBy) {
      // CRITICAL FIX: URL encode to prevent injection
      params.append('sortBy', sanitizedFilters.sortBy);
    }
    
    if (sanitizedFilters.sortOrder) {
      params.append('sortOrder', sanitizedFilters.sortOrder);
    }
    
    // CRITICAL FIX: Add cache-busting timestamp to query params
    // Note: Backend ignores this parameter, but it ensures each request is unique
    // This helps prevent any intermediate caching layers from returning stale data
    const timestamp = Date.now();
    params.append('_t', String(timestamp));
    
    const queryString = params.toString();
    const url = `${API_ENDPOINTS.REACTIONS.LIKED_MEDIA}?${queryString}`;
    
    if (__DEV__) {
      console.log(`📡 Fetching liked media with cache-bust: ${timestamp}`);
    }
    
    const response = await apiClient.get(url);
    
    // CRITICAL FIX: Validate response structure
    if (!response || typeof response !== 'object') {
      throw new Error('Invalid response from liked media endpoint');
    }
    
    if (!response.data) {
      throw new Error('Response data is missing');
    }
    
    if (!response.data.data) {
      throw new Error('Invalid response structure from liked media endpoint');
    }
    
    const responseData = response.data.data;
    
    // CRITICAL FIX: Validate media array
    if (!responseData.media) {
      throw new Error('Media array is missing in response');
    }
    
    if (!Array.isArray(responseData.media)) {
      throw new Error('Media array is not an array in response');
    }
    
    // CRITICAL FIX: Handle empty media array gracefully
    let transformedMedia: any[] = [];
    if (responseData.media.length > 0) {
      try {
        transformedMedia = transformMediaList(responseData.media);
        
        // CRITICAL FIX: Filter out any null/undefined items from transform
        transformedMedia = transformedMedia.filter(item => item != null);
        
        if (__DEV__ && transformedMedia.length !== responseData.media.length) {
          console.warn('getLikedMedia: Some media items failed to transform', {
            original: responseData.media.length,
            transformed: transformedMedia.length,
          });
        }
      } catch (transformError) {
        // CRITICAL FIX: Handle transform errors gracefully
        if (__DEV__) {
          console.error('Error transforming media list:', transformError);
        }
        
        // Return empty array if transform fails completely
        transformedMedia = [];
        
        // Still try to return pagination if available
        if (responseData.pagination) {
          return {
            media: [],
            pagination: responseData.pagination,
          };
        }
        
        throw new Error('Failed to transform media data');
      }
    }
    
    // CRITICAL FIX: Validate pagination data
    if (!responseData.pagination) {
      // CRITICAL FIX: Create default pagination if missing
      const defaultPagination = {
        page: sanitizedFilters.page || 1,
        limit: sanitizedFilters.limit || 20,
        total: transformedMedia.length,
        totalPages: transformedMedia.length > 0 ? 1 : 0,
      };
      
      if (__DEV__) {
        console.warn('getLikedMedia: Pagination data missing, using defaults', defaultPagination);
      }
      
      return {
        media: transformedMedia,
        pagination: defaultPagination,
      };
    }
    
    // CRITICAL FIX: Validate pagination structure
    const pagination = responseData.pagination;
    if (typeof pagination !== 'object') {
      throw new Error('Pagination data is not an object');
    }
    
    // CRITICAL FIX: Ensure pagination has required fields with defaults
    const validatedPagination = {
      page: typeof pagination.page === 'number' && isFinite(pagination.page) && pagination.page >= 1
        ? Math.floor(pagination.page)
        : (sanitizedFilters.page || 1),
      limit: typeof pagination.limit === 'number' && isFinite(pagination.limit) && pagination.limit >= 1
        ? Math.floor(pagination.limit)
        : (sanitizedFilters.limit || 20),
      total: typeof pagination.total === 'number' && isFinite(pagination.total) && pagination.total >= 0
        ? Math.floor(pagination.total)
        : transformedMedia.length,
      totalPages: typeof pagination.totalPages === 'number' && isFinite(pagination.totalPages) && pagination.totalPages >= 0
        ? Math.floor(pagination.totalPages)
        : Math.ceil((pagination.total || transformedMedia.length) / (pagination.limit || sanitizedFilters.limit || 20)),
    };
    
    return {
      media: transformedMedia,
      pagination: validatedPagination,
    };
  } catch (error: any) {
    // CRITICAL FIX: Preserve original error for better debugging
    if (__DEV__) {
      console.error('getLikedMedia error:', {
        error,
        status: error.response?.status,
        message: error.message,
        url: error.config?.url,
        stack: error.stack,
        filters,
      });
    }
    
    // CRITICAL FIX: Re-throw with more context if it's a server error
    if (error.response?.status === 500) {
      const enhancedError = new Error('Server error while loading liked media. Please try again later.');
      (enhancedError as any).originalError = error;
      (enhancedError as any).status = 500;
      (enhancedError as any).response = error.response;
      throw enhancedError;
    }
    
    // CRITICAL FIX: Handle network errors
    if (!error.response) {
      const networkError = new Error('Network error. Please check your connection and try again.');
      (networkError as any).originalError = error;
      (networkError as any).isNetworkError = true;
      throw networkError;
    }
    
    // CRITICAL FIX: Handle 401/403 errors
    if (error.response?.status === 401) {
      const authError = new Error('Please log in to view liked images.');
      (authError as any).originalError = error;
      (authError as any).status = 401;
      throw authError;
    }
    
    if (error.response?.status === 403) {
      const permissionError = new Error('You do not have permission to view liked images.');
      (permissionError as any).originalError = error;
      (permissionError as any).status = 403;
      throw permissionError;
    }
    
    // CRITICAL FIX: Handle 404 errors
    if (error.response?.status === 404) {
      const notFoundError = new Error('Liked media endpoint not found. Please contact support.');
      (notFoundError as any).originalError = error;
      (notFoundError as any).status = 404;
      throw notFoundError;
    }
    
    // Re-throw other errors as-is (with original error preserved)
    if (error.originalError) {
      throw error; // Already enhanced
    }
    
    throw error;
  }
};
