/**
 * Media types and interfaces
 */

export interface MediaContent {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  fullResPath: string; // Full resolution image (original format preserved, or JPEG 100% quality if conversion needed)
  thumbnailPath?: string;
  lowQualityPath?: string; // Low quality image (40% JPEG quality, same dimensions as original)
  hlsManifestPath?: string;
  width?: number; // Image/video width in pixels
  height?: number; // Image/video height in pixels
  isPremium: boolean;
  viewCount: number;
  likeCount: number;
  isLikedByUser?: boolean; // CRITICAL FIX: User's like status from backend
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  uploadedBy: string;
  uploadDate: string;
  createdAt: string;
  updatedAt: string;
  categories?: Category[];
  tags?: Tag[];
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaFilters {
  type?: 'image' | 'video';
  isPremium?: boolean;
  categoryId?: string;
  tagId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  excludeInFolders?: boolean; // If true, exclude images that are in folders (for Home screen)
  folderId?: string; // If provided, only show images in this folder
}

export interface MediaListResponse {
  media: MediaContent[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface Favorite {
  id: string;
  userId: string;
  mediaId: string;
  createdAt: string;
  media?: MediaContent;
}

export interface Collection {
  id: string;
  userId: string;
  name: string;
  description?: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  items?: CollectionItem[];
  itemCount?: number; // FIX: Add item count for display
}

export interface CollectionItem {
  id: string;
  collectionId: string;
  mediaId: string;
  addedAt: string;
  media?: MediaContent;
}

export interface WatchHistory {
  id: string;
  userId: string;
  mediaId: string;
  progress: number;
  completed: boolean;
  lastWatchedAt: string;
  media?: MediaContent;
}

