import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useDispatch } from 'react-redux';
import { AuthStackParamList } from '../../navigation/AuthNavigator';
import { setCredentials, setLoading, setError } from '../../store/slices/authSlice';
import { login } from '../../services/api/authService';
import { setTokens } from '../../services/storage/secureStorage';
import { isBiometricAvailable, authenticateWithBiometric } from '../../services/biometric/biometricService';
import { getBiometricKey } from '../../services/storage/secureStorage';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { colors, spacing, typography } from '../../utils/theme';
import { validateEmail } from '../../utils/validation';

type LoginScreenNavigationProp = StackNavigationProp<AuthStackParamList, 'Login'>;

interface Props {
  navigation: LoginScreenNavigationProp;
}

const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const dispatch = useDispatch();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setLocalError] = useState<string | null>(null);
  const [loading, setLocalLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    // Check if biometric authentication is available
    const checkBiometric = async () => {
      const available = await isBiometricAvailable();
      setBiometricAvailable(available);
    };
    checkBiometric();
  }, []);

  const handleLogin = async () => {
    setLocalError(null);

    // Validation
    if (!email.trim()) {
      setLocalError('Email is required');
      return;
    }

    if (!validateEmail(email)) {
      setLocalError('Please enter a valid email address');
      return;
    }

    if (!password) {
      setLocalError('Password is required');
      return;
    }

    setLocalLoading(true);
    dispatch(setLoading(true));

    try {
      console.log('🔐 Attempting login for:', email);
      const response = await login({ email, password });

      console.log('✅ Login successful:', { email: response.user.email, userId: response.user.id });

      // Store tokens securely
      await setTokens(response.accessToken, response.refreshToken);
      console.log('✅ Tokens stored successfully');

      // Update Redux state
      dispatch(setCredentials({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      }));
      console.log('✅ Auth state updated - navigation should switch to app screens');

      // Clear loading
      setLocalLoading(false);
      dispatch(setLoading(false));
    } catch (err: any) {
      console.error('❌ Login error:', err);
      console.error('Error details:', {
        message: err.message,
        response: err.response?.data,
        status: err.response?.status,
        code: err.code,
      });
      
      // Provide more helpful error messages
      let errorMessage = 'Login failed. Please try again.';
      
      if (err.code === 'NETWORK_ERROR' || err.message === 'Network Error') {
        errorMessage = 'Cannot connect to server. Please check:\n' +
          '• Backend server is running\n' +
          '• Network connection is active\n' +
          '• Cloudflare Tunnel is running (if using production URL)';
      } else if (err.response?.data?.error) {
        errorMessage = err.response.data.error;
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setLocalError(errorMessage);
      setLocalLoading(false);
      dispatch(setLoading(false));
      dispatch(setError(errorMessage));
    }
  };

  const handleBiometricLogin = async () => {
    setLocalError(null);
    setLocalLoading(true);

    try {
      // Authenticate with biometrics
      const biometricResult = await authenticateWithBiometric('Authenticate to login');

      if (!biometricResult.success) {
        setLocalError(biometricResult.error || 'Biometric authentication failed');
        setLocalLoading(false);
        return;
      }

      // Get stored biometric key
      const publicKey = await getBiometricKey();
      if (!publicKey || !biometricResult.signature) {
        setLocalError('Biometric not set up. Please login with email and password first.');
        setLocalLoading(false);
        return;
      }

      // TODO: Implement biometric login API call
      // For now, show message
      Alert.alert('Info', 'Biometric login will be implemented when backend supports it.');
      setLocalLoading(false);
    } catch (err: any) {
      setLocalError(err.message || 'Biometric authentication failed');
      setLocalLoading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Login to continue</Text>
        </View>

        {error && <ErrorMessage message={error} />}

        <View style={styles.form}>
          <Input
            label="Email"
            placeholder="Enter your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Input
            label="Password"
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            showPasswordToggle
          />

          <TouchableOpacity
            style={styles.rememberMeContainer}
            onPress={() => setRememberMe(!rememberMe)}
          >
            <Text style={styles.rememberMeText}>
              {rememberMe ? '✓' : '○'} Remember me
            </Text>
          </TouchableOpacity>

          <Button
            title="Login"
            onPress={handleLogin}
            loading={loading}
            size="large"
            style={styles.loginButton}
          />

          {biometricAvailable && (
            <Button
              title="🔒 Login with Biometric"
              onPress={handleBiometricLogin}
              variant="outline"
              size="medium"
              style={styles.biometricButton}
            />
          )}

          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={() => {
              // TODO: Navigate to forgot password screen
              Alert.alert('Info', 'Forgot password feature coming soon');
            }}
          >
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>

          <View style={styles.registerContainer}>
            <Text style={styles.registerText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.registerLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.xl,
  },
  header: {
    marginTop: spacing.xxl,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.h1,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  form: {
    flex: 1,
  },
  rememberMeContainer: {
    marginBottom: spacing.md,
  },
  rememberMeText: {
    ...typography.bodySmall,
    color: colors.text,
  },
  loginButton: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  biometricButton: {
    marginBottom: spacing.md,
  },
  forgotPassword: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  forgotPasswordText: {
    ...typography.bodySmall,
    color: colors.primary,
  },
  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xl,
  },
  registerText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  registerLink: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
});

export default LoginScreen;

