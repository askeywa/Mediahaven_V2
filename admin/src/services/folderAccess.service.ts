import api from '../config/api';

export interface FolderAccessData {
  allowedUsers: Array<{
    id: string;
    email: string;
    fullName: string;
  }>;
  allowedGroups: Array<{
    id: string;
    name: string;
  }>;
  allowedTiers: string[]; // 'free' | 'premium'
  blockedUsers: Array<{
    id: string;
    email: string;
    fullName: string;
  }>;
  blockedGroups: Array<{
    id: string;
    name: string;
  }>;
  blockedTiers: string[]; // 'free' | 'premium'
}

export interface FolderAccessResponse {
  success: boolean;
  data: FolderAccessData;
}

export interface UpdateFolderAccessRequest {
  allowedUserIds: string[];
  allowedGroupIds: string[];
  allowedTiers: string[]; // 'free' | 'premium'
  blockedUserIds: string[];
  blockedGroupIds: string[];
  blockedTiers: string[]; // 'free' | 'premium'
}

export interface UpdateFolderAccessResponse {
  success: boolean;
  message: string;
}

export const folderAccessService = {
  /**
   * Get folder access permissions
   */
  getFolderAccess: async (folderId: string): Promise<FolderAccessResponse> => {
    const response = await api.get<FolderAccessResponse>(`/admin/folders/${folderId}/access`);
    return response.data;
  },

  /**
   * Update folder access permissions
   */
  updateFolderAccess: async (
    folderId: string,
    data: UpdateFolderAccessRequest
  ): Promise<UpdateFolderAccessResponse> => {
    const response = await api.put<UpdateFolderAccessResponse>(`/admin/folders/${folderId}/access`, data);
    return response.data;
  },
};
