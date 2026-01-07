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

export const userService = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<UserListResponse> => {
    // We'll need to create this endpoint in the backend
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

  delete: async (id: string): Promise<any> => {
    const response = await api.delete(`/admin/users/${id}`);
    return response.data;
  },
};

