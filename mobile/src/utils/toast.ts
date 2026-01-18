import { Alert } from 'react-native';

/**
 * Toast Utility
 *
 * Simple toast notifications using Alert
 * Can be replaced with a proper toast library later
 */

export interface ToastOptions {
  title?: string;
  message: string;
  duration?: number;
}

class ToastManager {
  private currentAlert: any = null;

  /**
   * Show success toast
   */
  success(message: string, title?: string) {
    this.show({
      title: title || 'Success',
      message,
    });
  }

  /**
   * Show error toast
   */
  error(message: string, title?: string) {
    this.show({
      title: title || 'Error',
      message,
    });
  }

  /**
   * Show info toast
   */
  info(message: string, title?: string) {
    this.show({
      title: title || 'Info',
      message,
    });
  }

  /**
   * Show generic toast
   */
  show(options: ToastOptions) {
    // Dismiss any existing alert
    if (this.currentAlert) {
      this.currentAlert = null;
    }

    const { title, message } = options;

    this.currentAlert = Alert.alert(
      title || 'Notification',
      message,
      [
        {
          text: 'OK',
          onPress: () => {
            this.currentAlert = null;
          },
        },
      ],
      { cancelable: false }
    );
  }

  /**
   * Dismiss current toast
   */
  dismiss() {
    if (this.currentAlert) {
      // Note: Alert.alert cannot be programmatically dismissed
      // This is a limitation of React Native's Alert
      this.currentAlert = null;
    }
  }
}

// Export singleton instance
export const toast = new ToastManager();
export default toast;