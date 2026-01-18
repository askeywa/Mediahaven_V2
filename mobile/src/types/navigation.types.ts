import { NavigatorScreenParams } from '@react-navigation/native';
import { MediaContent } from './media.types';

/**
 * Shared Navigation Types
 * 
 * Centralized navigation parameter types to avoid mismatches and duplication.
 * All screens should import and use these types.
 */

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
};

/**
 * App Stack Param List
 * 
 * Contains all screens accessible within the authenticated app.
 * Used by HomeStack, SearchStack, ProfileStack, and FoldersStack.
 */
export type AppStackParamList = {
  // Home Stack
  HomeMain: undefined;
  
  // Search Stack
  SearchMain: undefined;
  
  // Profile Stack
  ProfileMain: undefined;
  Favorites: undefined;
  Liked: undefined;
  Collections: undefined;
  
  // Folders Stack
  FoldersMain: undefined;
  FolderContent: {
    folderId: string;
    folderName: string;
  };
  
  // Shared Screens
  MediaDetail: {
    mediaId: string;
  };
  MediaSwiper: {
    mediaItems: MediaContent[];
    initialIndex: number;
    context: 'gallery' | 'favorites' | 'collection' | 'search' | 'folder';
  };
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  App: NavigatorScreenParams<AppStackParamList>;
};

