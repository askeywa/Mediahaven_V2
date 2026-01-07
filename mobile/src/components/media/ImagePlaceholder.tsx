/**
 * PHASE 3: Image Placeholder Component
 * 
 * Provides instant visual feedback while images load
 * Used during fast scrolling to avoid network requests
 */

import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { colors } from '../../utils/theme';

interface ImagePlaceholderProps {
  width: number;
  height: number;
  style?: ViewStyle;
}

const ImagePlaceholder: React.FC<ImagePlaceholderProps> = ({
  width,
  height,
  style,
}) => {
  return (
    <View
      style={[
        styles.placeholder,
        {
          width,
          height,
        },
        style,
      ]}
    >
      {/* Subtle gradient effect for better visual feedback */}
      <View style={styles.gradient} />
    </View>
  );
};

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: colors.border,
    position: 'relative',
    overflow: 'hidden',
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.border,
    opacity: 0.8,
    // Subtle shimmer effect can be added here with Animated API if needed
  },
});

export default ImagePlaceholder;

