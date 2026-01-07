/**
 * Transform backend media response to frontend format
 * Backend now returns camelCase, but we support both formats for compatibility
 */

import { MediaContent } from '../types/media.types';

interface BackendMediaResponse {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  // Support both camelCase (new) and snake_case (legacy)
  fullResPath?: string;
  full_res_path?: string;
  filePath?: string; // Legacy support
  file_path?: string; // Legacy support
  thumbnailPath?: string;
  thumbnail_path?: string;
  lowQualityPath?: string;
  low_quality_path?: string;
  hlsPlaylistPath?: string;
  hls_playlist_path?: string;
  isPremium?: boolean;
  is_premium?: boolean;
  viewCount?: number;
  view_count?: number;
  likeCount?: number;
  like_count?: number;
  isLikedByUser?: boolean; // CRITICAL FIX: User's like status
  is_liked_by_user?: boolean; // snake_case version
  processingStatus?: 'pending' | 'processing' | 'completed' | 'failed';
  processing_status?: 'pending' | 'processing' | 'completed' | 'failed';
  uploadDate?: string;
  upload_date?: string;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
  categories?: any;
  tags?: any;
  [key: string]: any; // Allow other fields
}

/**
 * Transform backend media object to frontend format
 * Handles both camelCase (new backend format) and snake_case (legacy)
 */
export const transformMedia = (backendMedia: BackendMediaResponse): MediaContent => {
  // Helper to get value from either camelCase or snake_case
  const getValue = <T>(camelKey: string, snakeKey: string, defaultValue?: T): T => {
    return (backendMedia as any)[camelKey] ?? (backendMedia as any)[snakeKey] ?? defaultValue;
  };

  // CRITICAL FIX: Get isLikedByUser value
  const isLikedByUser = getValue<boolean | undefined>('isLikedByUser', 'is_liked_by_user', undefined);

  return {
    id: backendMedia.id,
    type: backendMedia.type,
    title: backendMedia.title,
    description: backendMedia.description,
    fullResPath: getValue('fullResPath', 'full_res_path') || getValue('filePath', 'file_path', ''), // Support legacy filePath
    thumbnailPath: getValue('thumbnailPath', 'thumbnail_path'),
    lowQualityPath: getValue('lowQualityPath', 'low_quality_path'),
    hlsManifestPath: getValue('hlsPlaylistPath', 'hls_playlist_path'),
    isPremium: getValue('isPremium', 'is_premium', false),
    viewCount: getValue('viewCount', 'view_count', 0),
    likeCount: getValue('likeCount', 'like_count', 0),
    isLikedByUser: isLikedByUser, // CRITICAL FIX: Include user's like status
    processingStatus: getValue('processingStatus', 'processing_status', 'completed'),
    uploadedBy: '', // Not in backend response yet
    uploadDate: getValue('uploadDate', 'upload_date') || getValue('createdAt', 'created_at', ''),
    createdAt: getValue('createdAt', 'created_at', ''),
    updatedAt: getValue('updatedAt', 'updated_at', ''),
    categories: backendMedia.categories,
    tags: backendMedia.tags,
  };
};

/**
 * Transform array of backend media objects
 */
export const transformMediaList = (backendMediaList: BackendMediaResponse[]): MediaContent[] => {
  return backendMediaList.map(transformMedia);
};

