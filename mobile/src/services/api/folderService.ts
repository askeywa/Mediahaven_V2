import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';
import {
  Folder,
  FolderTree,
  CreateFolderRequest,
  UpdateFolderRequest,
  MoveImagesRequest,
  CopyImagesRequest,
  RemoveImagesRequest,
  FolderListResponse,
  FolderResponse,
  FolderMediaResponse,
} from '../../types/folder.types';

/**
 * Get all folders for the current user (tree structure)
 */
export const getFolders = async (): Promise<FolderTree[]> => {
  try {
    const response = await apiClient.get<{ success: boolean; data: FolderListResponse }>(
      API_ENDPOINTS.FOLDERS.LIST
    );
    
    if (__DEV__) {
      console.log('📁 getFolders response:', {
        success: response.data.success,
        foldersCount: response.data.data?.folders?.length || 0,
        folders: response.data.data?.folders?.map(f => ({ id: f.id, name: f.name })) || [],
      });
    }
    
    if (!response.data.success) {
      throw new Error('Failed to fetch folders: API returned success=false');
    }
    
    if (!response.data.data || !Array.isArray(response.data.data.folders)) {
      console.warn('⚠️ Invalid folder response structure:', response.data);
      return [];
    }
    
    // Ensure all folders have children array (required by FolderTree type)
    const folders = response.data.data.folders.map((folder: any) => ({
      ...folder,
      children: folder.children || [],
    }));
    
    return folders;
  } catch (error: any) {
    if (__DEV__) {
      console.error('❌ getFolders error:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
      });
    }
    throw error;
  }
};

/**
 * Get folder by ID
 */
export const getFolder = async (id: string): Promise<Folder> => {
  const response = await apiClient.get<{ success: boolean; data: FolderResponse }>(
    API_ENDPOINTS.FOLDERS.DETAIL(id)
  );
  return response.data.data.folder;
};

/**
 * Create a new folder
 */
export const createFolder = async (data: CreateFolderRequest): Promise<Folder> => {
  const response = await apiClient.post<{ success: boolean; data: FolderResponse }>(
    API_ENDPOINTS.FOLDERS.CREATE,
    data
  );
  return response.data.data.folder;
};

/**
 * Update folder
 */
export const updateFolder = async (id: string, data: UpdateFolderRequest): Promise<Folder> => {
  const response = await apiClient.put<{ success: boolean; data: FolderResponse }>(
    API_ENDPOINTS.FOLDERS.UPDATE(id),
    data
  );
  return response.data.data.folder;
};

/**
 * Delete folder
 */
export const deleteFolder = async (id: string): Promise<void> => {
  await apiClient.delete(API_ENDPOINTS.FOLDERS.DELETE(id));
};

/**
 * Get images in folder
 */
export const getFolderMedia = async (
  folderId: string,
  page: number = 1,
  limit: number = 20
): Promise<FolderMediaResponse> => {
  const params = new URLSearchParams();
  params.append('page', String(page));
  params.append('limit', String(limit));

  const response = await apiClient.get<{ success: boolean; data: FolderMediaResponse }>(
    `${API_ENDPOINTS.FOLDERS.MEDIA(folderId)}?${params.toString()}`
  );
  return response.data.data;
};

/**
 * Move images to folder (exclusive - removes from other folders)
 */
export const moveImagesToFolder = async (data: MoveImagesRequest): Promise<void> => {
  await apiClient.post(API_ENDPOINTS.FOLDERS.MOVE, data);
};

/**
 * Copy images to folder (non-exclusive - images can be in multiple folders)
 */
export const copyImagesToFolder = async (data: CopyImagesRequest): Promise<void> => {
  await apiClient.post(API_ENDPOINTS.FOLDERS.COPY, data);
};

/**
 * Remove images from folder (return to Home)
 */
export const removeImagesFromFolder = async (data: RemoveImagesRequest): Promise<void> => {
  await apiClient.post(API_ENDPOINTS.FOLDERS.REMOVE, data);
};

