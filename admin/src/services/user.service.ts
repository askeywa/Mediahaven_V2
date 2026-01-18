import api from '../config/api';
import { User } from '../types';

export interface UserListResponse {
  success: boolean;
  data: {
    users: User[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface BulkUpdateRequest {
  updates: Array<{
    id: string;
    fullName?: string;
    email?: string;
    subscriptionPlan?: 'free' | 'paid';
    isActive?: boolean;
  }>;
}

export interface BulkUpdateResponse {
  success: boolean;
  message: string;
  data: {
    results: Array<{ id: string; success: boolean; error?: string }>;
    summary: {
      total: number;
      success: number;
      failed: number;
    };
  };
}

export const userService = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    subscriptionPlan?: 'free' | 'paid';
    isActive?: boolean;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<UserListResponse> => {
    const response = await api.get<UserListResponse>('/admin/users', { params });
    return response.data;
  },

  getById: async (id: string): Promise<{ success: boolean; data: { user: User } }> => {
    const response = await api.get(`/admin/users/${id}`);
    return response.data;
  },

  update: async (id: string, data: Partial<User>): Promise<any> => {
    const response = await api.put(`/admin/users/${id}`, data);
    return response.data;
  },

  bulkUpdate: async (updates: BulkUpdateRequest['updates']): Promise<BulkUpdateResponse> => {
    const response = await api.post<BulkUpdateResponse>('/admin/users/bulk-update', { updates });
    return response.data;
  },

  delete: async (id: string): Promise<any> => {
    const response = await api.delete(`/admin/users/${id}`);
    return response.data;
  },
};

