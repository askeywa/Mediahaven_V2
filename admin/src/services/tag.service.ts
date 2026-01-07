import api from '../config/api';
import { Tag } from '../types';

export interface TagListResponse {
  success: boolean;
  data: {
    tags: Tag[];
  };
}

export const tagService = {
  getAll: async (): Promise<TagListResponse> => {
    const response = await api.get<TagListResponse>('/tags');
    return response.data;
  },

  create: async (data: { name: string }): Promise<any> => {
    const response = await api.post('/tags', data);
    return response.data;
  },

  update: async (id: string, data: { name: string }): Promise<any> => {
    const response = await api.put(`/tags/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<any> => {
    const response = await api.delete(`/tags/${id}`);
    return response.data;
  },
};

