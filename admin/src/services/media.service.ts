import api from '../config/api';
import { MediaContent } from '../types/folder.types';

export const mediaService = {
  /**
   * Get all media items
   */
  getAll: async (params?: { 
    limit?: number; 
    offset?: number;
    page?: number;
    type?: string;
    search?: string;
    processingStatus?: string;
    isPremium?: boolean;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ success: boolean; data: { media: MediaContent[]; total: number } }> => {
    // Convert page/limit to offset if page is provided
    const apiParams: any = { ...params };
    if (params?.page && params?.limit) {
      apiParams.offset = (params.page - 1) * params.limit;
      delete apiParams.page;
    }
    
    const response = await api.get<{ success: boolean; data: { media: MediaContent[]; pagination: { total: number } } }>(
      '/media',
      { params: apiParams }
    );
    // Transform backend response to match expected format
    return {
      success: response.data.success,
      data: {
        media: response.data.data.media,
        total: response.data.data.pagination.total,
      },
    };
  },

  /**
   * Delete media item
   */
  deleteMedia: async (mediaId: string): Promise<void> => {
    await api.delete(`/media/${mediaId}`);
  },

  /**
   * Delete multiple media items (bulk delete)
   */
  deleteMultipleMedia: async (mediaIds: string[]): Promise<void> => {
    // Delete sequentially to avoid overwhelming the server
    await Promise.all(mediaIds.map((id) => api.delete(`/media/${id}`)));
  },

  /**
   * Update media item (rename, update metadata)
   */
  updateMedia: async (mediaId: string, data: { title?: string; description?: string; isPremium?: boolean }): Promise<MediaContent> => {
    const response = await api.put<{ success: boolean; data: { media: MediaContent } }>(
      `/media/${mediaId}`,
      data
    );
    return response.data.data.media;
  },

  /**
   * Alias for updateMedia (for backward compatibility)
   */
  update: async (mediaId: string, data: { title?: string; description?: string; isPremium?: boolean }): Promise<MediaContent> => {
    return mediaService.updateMedia(mediaId, data);
  },

  /**
   * Upload image
   */
  uploadImage: async (file: File, params: { title: string; description?: string; isPremium?: boolean }): Promise<void> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', params.title);
    if (params.description) formData.append('description', params.description);
    if (params.isPremium !== undefined) formData.append('isPremium', String(params.isPremium));

    await api.post('/media/upload/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  /**
   * Upload video
   */
  uploadVideo: async (file: File, params: { title: string; description?: string; isPremium?: boolean }): Promise<void> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', params.title);
    if (params.description) formData.append('description', params.description);
    if (params.isPremium !== undefined) formData.append('isPremium', String(params.isPremium));

    await api.post('/media/upload/video', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  /**
   * Alias for deleteMedia (for backward compatibility)
   */
  delete: async (mediaId: string): Promise<void> => {
    return mediaService.deleteMedia(mediaId);
  },
};
