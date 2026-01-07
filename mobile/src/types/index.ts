/**
 * Common types used throughout the app
 */

export interface User {
  id: string;
  email: string;
  fullName: string;
  profilePicUrl?: string;
  subscriptionPlan: 'free' | 'paid';
  mfaEnabled: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

