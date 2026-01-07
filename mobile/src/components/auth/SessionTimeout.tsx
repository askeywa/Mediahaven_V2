import React, { useEffect, useState, useRef } from 'react';
import { AppState, AppStateStatus, Alert } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store/store';
import { logout } from '../../store/slices/authSlice';
import { clearTokens } from '../../services/storage/secureStorage';
import { SESSION_TIMEOUT, SESSION_WARNING } from '../../config/api';

/**
 * Session Timeout Component
 * Tracks user inactivity and logs out after configured timeout
 * Shows warning before timeout (configurable via EXPO_PUBLIC_SESSION_TIMEOUT and EXPO_PUBLIC_SESSION_WARNING)
 * 
 * Defaults:
 * - SESSION_TIMEOUT: 30 minutes (configurable via env)
 * - SESSION_WARNING: 1 minute before timeout (configurable via env)
 */
const SessionTimeout: React.FC = () => {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const warningRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!isAuthenticated) {
      // Clear timeouts if user is not authenticated
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      if (warningRef.current) {
        clearTimeout(warningRef.current);
      }
      return;
    }

    // Reset timer on app state change to foreground
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (appState.match(/inactive|background/) && nextAppState === 'active') {
        // App has come to foreground
        resetTimer();
      }
      setAppState(nextAppState);
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    // Initialize timer
    resetTimer();

    return () => {
      subscription.remove();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      if (warningRef.current) {
        clearTimeout(warningRef.current);
      }
    };
  }, [isAuthenticated, appState]);

  const resetTimer = () => {
    // Clear existing timeouts
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    if (warningRef.current) {
      clearTimeout(warningRef.current);
    }

    lastActivityRef.current = Date.now();

    // Set warning timeout (configured time before session expires)
    const warningTimeMs = SESSION_WARNING;
    const warningMinutes = Math.round(warningTimeMs / 1000 / 60);
    const warningSeconds = Math.round(warningTimeMs / 1000);
    const warningText = warningMinutes >= 1 
      ? `${warningMinutes} minute${warningMinutes > 1 ? 's' : ''}` 
      : `${warningSeconds} seconds`;
    
    warningRef.current = setTimeout(() => {
      Alert.alert(
        'Session Expiring Soon',
        `Your session will expire in ${warningText} due to inactivity. Tap OK to continue.`,
        [
          {
            text: 'OK',
            onPress: resetTimer,
          },
        ],
        { cancelable: false }
      );
    }, SESSION_TIMEOUT - SESSION_WARNING);

    // Set logout timeout
    timeoutRef.current = setTimeout(() => {
      handleLogout();
    }, SESSION_TIMEOUT);
  };

  const handleLogout = async () => {
    await clearTokens();
    dispatch(logout());
    Alert.alert('Session Expired', 'You have been logged out due to inactivity.');
  };

  // This component doesn't render anything
  return null;
};

export default SessionTimeout;

