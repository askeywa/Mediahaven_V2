export interface Folder {
  id: string;
  name: string;
  slug: string;
  description?: string;
  color?: string;
  parentId?: string;
  path: string;
  depth: number;
  displayOrder: number;
  visibility: 'public' | 'premium' | 'hidden' | 'restricted' | 'archived';
  allowedUserTiers: string[];
  defaultSortField: string;
  defaultSortDirection: 'ASC' | 'DESC';
  scheduledVisibleAt?: string;
  scheduledHiddenAt?: string;
  watermarkEnabled: boolean;
  watermarkConfig?: any;
  inheritPermissions: boolean;
  isActive: boolean;
  isDeleted: boolean;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
  mediaCount?: number;
  subfolderCount?: number;
  totalSize?: number;
}

export interface FolderTreeNode extends Folder {
  children: FolderTreeNode[];
}

export interface CreateFolderDTO {
  name: string;
  description?: string;
  parentId?: string;
  visibility?: string;
  allowedUserTiers?: string[];
  color?: string;
  defaultSortField?: string;
  defaultSortDirection?: 'ASC' | 'DESC';
}

export interface UpdateFolderDTO {
  name?: string;
  description?: string;
  parentId?: string;
  visibility?: string;
  allowedUserTiers?: string[];
  color?: string;
  defaultSortField?: string;
  defaultSortDirection?: 'ASC' | 'DESC';
  scheduledVisibleAt?: string;
  scheduledHiddenAt?: string;
  inheritPermissions?: boolean;
}

export interface FolderMedia {
  folderId: string;
  mediaId: string;
  displayOrder: number;
  media: MediaContent;
}

export interface MediaContent {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  originalFilename?: string;
  filePath: string;
  thumbnailPath?: string;
  mediumPath?: string;
  hlsPlaylistPath?: string;
  fileSize: number;
  width?: number;
  height?: number;
  duration?: number;
  mimeType: string;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  viewCount: number;
  likeCount: number;
  isPremium: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BulkUploadResult {
  success: boolean;
  uploaded: number;
  skipped: number;
  failed: number;
  sessionId: string;
  details: {
    uploaded: Array<{ id: string; title: string }>;
    skipped: Array<{ filename: string; reason: string }>;
    failed: Array<{ filename: string; error: string }>;
  };
}

export interface UploadSession {
  id: string;
  adminId: string;
  folderId: string;
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  skippedFiles: number;
  totalBytes: number;
  uploadedBytes: number;
  duplicateAction: 'skip' | 'replace' | 'keep_both';
  status: 'in_progress' | 'completed' | 'failed' | 'cancelled';
  startedAt: string;
  completedAt?: string;
}

export interface ShareLink {
  id: string;
  folderId: string;
  token: string;
  maxUses?: number;
  currentUses: number;
  expiresAt: string;
  canDownload: boolean;
  canViewSubfolder: boolean;
  viewCount: number;
  lastAccessedAt?: string;
  createdAt: string;
}

export interface FolderAnalytics {
  totalViews: number;
  uniqueVisitors: number;
  totalDownloads: number;
  avgTimeSpent: number;
  viewsByDay: Array<{ date: string; views: number }>;
  topMedia: Array<{ id: string; title: string; views: number; thumbnailUrl?: string }>;
  userTierBreakdown: Array<{ tier: string; views: number }>;
}

