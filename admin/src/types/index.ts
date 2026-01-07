export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin';
  isActive: boolean;
}

export interface MediaContent {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  filePath: string;
  thumbnailPath?: string;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  viewCount: number;
  likeCount: number;
  isPremium: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  displayOrder: number;
}

export interface Tag {
  id: string;
  name: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  subscriptionPlan: 'free' | 'paid';
  isActive: boolean;
  createdAt: string;
}

export interface DashboardStats {
  totalMedia: number;
  totalUsers: number;
  totalViews: number;
  totalLikes: number;
}

