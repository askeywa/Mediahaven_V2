import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { useSelectionContext } from '../../contexts/SelectionContext';

interface SelectionActionBarProps {
  onMoveToFolder?: () => void;
  onCopyToFolder?: () => void;
  onDelete?: () => void;
  onShare?: () => void;
  isLoading?: boolean;
  customActions?: Array<{
    label: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
  }>;
}

/**
 * SelectionActionBar Component (Bottom Bar)
 * 
 * Displays action buttons at the bottom during selection mode
 * - Move to Folder button
 * - Copy to Folder button
 * - Other custom actions
 */
const SelectionActionBar: React.FC<SelectionActionBarProps> = ({
  onMoveToFolder,
  onCopyToFolder,
  onDelete,
  onShare,
  isLoading = false,
  customActions,
}) => {
  const { selectedCount, isSelectionMode } = useSelectionContext();

  if (!isSelectionMode || selectedCount === 0) {
    return null;
  }

  const hasActions = onMoveToFolder || onCopyToFolder || onDelete || onShare || (customActions && customActions.length > 0);

  if (!hasActions) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.actions}>
        {onMoveToFolder && (
          <TouchableOpacity
            style={[styles.actionButton, styles.primaryButton]}
            onPress={onMoveToFolder}
            disabled={isLoading}
            activeOpacity={0.7}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>Move to Folder</Text>
            )}
          </TouchableOpacity>
        )}

        {onCopyToFolder && (
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton]}
            onPress={onCopyToFolder}
            disabled={isLoading}
            activeOpacity={0.7}
          >
            <Text style={styles.secondaryButtonText}>Copy to Folder</Text>
          </TouchableOpacity>
        )}

        {onShare && (
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton]}
            onPress={onShare}
            disabled={isLoading}
            activeOpacity={0.7}
          >
            <Text style={styles.secondaryButtonText}>Share</Text>
          </TouchableOpacity>
        )}

        {onDelete && (
          <TouchableOpacity
            style={[styles.actionButton, styles.dangerButton]}
            onPress={onDelete}
            disabled={isLoading}
            activeOpacity={0.7}
          >
            <Text style={styles.dangerButtonText}>Delete</Text>
          </TouchableOpacity>
        )}

        {customActions?.map((action, index) => (
          <TouchableOpacity
            key={index}
            style={[
              styles.actionButton,
              action.variant === 'primary' && styles.primaryButton,
              action.variant === 'secondary' && styles.secondaryButton,
              action.variant === 'danger' && styles.dangerButton,
              (action.disabled || isLoading) && styles.buttonDisabled,
            ]}
            onPress={action.onPress}
            disabled={action.disabled || isLoading}
            activeOpacity={0.7}
          >
            <Text
              style={[
                action.variant === 'primary' && styles.primaryButtonText,
                action.variant === 'secondary' && styles.secondaryButtonText,
                action.variant === 'danger' && styles.dangerButtonText,
              ]}
            >
              {action.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    paddingBottom: spacing.lg, // Extra padding for safe area
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    minWidth: 120,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    backgroundColor: colors.primary,
  },
  primaryButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryButtonText: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  dangerButton: {
    backgroundColor: colors.error,
  },
  dangerButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default SelectionActionBar;

