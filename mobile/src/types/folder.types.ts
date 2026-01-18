/**
 * Folder types and interfaces
 */

export interface Folder {
  id: string;
  userId: string;
  name: string;
  parentFolderId: string | null; // null for root folders
  thumbnailPath?: string; // Cached thumbnail (first image in folder)
  createdAt: string;
  updatedAt: string;
  // Computed fields
  depth?: number; // Folder depth (0 = root, max 5)
  path?: string; // Full path: "Home > Photos > 2024"
  imageCount?: number; // Number of images in folder
  children?: Folder[]; // Nested folders
}

export interface FolderTree extends Folder {
  children: FolderTree[];
}

export interface CreateFolderRequest {
  name: string;
  parentFolderId?: string | null;
}

export interface UpdateFolderRequest {
  name?: string;
  parentFolderId?: string | null;
}

export interface MoveImagesRequest {
  mediaIds: string[];
  folderId: string;
}

export interface CopyImagesRequest {
  mediaIds: string[];
  folderId: string;
}

export interface RemoveImagesRequest {
  mediaIds: string[];
  folderId: string;
}

export interface FolderListResponse {
  folders: FolderTree[];
}

export interface FolderResponse {
  folder: Folder;
}

export interface FolderMediaResponse {
  media: any[]; // MediaContent[] - will be typed properly when integrated
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

