import apiClient from './apiClient';
import { API_ENDPOINTS } from '../../config/api';

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  user: {
    id: string;
    email: string;
    fullName: string;
    profilePicUrl?: string;
    subscriptionPlan: 'free' | 'paid';
    mfaEnabled: boolean;
  };
  accessToken: string;
  refreshToken: string;
}

export interface RegisterResponse {
  user: {
    id: string;
    email: string;
    fullName: string;
    subscriptionPlan: 'free' | 'paid';
    mfaEnabled: boolean;
  };
  accessToken: string;
  refreshToken: string;
}

/**
 * Register a new user
 */
export const register = async (data: RegisterRequest): Promise<RegisterResponse> => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.REGISTER, data);
  return response.data.data;
};

/**
 * Login with email and password
 */
export const login = async (data: LoginRequest): Promise<LoginResponse> => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.LOGIN, data);
  return response.data.data;
};

/**
 * Login with biometric signature
 */
export const loginWithBiometric = async (signature: string, publicKey: string): Promise<LoginResponse> => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.LOGIN, {
    biometricSignature: signature,
    biometricPublicKey: publicKey,
  });
  return response.data.data;
};

/**
 * Logout current user
 */
export const logout = async (): Promise<void> => {
  await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT);
};

/**
 * Refresh access token
 */
export const refreshToken = async (refreshTokenValue: string): Promise<{ accessToken: string; refreshToken: string }> => {
  const response = await apiClient.post(API_ENDPOINTS.AUTH.REFRESH, {
    refreshToken: refreshTokenValue,
  });
  return response.data.data;
};

