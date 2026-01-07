import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

/**
 * Biometric authentication service
 * Handles fingerprint and face ID authentication
 */

export interface BiometricResult {
  success: boolean;
  error?: string;
  signature?: string;
  publicKey?: string;
}

/**
 * Check if biometric authentication is available on the device
 */
export const isBiometricAvailable = async (): Promise<boolean> => {
  try {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    if (!compatible) {
      return false;
    }

    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return enrolled;
  } catch (error) {
    console.error('Error checking biometric availability:', error);
    return false;
  }
};

/**
 * Get supported authentication types
 */
export const getSupportedAuthenticationTypes = async (): Promise<LocalAuthentication.AuthenticationType[]> => {
  try {
    return await LocalAuthentication.supportedAuthenticationTypesAsync();
  } catch (error) {
    console.error('Error getting supported auth types:', error);
    return [];
  }
};

/**
 * Authenticate user with biometrics (fingerprint/face ID)
 */
export const authenticateWithBiometric = async (
  promptMessage: string = 'Authenticate to continue'
): Promise<BiometricResult> => {
  try {
    const available = await isBiometricAvailable();
    if (!available) {
      return {
        success: false,
        error: 'Biometric authentication is not available on this device',
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
      fallbackLabel: 'Use Password',
    });

    if (result.success) {
      // Get or create biometric key for signature
      let publicKey = await SecureStore.getItemAsync('biometric_public_key');
      
      if (!publicKey) {
        // Generate a simple key pair representation
        // In production, you'd use proper cryptographic key generation
        publicKey = `biometric_key_${Date.now()}`;
        await SecureStore.setItemAsync('biometric_public_key', publicKey);
      }

      // Create a signature (in production, use proper cryptographic signing)
      const signature = `biometric_signature_${Date.now()}_${result.success}`;

      return {
        success: true,
        signature,
        publicKey,
      };
    } else {
      return {
        success: false,
        error: result.error || 'Biometric authentication failed',
      };
    }
  } catch (error) {
    console.error('Biometric authentication error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Biometric authentication failed',
    };
  }
};

/**
 * Check if biometric is set up for the user
 */
export const isBiometricSetup = async (): Promise<boolean> => {
  try {
    const key = await SecureStore.getItemAsync('biometric_public_key');
    return key !== null;
  } catch (error) {
    console.error('Error checking biometric setup:', error);
    return false;
  }
};

/**
 * Delete biometric keys (disable biometric auth)
 */
export const deleteBiometricKeys = async (): Promise<void> => {
  try {
    await SecureStore.deleteItemAsync('biometric_public_key');
  } catch (error) {
    console.error('Error deleting biometric keys:', error);
  }
};

