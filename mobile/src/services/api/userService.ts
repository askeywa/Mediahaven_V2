import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  profilePicUrl?: string;
  subscriptionPlan: 'free' | 'paid';
  mfaEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileData {
  fullName?: string;
  profilePicUrl?: string;
}

/**
 * Get current user profile
 */
export const getUserProfile = async (): Promise<UserProfile> => {
  const response = await apiClient.get(API_ENDPOINTS.USER.PROFILE);
  return response.data.data;
};

/**
 * Update user profile
 */
export const updateUserProfile = async (data: UpdateProfileData): Promise<UserProfile> => {
  const response = await apiClient.put(API_ENDPOINTS.USER.PROFILE, data);
  return response.data.data;
};

