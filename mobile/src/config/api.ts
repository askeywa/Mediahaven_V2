/**
 * API Configuration
 * 
 * Environment variables are loaded via Expo's built-in support.
 * Use EXPO_PUBLIC_ prefix for variables that should be available in the app.
 */

// Get API base URL from environment variable
// Default to production URL if not set
const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'https://www.mediahaven.in/api/v1';

// API Version
export const API_VERSION = 'v1';

// Full API base URL
export const API_URL = API_BASE_URL;

// Endpoints
export const API_ENDPOINTS = {
  // Auth
  AUTH: {
    REGISTER: '/auth/register',
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    REFRESH: '/auth/refresh',
    PASSWORD_RESET_REQUEST: '/auth/password/reset-request',
    PASSWORD_RESET: '/auth/password/reset',
    MFA_SETUP: '/auth/mfa/setup',
    MFA_VERIFY: '/auth/mfa/verify',
    MFA_VERIFY_LOGIN: '/auth/mfa/verify-login',
  },
  // User
  USER: {
    PROFILE: '/user/profile',
    PROFILE_PICTURE: '/user/profile-picture',
  },
  // Media
  MEDIA: {
    LIST: '/media',
    DETAIL: (id: string) => `/media/${id}`,
    SEARCH: '/media?search=',
  },
  // Favorites
  FAVORITES: {
    LIST: '/favorites',
    ADD: '/favorites',
    REMOVE: (mediaId: string) => `/favorites/${mediaId}`,
    CHECK: (mediaId: string) => `/favorites/check/${mediaId}`, // FIX: Match backend route /check/:mediaId
  },
  // Collections
  COLLECTIONS: {
    LIST: '/collections',
    GET: (id: string) => `/collections/${id}`,
    CREATE: '/collections',
    UPDATE: (id: string) => `/collections/${id}`,
    DELETE: (id: string) => `/collections/${id}`,
    ADD_ITEM: (id: string) => `/collections/${id}/items`,
    REMOVE_ITEM: (id: string, mediaId: string) => `/collections/${id}/items/${mediaId}`,
    GET_ITEMS: (id: string) => `/collections/${id}/items`,
  },
  // Categories
  CATEGORIES: {
    LIST: '/categories',
  },
  // Reactions
  REACTIONS: {
    LIKE: (mediaId: string) => `/reactions/${mediaId}/like`,
    DISLIKE: (mediaId: string) => `/reactions/${mediaId}/dislike`,
    GET: (mediaId: string) => `/reactions/${mediaId}`,
    USER: (mediaId: string) => `/reactions/${mediaId}/user`,
    LIKED_MEDIA: '/reactions/liked-media',
  },
  // Folders
  FOLDERS: {
    LIST: '/folders',
    CREATE: '/folders',
    DETAIL: (id: string) => `/folders/${id}`,
    UPDATE: (id: string) => `/folders/${id}`,
    DELETE: (id: string) => `/folders/${id}`,
    MEDIA: (id: string) => `/folders/${id}/media`,
    MOVE: '/folders/move',
    COPY: '/folders/copy',
    REMOVE: '/folders/remove',
  },
  // Health
  HEALTH: {
    CHECK: '/health',
    PING: '/health/ping',
  },
} as const;

// Request timeout (milliseconds)
export const REQUEST_TIMEOUT = 30000;

// Session timeout configuration (in milliseconds)
// These can be overridden via environment variables
const parseTimeToMs = (timeStr: string): number => {
  const match = timeStr.match(/^(\d+)(s|m|h|d)$/);
  if (!match) return 30 * 60 * 1000; // Default 30 minutes
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 30 * 60 * 1000;
  }
};

// Session timeout: how long before user is logged out due to inactivity
// Default: 30 minutes (was hardcoded to 5 minutes)
export const SESSION_TIMEOUT = parseTimeToMs(
  process.env.EXPO_PUBLIC_SESSION_TIMEOUT || '30m'
);

// Session warning: how long before timeout to show warning
// Default: 1 minute before timeout
export const SESSION_WARNING = parseTimeToMs(
  process.env.EXPO_PUBLIC_SESSION_WARNING || '1m'
);

// Log API URL in development
if (__DEV__) {
  console.log('📡 API Base URL:', API_URL);
  console.log('⏱️ Session Timeout:', SESSION_TIMEOUT / 1000 / 60, 'minutes');
  console.log('⚠️ Session Warning:', SESSION_WARNING / 1000, 'seconds before timeout');
}

export default {
  API_URL,
  API_VERSION,
  API_ENDPOINTS,
  REQUEST_TIMEOUT,
  SESSION_TIMEOUT,
  SESSION_WARNING,
};

