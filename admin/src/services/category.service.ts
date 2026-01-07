import api from '../config/api';
import { Category } from '../types';

export interface CategoryListResponse {
  success: boolean;
  data: {
    categories: Category[];
  };
}

export const categoryService = {
  getAll: async (): Promise<CategoryListResponse> => {
    const response = await api.get<CategoryListResponse>('/categories');
    return response.data;
  },

  create: async (data: { name: string; description?: string; displayOrder?: number }): Promise<any> => {
    const response = await api.post('/categories', data);
    return response.data;
  },

  update: async (id: string, data: Partial<Category>): Promise<any> => {
    const response = await api.put(`/categories/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<any> => {
    const response = await api.delete(`/categories/${id}`);
    return response.data;
  },
};

