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
  lastLogin?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DashboardStats {
  totalMedia: number;
  totalUsers: number;
  totalViews: number;
  totalLikes: number;
}

export interface UserGroup {
  id: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
  members?: Array<{
    id: string;
    email: string;
    fullName: string;
    subscriptionPlan: 'free' | 'paid';
    isActive: boolean;
  }>;
}

export interface CreateGroupData {
  name: string;
  description?: string;
}

export interface UpdateGroupData {
  name?: string;
  description?: string;
}
