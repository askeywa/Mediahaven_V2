// Global type definitions for Media Haven Backend

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface HealthCheck {
  success: boolean;
  message: string;
  timestamp: string;
  environment: string;
  version: string;
  services: {
    api: string;
    database: string;
  };
  uptime: number;
  memoryUsage: {
    rss: string;
    heapTotal: string;
    heapUsed: string;
  };
}

// Placeholder types for future use
export interface User {
  id: string;
  email: string;
  fullName: string;
  profilePicUrl?: string;
  subscriptionPlan: 'free' | 'paid';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaContent {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  filePath: string;
  thumbnailPath?: string;
  isPremium: boolean;
  viewCount: number;
  likeCount: number;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

