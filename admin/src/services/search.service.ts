import api from '../config/api';

export interface SearchResult {
  folders: Array<{
    id: string;
    name: string;
    description?: string;
    path: string;
    depth: number;
    parentId?: string;
    mediaCount: number;
    subfolderCount: number;
  }>;
  media: Array<{
    id: string;
    type: 'image' | 'video';
    title: string;
    description?: string;
    originalFilename?: string;
    filePath: string;
    thumbnailPath?: string;
    folderId?: string;
    folderName?: string;
    tags: string[];
    createdAt: string;
  }>;
  tags: Array<{
    id: string;
    name: string;
    mediaCount: number;
  }>;
  total: number;
}

export interface SearchOptions {
  query: string;
  types?: ('folder' | 'media' | 'tag')[];
  folderId?: string;
  mediaType?: 'image' | 'video';
  limit?: number;
  offset?: number;
}

export const searchService = {
  /**
   * Search across folders, media, tags, and metadata
   */
  search: async (options: SearchOptions): Promise<SearchResult> => {
    const params: any = {
      q: options.query,
    };

    if (options.types && options.types.length > 0) {
      params.types = options.types;
    }
    if (options.folderId) {
      params.folderId = options.folderId;
    }
    if (options.mediaType) {
      params.mediaType = options.mediaType;
    }
    if (options.limit) {
      params.limit = options.limit;
    }
    if (options.offset) {
      params.offset = options.offset;
    }

    const response = await api.get<{ success: boolean; data: SearchResult }>(
      '/admin/search',
      { params }
    );

    return response.data.data;
  },
};

