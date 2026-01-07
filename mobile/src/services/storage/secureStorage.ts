import * as SecureStore from 'expo-secure-store';

const TOKEN_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  BIOMETRIC_KEY: 'biometric_key',
} as const;

/**
 * Secure storage service for tokens and sensitive data
 * Uses Expo SecureStore for encrypted storage
 */

/**
 * Store access and refresh tokens securely
 */
export const setTokens = async (accessToken: string, refreshToken: string): Promise<void> => {
  try {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEYS.ACCESS_TOKEN, accessToken),
      SecureStore.setItemAsync(TOKEN_KEYS.REFRESH_TOKEN, refreshToken),
    ]);
  } catch (error) {
    console.error('Error storing tokens:', error);
    throw new Error('Failed to store tokens securely');
  }
};

/**
 * Get stored tokens
 */
export const getTokens = async (): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> => {
  try {
    const [accessToken, refreshToken] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEYS.ACCESS_TOKEN),
      SecureStore.getItemAsync(TOKEN_KEYS.REFRESH_TOKEN),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  } catch (error) {
    console.error('Error getting tokens:', error);
    return {
      accessToken: null,
      refreshToken: null,
    };
  }
};

/**
 * Clear all stored tokens
 */
export const clearTokens = async (): Promise<void> => {
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEYS.ACCESS_TOKEN),
      SecureStore.deleteItemAsync(TOKEN_KEYS.REFRESH_TOKEN),
    ]);
  } catch (error) {
    console.error('Error clearing tokens:', error);
  }
};

/**
 * Store biometric public key
 */
export const setBiometricKey = async (key: string): Promise<void> => {
  try {
    await SecureStore.setItemAsync(TOKEN_KEYS.BIOMETRIC_KEY, key);
  } catch (error) {
    console.error('Error storing biometric key:', error);
    throw new Error('Failed to store biometric key');
  }
};

/**
 * Get biometric public key
 */
export const getBiometricKey = async (): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEYS.BIOMETRIC_KEY);
  } catch (error) {
    console.error('Error getting biometric key:', error);
    return null;
  }
};

/**
 * Clear biometric key
 */
export const clearBiometricKey = async (): Promise<void> => {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEYS.BIOMETRIC_KEY);
  } catch (error) {
    console.error('Error clearing biometric key:', error);
  }
};

