import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../../utils/theme';
import { useSelectionContext } from '../../contexts/SelectionContext';

interface SelectionModeBarProps {
  onCancel: () => void;
  onSelectAll?: () => void;
  onMenuPress?: () => void;
  availableItemsCount?: number; // Total items available for selection
}

/**
 * SelectionModeBar Component (Top Bar)
 * 
 * Displays selection mode controls at the top of the screen
 * - Cancel button
 * - Select All button
 * - Selected count display
 * - Three-dot menu
 */
const SelectionModeBar: React.FC<SelectionModeBarProps> = ({
  onCancel,
  onSelectAll,
  onMenuPress,
  availableItemsCount,
}) => {
  const { selectedCount, isAtLimit, maxSelectionLimit } = useSelectionContext();
  const insets = useSafeAreaInsets();

  const handleSelectAll = () => {
    onSelectAll?.();
  };

  const isAllSelected = availableItemsCount !== undefined 
    && availableItemsCount > 0 
    && selectedCount === availableItemsCount;

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
      <TouchableOpacity
        style={styles.cancelButton}
        onPress={onCancel}
        activeOpacity={0.7}
      >
        <Text style={styles.cancelText}>Cancel</Text>
      </TouchableOpacity>

      <View style={styles.center}>
        <Text style={styles.countText}>
          {selectedCount > 0 ? `${selectedCount} selected` : 'Select items'}
        </Text>
        {isAtLimit && (
          <Text style={styles.limitText}>
            Limit: {maxSelectionLimit} items
          </Text>
        )}
      </View>

      <View style={styles.rightActions}>
        {onSelectAll && availableItemsCount !== undefined && availableItemsCount > 0 && (
          <TouchableOpacity
            style={styles.selectAllButton}
            onPress={handleSelectAll}
            activeOpacity={0.7}
          >
            <Text style={styles.selectAllText}>
              {isAllSelected ? 'Deselect All' : 'Select All'}
            </Text>
          </TouchableOpacity>
        )}

        {onMenuPress && (
          <TouchableOpacity
            style={styles.menuButton}
            onPress={onMenuPress}
            activeOpacity={0.7}
          >
            <Text style={styles.menuIcon}>⋮</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 56,
  },
  cancelButton: {
    padding: spacing.xs,
  },
  cancelText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: spacing.md,
  },
  countText: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  limitText: {
    ...typography.caption,
    color: colors.warning,
    marginTop: spacing.xs / 2,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectAllButton: {
    padding: spacing.xs,
    marginRight: spacing.sm,
  },
  selectAllText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  menuButton: {
    padding: spacing.xs,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuIcon: {
    fontSize: 20,
    color: colors.text,
    fontWeight: 'bold',
  },
});

export default SelectionModeBar;

