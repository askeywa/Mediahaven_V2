import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useDispatch } from 'react-redux';
import { AuthStackParamList } from '../../navigation/AuthNavigator';
import { setCredentials, setLoading, setError } from '../../store/slices/authSlice';
import { register } from '../../services/api/authService';
import { setTokens } from '../../services/storage/secureStorage';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { validateEmail, validatePassword, validateFullName, validatePasswordMatch } from '../../utils/validation';

type RegisterScreenNavigationProp = StackNavigationProp<AuthStackParamList, 'Register'>;

interface Props {
  navigation: RegisterScreenNavigationProp;
}

const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const dispatch = useDispatch();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [loading, setLocalLoading] = useState(false);

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    // Validate full name
    if (!fullName.trim()) {
      newErrors.fullName = 'Full name is required';
    } else if (!validateFullName(fullName)) {
      newErrors.fullName = 'Full name must be between 2 and 255 characters and contain only letters and spaces';
    }

    // Validate email
    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!validateEmail(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    // Validate password
    if (!password) {
      newErrors.password = 'Password is required';
    } else {
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.isValid) {
        newErrors.password = passwordValidation.errors[0];
      }
    }

    // Validate confirm password
    if (!confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password';
    } else if (!validatePasswordMatch(password, confirmPassword)) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    // Validate terms
    if (!acceptTerms) {
      newErrors.terms = 'Please accept the terms and conditions';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleRegister = async () => {
    if (!validateForm()) {
      return;
    }

    setLocalLoading(true);
    dispatch(setLoading(true));

    try {
      const response = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      console.log('✅ Registration successful:', { email: response.user.email, userId: response.user.id });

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
      console.error('❌ Registration error:', err);
      console.error('Error details:', {
        message: err.message,
        response: err.response?.data,
        status: err.response?.status,
      });
      
      // Handle validation errors from backend
      if (err.response?.status === 400 && err.response?.data?.details) {
        const validationErrors: { [key: string]: string } = {};
        err.response.data.details.forEach((detail: { field: string; message: string }) => {
          if (detail.field) {
            // Map backend field names to form field names
            const fieldMap: { [key: string]: string } = {
              'fullName': 'fullName',
              'email': 'email',
              'password': 'password',
            };
            const formField = fieldMap[detail.field] || detail.field;
            validationErrors[formField] = detail.message;
          }
        });
        
        // If there are field-specific errors, show them; otherwise show general error
        if (Object.keys(validationErrors).length > 0) {
          setErrors(validationErrors);
        } else {
          setErrors({ general: err.response.data.error || 'Validation failed. Please check your input.' });
        }
      } else {
        // Handle other errors (network, server errors, etc.)
        const errorMessage = err.response?.data?.error || err.message || 'Registration failed. Please try again.';
        setErrors({ general: errorMessage });
        dispatch(setError(errorMessage));
      }
      
      setLocalLoading(false);
      dispatch(setLoading(false));
    }
  };

  const getPasswordStrength = (): { strength: 'weak' | 'medium' | 'strong'; color: string } => {
    if (!password) {
      return { strength: 'weak', color: colors.textLight };
    }
    const validation = validatePassword(password);
    const colorsMap = {
      weak: colors.error,
      medium: colors.warning,
      strong: colors.success,
    };
    return { strength: validation.strength, color: colorsMap[validation.strength] };
  };

  if (loading) {
    return <LoadingSpinner fullScreen />;
  }

  const passwordStrength = getPasswordStrength();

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
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Sign up to get started</Text>
        </View>

        {errors.general && <ErrorMessage message={errors.general} />}

        <View style={styles.form}>
          <Input
            label="Full Name"
            placeholder="Enter your full name"
            value={fullName}
            onChangeText={(text) => {
              setFullName(text);
              if (errors.fullName) setErrors({ ...errors, fullName: '' });
            }}
            error={errors.fullName}
            autoCapitalize="words"
          />

          <Input
            label="Email"
            placeholder="Enter your email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) setErrors({ ...errors, email: '' });
            }}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Input
            label="Password"
            placeholder="Create a password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (errors.password) setErrors({ ...errors, password: '' });
            }}
            error={errors.password}
            secureTextEntry
            showPasswordToggle
          />

          {password && (
            <View style={styles.passwordStrengthContainer}>
              <Text style={styles.passwordStrengthLabel}>Password Strength:</Text>
              <View style={styles.passwordStrengthBar}>
                <View
                  style={[
                    styles.passwordStrengthFill,
                    {
                      width: passwordStrength.strength === 'weak' ? '33%' : passwordStrength.strength === 'medium' ? '66%' : '100%',
                      backgroundColor: passwordStrength.color,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.passwordStrengthText, { color: passwordStrength.color }]}>
                {passwordStrength.strength.toUpperCase()}
              </Text>
            </View>
          )}

          <Input
            label="Confirm Password"
            placeholder="Confirm your password"
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: '' });
            }}
            error={errors.confirmPassword}
            secureTextEntry
            showPasswordToggle
          />

          <TouchableOpacity
            style={styles.termsContainer}
            onPress={() => setAcceptTerms(!acceptTerms)}
          >
            <Text style={styles.termsText}>
              {acceptTerms ? '✓' : '○'} I agree to the Terms and Conditions
            </Text>
          </TouchableOpacity>
          {errors.terms && <Text style={styles.termsError}>{errors.terms}</Text>}

          <Button
            title="Create Account"
            onPress={handleRegister}
            loading={loading}
            size="large"
            style={styles.registerButton}
          />

          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.loginLink}>Login</Text>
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
    marginTop: spacing.xl,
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
  passwordStrengthContainer: {
    marginBottom: spacing.md,
    marginTop: -spacing.sm,
  },
  passwordStrengthLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  passwordStrengthBar: {
    height: 4,
    backgroundColor: colors.border,
    borderRadius: borderRadius.sm,
    marginBottom: spacing.xs,
    overflow: 'hidden',
  },
  passwordStrengthFill: {
    height: '100%',
    borderRadius: borderRadius.sm,
  },
  passwordStrengthText: {
    ...typography.caption,
    fontWeight: '600',
  },
  termsContainer: {
    marginBottom: spacing.xs,
  },
  termsText: {
    ...typography.bodySmall,
    color: colors.text,
  },
  termsError: {
    ...typography.caption,
    color: colors.error,
    marginBottom: spacing.md,
  },
  registerButton: {
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xl,
  },
  loginText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  loginLink: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
});

export default RegisterScreen;

