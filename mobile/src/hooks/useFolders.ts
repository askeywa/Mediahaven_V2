/**
 * useFolders Hook
 * 
 * Hook for managing folder operations (CRUD, move, copy)
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import * as folderService from '../services/api/folderService';
import { MediaContent } from '../types/media.types';
import {
  Folder,
  FolderTree,
  CreateFolderRequest,
  UpdateFolderRequest,
  MoveImagesRequest,
  CopyImagesRequest,
  RemoveImagesRequest,
} from '../types/folder.types';

/**
 * Hook to fetch and manage folder tree
 */
export const useFolders = () => {
  const [folders, setFolders] = useState<FolderTree[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  const fetchFolders = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      if (__DEV__) {
        console.log('📁 useFolders: Fetching folders...');
      }
      
      const data = await folderService.getFolders();
      
      if (__DEV__) {
        console.log('📁 useFolders: Received folders:', {
          count: data.length,
          folders: data.map(f => ({ 
            id: f.id, 
            name: f.name, 
            thumbnailPath: f.thumbnailPath || null,
            imageCount: f.imageCount,
          })),
        });
      }
      
      if (isMountedRef.current) {
        setFolders(data);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const error = err instanceof Error ? err : new Error('Failed to fetch folders');
      setError(error);
      console.error('❌ Failed to fetch folders:', {
        message: error.message,
        error: err,
      });
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchFolders();
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchFolders]);

  return {
    folders,
    isLoading,
    error,
    refetch: fetchFolders,
  };
};

/**
 * Hook to fetch a single folder
 */
export const useFolder = (folderId: string | null) => {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  const fetchFolder = useCallback(async () => {
    if (!folderId) {
      if (isMountedRef.current) {
        setFolder(null);
        setIsLoading(false);
      }
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await folderService.getFolder(folderId);
      if (isMountedRef.current) {
        setFolder(data);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const error = err instanceof Error ? err : new Error('Failed to fetch folder');
      setError(error);
      console.error('Failed to fetch folder:', error);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [folderId]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchFolder();
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchFolder]);

  return {
    folder,
    isLoading,
    error,
    refetch: fetchFolder,
  };
};

/**
 * Hook to fetch folder media
 */
export const useFolderMedia = (folderId: string | null, page: number = 1, limit: number = 20) => {
  const [media, setMedia] = useState<MediaContent[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  const fetchMedia = useCallback(async () => {
    if (!folderId) {
      if (isMountedRef.current) {
        setMedia([]);
        setIsLoading(false);
      }
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await folderService.getFolderMedia(folderId, page, limit);
      if (isMountedRef.current) {
        setMedia(data.media);
        setPagination(data.pagination);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const error = err instanceof Error ? err : new Error('Failed to fetch folder media');
      setError(error);
      console.error('Failed to fetch folder media:', error);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [folderId, page, limit]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchMedia();
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchMedia]);

  return {
    media,
    pagination,
    isLoading,
    error,
    refetch: fetchMedia,
  };
};

/**
 * Hook to create folder
 */
export const useCreateFolder = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const createFolder = useCallback(async (data: CreateFolderRequest): Promise<Folder | null> => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      const folder = await folderService.createFolder(data);
      return folder;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to create folder');
      if (isMountedRef.current) {
        setError(error);
      }
      console.error('Failed to create folder:', error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    createFolder,
    isLoading,
    error,
  };
};

/**
 * Hook to update folder
 */
export const useUpdateFolder = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const updateFolder = useCallback(async (
    folderId: string,
    data: UpdateFolderRequest
  ): Promise<Folder | null> => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      const folder = await folderService.updateFolder(folderId, data);
      return folder;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to update folder');
      if (isMountedRef.current) {
        setError(error);
      }
      console.error('Failed to update folder:', error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    updateFolder,
    isLoading,
    error,
  };
};

/**
 * Hook to delete folder
 */
export const useDeleteFolder = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const deleteFolder = useCallback(async (folderId: string): Promise<void> => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      await folderService.deleteFolder(folderId);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to delete folder');
      if (isMountedRef.current) {
        setError(error);
      }
      console.error('Failed to delete folder:', error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    deleteFolder,
    isLoading,
    error,
  };
};

/**
 * Hook to move images to folder
 */
export const useMoveImages = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const moveImages = useCallback(async (data: MoveImagesRequest): Promise<void> => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      await folderService.moveImagesToFolder(data);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to move images');
      if (isMountedRef.current) {
        setError(error);
      }
      console.error('Failed to move images:', error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    moveImages,
    isLoading,
    error,
  };
};

/**
 * Hook to copy images to folder
 */
export const useCopyImages = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const copyImages = useCallback(async (data: CopyImagesRequest): Promise<void> => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      await folderService.copyImagesToFolder(data);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to copy images');
      if (isMountedRef.current) {
        setError(error);
      }
      console.error('Failed to copy images:', error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    copyImages,
    isLoading,
    error,
  };
};

/**
 * Hook to remove images from folder
 */
export const useRemoveImages = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const removeImages = useCallback(async (data: RemoveImagesRequest): Promise<void> => {
    try {
      setIsLoading(true);
      setError(null);
      await folderService.removeImagesFromFolder(data);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to remove images');
      setError(error);
      console.error('Failed to remove images:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    removeImages,
    isLoading,
    error,
  };
};

