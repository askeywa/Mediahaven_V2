import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { useFolders, useUpdateFolder } from '../../hooks/useFolders';
import { FolderTree, Folder } from '../../types/folder.types';
import FolderTreeView from './FolderTreeView';
import FolderCreateModal from './FolderCreateModal';

interface FolderMoveModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: (folder: Folder) => void;
  folder: Folder | null;
}

/**
 * FolderMoveModal Component
 * 
 * Modal for moving a folder to a different parent
 * - Folder picker (tree view)
 * - Select destination parent
 * - Prevent invalid moves (self/child)
 * - Option to create new folder
 */
const FolderMoveModal: React.FC<FolderMoveModalProps> = ({
  visible,
  onClose,
  onSuccess,
  folder,
}) => {
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const { folders, isLoading: foldersLoading, refetch: refetchFolders } = useFolders();
  const { updateFolder, isLoading: updating } = useUpdateFolder();
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    // Reset selected parent when folder changes
    if (folder) {
      setSelectedParentId(folder.parentFolderId);
    }
    return () => {
      isMountedRef.current = false;
    };
  }, [folder?.id]);

  const handleMove = async () => {
    if (!folder) return;

    // If no parent selected, move to root
    if (selectedParentId === null && folder.parentFolderId === null) {
      // Already at root, no change needed
      onClose();
      return;
    }

    // If same parent selected, no change
    if (selectedParentId === folder.parentFolderId) {
      onClose();
      return;
    }

    try {
      const updatedFolder = await updateFolder(folder.id, {
        parentFolderId: selectedParentId || null,
      });

      if (!isMountedRef.current) return;

      if (updatedFolder) {
        setSelectedParentId(null);
        onSuccess?.(updatedFolder);
        onClose();
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      
      const errorMessage = err.message || 'Failed to move folder';
      if (visible) {
        Alert.alert('Error', errorMessage);
      }
    }
  };

  const handleSelectFolder = (selectedFolder: FolderTree) => {
    // Prevent moving folder into itself or its children
    if (folder && (selectedFolder.id === folder.id || isDescendant(selectedFolder, folder.id))) {
      Alert.alert(
        'Invalid Move',
        'Cannot move folder into itself or one of its sub-folders'
      );
      return;
    }

    setSelectedParentId(selectedFolder.id);
  };

  const isDescendant = (folder: FolderTree, targetId: string): boolean => {
    if (folder.id === targetId) return true;
    if (folder.children) {
      return folder.children.some((child) => isDescendant(child, targetId));
    }
    return false;
  };

  const handleCreateSuccess = async (newFolder: Folder) => {
    if (!isMountedRef.current) return;
    
    try {
      // Refresh folders list
      await refetchFolders();
      // Select the newly created folder
      if (isMountedRef.current) {
        setSelectedParentId(newFolder.id);
        setShowCreateModal(false);
      }
    } catch (err) {
      // If refetch fails, still select the folder (it was created successfully)
      if (isMountedRef.current) {
        setSelectedParentId(newFolder.id);
        setShowCreateModal(false);
      }
    }
  };

  const handleClose = () => {
    setSelectedParentId(null);
    onClose();
  };

  if (!folder) return null;

  return (
    <>
      <Modal
        visible={visible}
        transparent={true}
        animationType="slide"
        onRequestClose={handleClose}
      >
        <View style={styles.overlay}>
          <View style={styles.content}>
            <View style={styles.header}>
              <Text style={styles.title}>Move Folder</Text>
              <TouchableOpacity onPress={handleClose}>
                <Text style={styles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.subtitle}>
              Select a destination folder for "{folder.name}"
            </Text>

            {foldersLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : (
              <>
                <View style={styles.treeContainer}>
                  <FolderTreeView
                    folders={folders}
                    selectedFolderId={selectedParentId}
                    onSelectFolder={handleSelectFolder}
                    excludeFolderId={folder.id}
                  />
                </View>

                <TouchableOpacity
                  style={styles.createButton}
                  onPress={() => setShowCreateModal(true)}
                >
                  <Text style={styles.createButtonText}>+ Create New Folder</Text>
                </TouchableOpacity>

                <View style={styles.buttons}>
                  <TouchableOpacity
                    style={[styles.button, styles.cancelButton]}
                    onPress={handleClose}
                    disabled={updating}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.button,
                      styles.moveButton,
                      updating && styles.buttonDisabled,
                    ]}
                    onPress={handleMove}
                    disabled={updating}
                  >
                    {updating ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.moveButtonText}>Move</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <FolderCreateModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={handleCreateSuccess}
        parentFolderId={selectedParentId}
      />
    </>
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
  treeContainer: {
    maxHeight: 300,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
  },
  createButton: {
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  createButtonText: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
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
  moveButton: {
    backgroundColor: colors.primary,
  },
  moveButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default FolderMoveModal;

