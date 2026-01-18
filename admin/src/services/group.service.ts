import api from '../config/api';
import { UserGroup, CreateGroupData, UpdateGroupData } from '../types';

export interface GroupListResponse {
  success: boolean;
  data: {
    groups: UserGroup[];
  };
}

export interface GroupResponse {
  success: boolean;
  message?: string;
  data: UserGroup;
}

export interface GroupMembersResponse {
  success: boolean;
  data: {
    members: Array<{
      id: string;
      email: string;
      fullName: string;
      subscriptionPlan: 'free' | 'paid';
      isActive: boolean;
    }>;
  };
}

export interface AddMembersRequest {
  userIds: string[];
}

export interface AddMembersResponse {
  success: boolean;
  message: string;
  data: {
    addedCount: number;
    requestedCount: number;
  };
}

export const groupService = {
  getAll: async (): Promise<GroupListResponse> => {
    const response = await api.get<GroupListResponse>('/admin/groups');
    return response.data;
  },

  getById: async (id: string): Promise<GroupResponse> => {
    const response = await api.get<GroupResponse>(`/admin/groups/${id}`);
    return response.data;
  },

  create: async (data: CreateGroupData): Promise<GroupResponse> => {
    const response = await api.post<GroupResponse>('/admin/groups', data);
    return response.data;
  },

  update: async (id: string, data: UpdateGroupData): Promise<GroupResponse> => {
    const response = await api.put<GroupResponse>(`/admin/groups/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete<{ success: boolean; message: string }>(`/admin/groups/${id}`);
    return response.data;
  },

  getMembers: async (id: string): Promise<GroupMembersResponse> => {
    const response = await api.get<GroupMembersResponse>(`/admin/groups/${id}/members`);
    return response.data;
  },

  addMembers: async (id: string, userIds: string[]): Promise<AddMembersResponse> => {
    const response = await api.post<AddMembersResponse>(`/admin/groups/${id}/members`, { userIds });
    return response.data;
  },

  removeMember: async (groupId: string, userId: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete<{ success: boolean; message: string }>(`/admin/groups/${groupId}/members/${userId}`);
    return response.data;
  },
};
