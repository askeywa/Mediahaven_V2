import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { useFolders } from '../../hooks/useFolders';
import { FolderTree } from '../../types/folder.types';
import FolderTreeView from './FolderTreeView';

interface FolderPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectFolder: (folderId: string | null) => void; // null = root/Home
  title?: string;
  subtitle?: string;
  allowRootSelection?: boolean; // Allow selecting "root" (null) to move to Home
}

/**
 * FolderPickerModal Component
 * 
 * Modal for selecting a folder (for move/copy operations)
 * - Folder picker (tree view)
 * - Select destination folder
 * - Option to select root (Home)
 */
const FolderPickerModal: React.FC<FolderPickerModalProps> = ({
  visible,
  onClose,
  onSelectFolder,
  title = 'Select Folder',
  subtitle,
  allowRootSelection = true,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const { folders, isLoading: foldersLoading, error: foldersError, refetch: refetchFolders } = useFolders();

  // Debug logging
  useEffect(() => {
    if (visible && __DEV__) {
      console.log('📁 FolderPickerModal - Folders state:', {
        foldersCount: folders.length,
        isLoading: foldersLoading,
        error: foldersError?.message,
        folders: folders.map(f => ({ id: f.id, name: f.name })),
      });
    }
  }, [visible, folders, foldersLoading, foldersError]);

  // Reset selection when modal closes
  useEffect(() => {
    if (!visible) {
      setSelectedFolderId(null);
    }
  }, [visible]);

  // Refresh folders when modal opens to ensure newly created folders are visible
  useEffect(() => {
    if (visible) {
      refetchFolders();
    }
  }, [visible, refetchFolders]);

  const handleSelectFolder = (folder: FolderTree) => {
    setSelectedFolderId(folder.id);
  };

  const handleConfirm = () => {
    if (selectedFolderId !== null || allowRootSelection) {
      onSelectFolder(selectedFolderId);
      handleClose();
    }
  };

  const handleClose = () => {
    setSelectedFolderId(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={handleClose}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          {subtitle && (
            <Text style={styles.subtitle}>{subtitle}</Text>
          )}

          {foldersLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Loading folders...</Text>
            </View>
          ) : foldersError ? (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>Failed to load folders</Text>
              <Text style={styles.errorMessage}>{foldersError.message}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={refetchFolders}
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.treeContainer}>
                {allowRootSelection && (
                  <TouchableOpacity
                    style={[
                      styles.rootOption,
                      selectedFolderId === null && styles.rootOptionSelected,
                    ]}
                    onPress={() => setSelectedFolderId(null)}
                  >
                    <Text style={[
                      styles.rootOptionText,
                      selectedFolderId === null && styles.rootOptionTextSelected,
                    ]}>
                      Home (Root)
                    </Text>
                  </TouchableOpacity>
                )}
                <FolderTreeView
                  folders={folders}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={handleSelectFolder}
                />
              </View>

              <View style={styles.buttons}>
                <TouchableOpacity
                  style={[styles.button, styles.cancelButton]}
                  onPress={handleClose}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.confirmButton,
                    (selectedFolderId === null && !allowRootSelection) && styles.buttonDisabled,
                  ]}
                  onPress={handleConfirm}
                  disabled={selectedFolderId === null && !allowRootSelection}
                >
                  <Text style={styles.confirmButtonText}>Select</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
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
    maxWidth: 500,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  closeButton: {
    fontSize: 24,
    color: colors.textSecondary,
    fontWeight: '300',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  loadingContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  errorContainer: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  errorText: {
    ...typography.h3,
    color: colors.error,
    marginBottom: spacing.sm,
  },
  errorMessage: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  retryButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  treeContainer: {
    maxHeight: 300,
    minHeight: 200,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  rootOption: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  rootOptionSelected: {
    backgroundColor: colors.primary + '15',
  },
  rootOptionText: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  rootOptionTextSelected: {
    color: colors.primary,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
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
  confirmButton: {
    backgroundColor: colors.primary,
  },
  confirmButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default FolderPickerModal;

