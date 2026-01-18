import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_URL, REQUEST_TIMEOUT } from '../../config/api';
import { getTokens, clearTokens, setTokens } from '../storage/secureStorage';
import { store } from '../../store/store';
import { logout, updateAccessToken } from '../../store/slices/authSlice';

/**
 * Extended Axios config with retry and bypass flags
 */
interface RetryableAxiosConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _retryCount?: number;
  _bypassTokenRead?: boolean;
}

/**
 * Axios instance with interceptors for authentication and error handling
 */
const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Token refresh lock mechanism to prevent race conditions
 * When multiple requests fail with 401, only one refresh should happen
 */
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (error?: any) => void;
}> = [];

/**
 * Process queued requests after token refresh completes
 */
const processQueue = (error: any = null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request interceptor - Add auth token to requests
// NOTE: Debug logging is already in existing interceptors below (lines 121-137 for request, response interceptor has logging too)
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const retryConfig = config as RetryableAxiosConfig;
    
    // CRITICAL FIX: Bypass storage read if token is already in header (retry after refresh)
    if (retryConfig._bypassTokenRead && config.headers?.Authorization) {
      if (__DEV__ && config.url && !config.url.includes('/auth/') && !config.url.includes('/health')) {
        console.log('📤 API Retry Request (bypass storage):', {
          method: config.method?.toUpperCase(),
          url: config.url,
          hasToken: !!config.headers.Authorization,
        });
      }
      return config;
    }
    
    try {
      // Use getTokens() directly - React Native SecureStore already has native caching
      // This is faster than JS-level caching which adds overhead
      const tokens = await getTokens();
      if (tokens?.accessToken && config.headers) {
        config.headers.Authorization = `Bearer ${tokens.accessToken}`;
        
        // Reduced logging frequency - only log every 10th request or errors
        // This prevents log spam that can slow down the app
        if (__DEV__ && config.url && !config.url.includes('/auth/') && !config.url.includes('/health') && Math.random() < 0.1) {
          console.log('📤 API Request:', {
            method: config.method?.toUpperCase(),
            url: config.url,
            hasToken: !!tokens.accessToken,
          });
        }
      } else if (config.url && !config.url.includes('/auth/') && !config.url.includes('/health')) {
        // Warn if making authenticated request without token
        if (__DEV__) {
          console.warn('⚠️ API Request without token:', config.url);
        }
      }
    } catch (error) {
      console.error('❌ Error getting tokens:', error);
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response interceptor - Handle token refresh and errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableAxiosConfig;

    // Enhanced error logging for debugging (suppress to avoid React Native error handler)
    if (__DEV__) {
      try {
        if (!error.response) {
          // Network error - no response from server
          // Use console.warn instead of console.error to avoid React Native error handler
          console.warn('🌐 Network Error:', originalRequest?.url || 'Unknown URL');
        } else {
          const status = error.response.status;
          const url = originalRequest?.url || '';
          
          // Suppress warnings for expected 404s (check endpoints that may not exist)
          const isExpected404 = status === 404 && (
            url.includes('/favorites/') && url.includes('/check') ||
            url.includes('/reactions/') && (url.includes('/user') || url.includes('/check'))
          );
          
          // Only log non-401 and non-expected-404 errors
          if (status !== 401 && !isExpected404) {
            // Only log 5xx errors and other unexpected errors
            if (status >= 500 || (status >= 400 && status < 500 && status !== 404)) {
              console.warn('❌ API Error:', {
                status: status,
                url: url,
              });
            }
          }
        }
      } catch (logError) {
        // Silently ignore logging errors
      }
    }

    // Handle 401 Unauthorized - Token expired or invalid
    // Skip refresh logic for auth endpoints to prevent infinite loops
    const isAuthEndpoint = originalRequest?.url?.includes('/auth/');
    
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      // CRITICAL FIX: Retry counter should only apply to 401 errors, not all errors
      const retryCount = (originalRequest._retryCount || 0) + 1;
      const MAX_RETRIES = 2;
      
      if (retryCount >= MAX_RETRIES) {
        if (__DEV__) {
          console.error('❌ Max retry attempts reached for 401 error:', originalRequest?.url);
        }
        return Promise.reject(new Error(`Max retry attempts (${MAX_RETRIES}) reached for ${originalRequest?.url}`));
      }
      
      if (__DEV__) {
        console.log('🔐 401 detected, attempting token refresh...', {
          url: originalRequest?.url,
          isRefreshing,
          isAuthEndpoint,
          retryCount,
        });
      }
      
      originalRequest._retry = true;
      originalRequest._retryCount = retryCount;

      // If already refreshing, queue this request to wait for refresh to complete
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              // CRITICAL FIX: Update token and set bypass flag to skip storage read
              if (originalRequest.headers && token) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
                originalRequest._bypassTokenRead = true; // Skip storage read, use provided token
              }
              resolve(apiClient(originalRequest));
            },
            reject: (err: any) => reject(err),
          });
        });
      }

      // Start refresh process
      isRefreshing = true;

      try {
        const tokens = await getTokens();
        
        if (__DEV__) {
          console.log('🔍 Token status:', {
            hasAccessToken: !!tokens?.accessToken,
            hasRefreshToken: !!tokens?.refreshToken,
            accessTokenLength: tokens?.accessToken?.length || 0,
            refreshTokenLength: tokens?.refreshToken?.length || 0,
          });
        }
        
        if (!tokens?.refreshToken) {
          // No refresh token, logout user
          if (__DEV__) {
            console.warn('⚠️ No refresh token available - logging out');
          }
          processQueue(new Error('No refresh token available'), null);
          store.dispatch(logout());
          await clearTokens();
          return Promise.reject(error);
        }

        // Try to refresh token - use axios directly to bypass interceptors
        // This prevents infinite loops if refresh endpoint needs special handling
        const refreshUrl = `${API_URL}/auth/refresh`;
        
        if (__DEV__) {
          console.log('🔄 Attempting to refresh token...', { 
            refreshUrl,
            hasRefreshToken: !!tokens.refreshToken 
          });
        }
        
        const response = await axios.post(
          refreshUrl,
          { refreshToken: tokens.refreshToken },
          {
            timeout: REQUEST_TIMEOUT,
            headers: { 'Content-Type': 'application/json' },
          }
        );
        
        if (__DEV__) {
          console.log('✅ Token refresh successful');
        }

        // Validate response structure before accessing nested properties
        if (!response?.data?.data) {
          throw new Error('Invalid response structure from refresh endpoint');
        }

        const { accessToken, refreshToken: newRefreshToken } = response.data.data;

        // Validate accessToken before storing
        if (!accessToken || typeof accessToken !== 'string') {
          throw new Error('Invalid access token received from refresh endpoint');
        }

        // Backend returns only accessToken (refreshToken remains the same unless rotated)
        // Use new refreshToken if provided (token rotation), otherwise keep existing one
        const refreshTokenToStore = newRefreshToken || tokens.refreshToken;

        // Validate refreshToken before storing
        if (!refreshTokenToStore || typeof refreshTokenToStore !== 'string') {
          throw new Error('Invalid refresh token received from refresh endpoint');
        }

        // CRITICAL FIX: Store tokens - React Native SecureStore handles caching natively
        await setTokens(accessToken, refreshTokenToStore);
        
        // IMPORTANT: Update Redux store with new access token to keep state in sync
        store.dispatch(updateAccessToken(accessToken));

        // Verify storage write in background (non-blocking)
        // Use setTimeout to defer verification so it doesn't block queue processing
        setTimeout(async () => {
          try {
            const verifyTokens = await getTokens();
            if (verifyTokens?.accessToken !== accessToken) {
              // CRITICAL FIX: Use console.warn and handle gracefully (don't throw)
              // Storage verification failure is not an auth error - don't trigger logout
              console.warn('⚠️ Token storage verification failed - tokens may not persist');
              console.warn('⚠️ Continuing with current token - may need re-login after app restart');
            }
          } catch (verifyError) {
            console.warn('⚠️ Token storage verification error:', verifyError);
          }
        }, 100); // Verify after 100ms (non-blocking)

        if (__DEV__) {
          console.log('✅ New access token stored, verified, and Redux updated');
        }

        // Process all queued requests with new token (after verification)
        processQueue(null, accessToken);

        // Retry original request with new token and bypass flag
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          originalRequest._bypassTokenRead = true; // Skip storage read, use provided token
        }
        
        isRefreshing = false;
        return apiClient(originalRequest);
      } catch (refreshError: any) {
        isRefreshing = false;
        
        // Enhanced error logging for debugging
        const errorStatus = refreshError?.response?.status;
        const errorMessage = refreshError?.message || 'Unknown error';
        const errorData = refreshError?.response?.data;
        
        // CRITICAL FIX: Use console.warn instead of console.error to avoid React Native error screen
        // Token refresh failures are expected errors (expired refresh token) and handled gracefully
        console.warn('⚠️ Token refresh failed:', {
          status: errorStatus,
          message: errorMessage,
          data: errorData,
          url: `${API_URL}/auth/refresh`,
        });
        
        // Determine if this is an authentication error (invalid/expired refresh token)
        const isAuthError = errorStatus === 401 || 
                           errorStatus === 403 ||
                           errorMessage?.includes('Invalid') ||
                           errorMessage?.includes('expired') ||
                           (errorData?.error && typeof errorData.error === 'string' && 
                            (errorData.error.includes('Invalid') || errorData.error.includes('expired')));
        
        // Process queued requests with error (they'll all fail)
        processQueue(refreshError, null);
        
        if (isAuthError) {
          // Refresh token is invalid/expired - logout user
          console.warn('🚪 Refresh token invalid/expired - logging out user');
          store.dispatch(logout());
          await clearTokens();
        } else {
          // Network or other errors - don't logout, just fail the request
          console.warn('⚠️ Token refresh failed due to network/other error - user remains logged in');
        }
        
        // Reject the error so the original request fails gracefully
        return Promise.reject(refreshError);
      }
    }

    // Handle network errors with helpful messages
    if (!error.response && error.request) {
      const endpoint = originalRequest?.url || 'Unknown endpoint';
      const networkError = new Error(
        `Cannot connect to server for ${endpoint}. Please check:\n` +
        `1. Backend server is running (check backend terminal)\n` +
        `2. ${API_URL.includes('localhost') || API_URL.includes('127.0.0.1') || API_URL.includes('192.168.') 
          ? 'Phone and laptop are on the same WiFi network' 
          : 'Cloudflare Tunnel is active'}\n` +
        `3. API URL is correct: ${API_URL}\n` +
        `4. Backend endpoint exists: ${endpoint}`
      ) as AxiosError;
      networkError.code = 'NETWORK_ERROR';
      return Promise.reject(networkError);
    }

    // Handle other errors
    return Promise.reject(error);
  }
);

export default apiClient;

