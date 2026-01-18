import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { Folder } from '../../types/folder.types';

interface FolderDeleteConfirmDialogProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  folder: Folder | null;
  imageCount?: number;
  isLoading?: boolean;
}

/**
 * FolderDeleteConfirmDialog Component
 * 
 * Confirmation dialog for deleting a folder
 * - Warning message
 * - Show image count in folder
 * - Confirm/cancel actions
 */
const FolderDeleteConfirmDialog: React.FC<FolderDeleteConfirmDialogProps> = ({
  visible,
  onClose,
  onConfirm,
  folder,
  imageCount = 0,
  isLoading = false,
}) => {
  if (!folder) return null;

  const handleConfirm = () => {
    onConfirm();
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.content}>
          <Text style={styles.title}>Delete Folder</Text>

          <Text style={styles.message}>
            Are you sure you want to delete "{folder.name}"?
          </Text>

          {imageCount > 0 && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>
                This folder contains {imageCount} image{imageCount !== 1 ? 's' : ''}.
                {'\n\n'}
                All images will be returned to your Home screen.
              </Text>
            </View>
          )}

          {imageCount === 0 && (
            <Text style={styles.infoText}>
              This folder is empty and will be permanently deleted.
            </Text>
          )}

          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton]}
              onPress={onClose}
              disabled={isLoading}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.deleteButton, isLoading && styles.buttonDisabled]}
              onPress={handleConfirm}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.deleteButtonText}>Delete</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    width: '90%',
    maxWidth: 400,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.md,
  },
  message: {
    ...typography.body,
    color: colors.text,
    marginBottom: spacing.md,
  },
  warningBox: {
    backgroundColor: colors.warning + '15',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.warning,
  },
  warningText: {
    ...typography.bodySmall,
    color: colors.text,
    lineHeight: 20,
  },
  infoText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  button: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    marginHorizontal: spacing.xs,
  },
  cancelButton: {
    backgroundColor: colors.border,
  },
  cancelButtonText: {
    ...typography.body,
    color: colors.text,
  },
  deleteButton: {
    backgroundColor: colors.error,
  },
  deleteButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default FolderDeleteConfirmDialog;

