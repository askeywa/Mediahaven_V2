import React, { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { RootState } from '../store/store';
import { getTokens, clearTokens } from '../services/storage/secureStorage';
import { setCredentials, logout } from '../store/slices/authSlice';
import { getUserProfile } from '../services/api/userService';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';

/**
 * Root Navigator - Decides whether to show auth or app screens
 * Validates stored tokens on app start to prevent 401 errors
 */
const RootNavigator: React.FC = () => {
  const dispatch = useDispatch();
  const { isAuthenticated, isLoading } = useSelector((state: RootState) => state.auth);
  const [initializing, setInitializing] = React.useState(true);
  const [authCheckMessage, setAuthCheckMessage] = React.useState('Checking authentication...');

  useEffect(() => {
    // Check if user has stored tokens on app start and VALIDATE them
    const checkAuthState = async () => {
      try {
        console.log('🔍 Checking stored auth tokens...');
        setAuthCheckMessage('Checking saved credentials...');
        
        const tokens = await getTokens();
        
        if (tokens.accessToken && tokens.refreshToken) {
          console.log('✅ Found stored tokens, validating...');
          setAuthCheckMessage('Validating credentials...');
          
          try {
            // IMPORTANT: Validate tokens by fetching user profile
            // If tokens are invalid/expired, this will throw 401
            const userProfile = await getUserProfile();
            
            console.log('✅ Token validation successful, user authenticated');
            setAuthCheckMessage('Welcome back!');
            
            // Tokens are valid - restore auth state with real user data
            dispatch(setCredentials({
              user: {
                id: userProfile.id,
                email: userProfile.email,
                fullName: userProfile.fullName,
                profilePicUrl: userProfile.profilePicUrl,
                subscriptionPlan: userProfile.subscriptionPlan,
                mfaEnabled: userProfile.mfaEnabled,
              },
              accessToken: tokens.accessToken,
              refreshToken: tokens.refreshToken,
            }));
            
            console.log('✅ Auth state restored with validated user data');
          } catch (validationError: any) {
            // Token validation failed (401, 403, or network error)
            console.warn('⚠️ Token validation failed:', validationError?.response?.status || validationError?.message);
            setAuthCheckMessage('Session expired, please log in again');
            
            // Clear invalid tokens and logout
            await clearTokens();
            dispatch(logout());
            
            console.log('🚪 Cleared invalid tokens, redirecting to login');
          }
        } else {
          console.log('ℹ️ No stored tokens found, showing login screen');
          setAuthCheckMessage('Please log in to continue');
        }
      } catch (error) {
        console.error('❌ Error checking auth state:', error);
        setAuthCheckMessage('Error checking authentication');
        
        // On error, clear tokens and logout to be safe
        await clearTokens();
        dispatch(logout());
      } finally {
        // Small delay to show the message before transitioning
        setTimeout(() => {
          setInitializing(false);
        }, 500);
      }
    };

    checkAuthState();
  }, [dispatch]);

  // Show loading screen while checking auth state
  if (initializing || isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366f1" />
        <Text style={styles.loadingText}>{authCheckMessage}</Text>
      </View>
    );
  }

  // Debug logging
  if (__DEV__) {
    console.log('📱 Navigation state:', { isAuthenticated, initializing, isLoading });
  }

  // Show auth screens if not authenticated, app screens if authenticated
  return isAuthenticated ? <AppNavigator /> : <AuthNavigator />;
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
});

export default RootNavigator;

