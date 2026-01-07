import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StackNavigationProp } from '@react-navigation/stack';
import { AuthStackParamList } from '../../navigation/AuthNavigator';
import Button from '../../components/common/Button';
import { colors, spacing, typography } from '../../utils/theme';

type WelcomeScreenNavigationProp = StackNavigationProp<AuthStackParamList, 'Welcome'>;

interface Props {
  navigation: WelcomeScreenNavigationProp;
}

const WelcomeScreen: React.FC<Props> = ({ navigation }) => {
  return (
    <>
      <StatusBar barStyle="light-content" />
      <LinearGradient
        colors={[colors.primary, colors.primaryDark]}
        style={styles.container}
      >
        <View style={styles.content}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>🎬</Text>
            <Text style={styles.appName}>Media Haven</Text>
            <Text style={styles.tagline}>Stream. Discover. Enjoy.</Text>
          </View>

          <View style={styles.buttonContainer}>
            <Button
              title="Get Started"
              onPress={() => navigation.navigate('Register')}
              size="large"
              style={styles.primaryButton}
            />
            <Button
              title="Already have an account? Login"
              onPress={() => navigation.navigate('Login')}
              variant="outline"
              size="large"
              style={styles.secondaryButton}
              textStyle={styles.secondaryButtonText}
            />
          </View>
        </View>
      </LinearGradient>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl + spacing.xl,
    paddingBottom: spacing.xxl,
  },
  logoContainer: {
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
  logo: {
    fontSize: 80,
    marginBottom: spacing.md,
  },
  appName: {
    ...typography.h1,
    color: '#ffffff',
    marginBottom: spacing.sm,
  },
  tagline: {
    ...typography.body,
    color: '#ffffff',
    opacity: 0.9,
  },
  buttonContainer: {
    width: '100%',
  },
  primaryButton: {
    marginBottom: spacing.md,
  },
  secondaryButton: {
    borderColor: '#ffffff',
  },
  secondaryButtonText: {
    color: '#ffffff',
  },
});

export default WelcomeScreen;

