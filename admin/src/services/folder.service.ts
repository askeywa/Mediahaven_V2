import api from '../config/api';
import {
  Folder,
  FolderTreeNode,
  CreateFolderDTO,
  UpdateFolderDTO,
  MediaContent,
  BulkUploadResult,
  ShareLink,
  FolderAnalytics,
} from '../types/folder.types';

export const folderService = {
  /**
   * Get folder tree
   */
  getFolderTree: async (): Promise<FolderTreeNode[]> => {
    const response = await api.get<{ success: boolean; data: FolderTreeNode[] }>(
      '/admin/folders'
    );
    return response.data.data;
  },

  /**
   * Get folder by ID
   */
  getFolderById: async (folderId: string): Promise<Folder> => {
    const response = await api.get<{ success: boolean; data: Folder }>(
      `/admin/folders/${folderId}`
    );
    return response.data.data;
  },

  /**
   * Create folder
   */
  createFolder: async (data: CreateFolderDTO): Promise<Folder> => {
    const response = await api.post<{ success: boolean; data: Folder }>(
      '/admin/folders',
      data
    );
    return response.data.data;
  },

  /**
   * Update folder
   */
  updateFolder: async (folderId: string, data: UpdateFolderDTO): Promise<Folder> => {
    const response = await api.put<{ success: boolean; data: Folder }>(
      `/admin/folders/${folderId}`,
      data
    );
    return response.data.data;
  },

  /**
   * Delete folder
   */
  deleteFolder: async (folderId: string): Promise<void> => {
    await api.delete(`/admin/folders/${folderId}`);
  },

  /**
   * Move folder
   */
  moveFolder: async (folderId: string, newParentId: string | null): Promise<void> => {
    await api.put(`/admin/folders/${folderId}/move`, { newParentId });
  },

  /**
   * Bulk move folders
   */
  bulkMoveFolders: async (folderIds: string[], newParentId: string | null): Promise<void> => {
    await api.post('/admin/folders/bulk-move', { folderIds, newParentId });
  },

  /**
   * Reorder folders
   */
  reorderFolders: async (
    folderOrders: Array<{ folderId: string; displayOrder: number }>
  ): Promise<void> => {
    await api.post('/admin/folders/reorder', { folderOrders });
  },

  /**
   * Archive folder
   */
  archiveFolder: async (folderId: string): Promise<void> => {
    await api.post(`/admin/folders/${folderId}/archive`);
  },

  /**
   * Restore folder
   */
  restoreFolder: async (folderId: string): Promise<void> => {
    await api.post(`/admin/folders/${folderId}/restore`);
  },

  /**
   * Get archived folders
   */
  getArchivedFolders: async (): Promise<Folder[]> => {
    const response = await api.get<{ success: boolean; data: Folder[] }>(
      '/admin/folders/archived'
    );
    return response.data.data;
  },

  /**
   * Apply permissions to children
   */
  applyPermissionsToChildren: async (folderId: string): Promise<void> => {
    await api.post(`/admin/folders/${folderId}/inherit`);
  },

  /**
   * Get media in folder
   */
  getFolderMedia: async (
    folderId: string,
    sortField?: string,
    sortDirection?: 'ASC' | 'DESC'
  ): Promise<MediaContent[]> => {
    const params: any = {};
    if (sortField) params.sortField = sortField;
    if (sortDirection) params.sortDirection = sortDirection;

    const response = await api.get<{ success: boolean; data: MediaContent[] }>(
      `/admin/folders/${folderId}/media`,
      { params }
    );
    return response.data.data;
  },

  /**
   * Bulk upload files
   */
  bulkUpload: async (
    folderId: string,
    files: File[],
    duplicateAction: 'skip' | 'replace' | 'keep_both' = 'skip',
    onProgress?: (progress: number) => void
  ): Promise<BulkUploadResult> => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    formData.append('folderId', folderId);
    formData.append('duplicateAction', duplicateAction);

    const response = await api.post<{ 
      success: boolean; 
      message?: string;
      data: {
        uploaded: number;
        skipped: number;
        failed: number;
        sessionId: string;
        details: {
          uploaded: Array<{ id: string; title: string }>;
          skipped: Array<{ filename: string; reason: string }>;
          failed: Array<{ filename: string; error: string }>;
        };
      };
    }>(
      '/admin/media/bulk-upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 600000, // 10 minutes for bulk uploads (155 files can take time)
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const percentCompleted = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            onProgress(percentCompleted);
          }
        },
      }
    );

    // Transform backend response to match frontend expectations
    return {
      success: response.data.success,
      uploaded: response.data.data.uploaded,
      skipped: response.data.data.skipped,
      failed: response.data.data.failed,
      sessionId: response.data.data.sessionId,
      details: response.data.data.details,
    };
  },

  /**
   * Get upload session
   */
  getUploadSession: async (sessionId: string): Promise<any> => {
    const response = await api.get<{ success: boolean; data: any }>(
      `/admin/media/upload-session/${sessionId}`
    );
    return response.data.data;
  },

  /**
   * Create share link
   */
  createShareLink: async (
    folderId: string,
    data: {
      expiresAt: string;
      maxUses?: number;
      password?: string;
      canDownload?: boolean;
      canViewSubfolder?: boolean;
    }
  ): Promise<ShareLink> => {
    const response = await api.post<{ success: boolean; data: ShareLink }>(
      `/admin/folders/${folderId}/share`,
      data
    );
    return response.data.data;
  },

  /**
   * Get share links for folder
   */
  getShareLinks: async (folderId: string): Promise<ShareLink[]> => {
    const response = await api.get<{ success: boolean; data: ShareLink[] }>(
      `/admin/folders/${folderId}/shares`
    );
    return response.data.data;
  },

  /**
   * Delete share link
   */
  deleteShareLink: async (shareId: string): Promise<void> => {
    await api.delete(`/admin/shares/${shareId}`);
  },

  /**
   * Get folder analytics
   */
  getFolderAnalytics: async (
    folderId: string,
    period: '7d' | '30d' | '90d' = '30d'
  ): Promise<FolderAnalytics> => {
    const response = await api.get<{ success: boolean; data: FolderAnalytics }>(
      `/admin/analytics/folders/${folderId}`,
      { params: { period } }
    );
    return response.data.data;
  },

  /**
   * Bulk rename media items
   */
  bulkRenameMedia: async (
    mediaIds: string[],
    pattern: 'prefix' | 'suffix' | 'replace' | 'sequential',
    config: {
      prefix?: string;
      suffix?: string;
      find?: string;
      replace?: string;
      startNumber?: number;
      padLength?: number;
    }
  ): Promise<void> => {
    await api.post('/admin/media/bulk-rename', {
      mediaIds,
      pattern,
      config,
    });
  },
};

