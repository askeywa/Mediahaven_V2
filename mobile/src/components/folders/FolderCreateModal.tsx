import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { colors, spacing, typography, borderRadius } from '../../utils/theme';
import { useCreateFolder } from '../../hooks/useFolders';
import { Folder } from '../../types/folder.types';
import toast from '../../utils/toast';

interface FolderCreateModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: (folder: Folder) => void;
  parentFolderId?: string | null;
  parentFolderName?: string;
}

/**
 * FolderCreateModal Component
 * 
 * Modal for creating a new folder or sub-folder
 * - Input for folder name
 * - Shows parent folder context if creating sub-folder
 * - Validation and error handling
 * - Reusable from multiple places
 */
const FolderCreateModal: React.FC<FolderCreateModalProps> = ({
  visible,
  onClose,
  onSuccess,
  parentFolderId = null,
  parentFolderName,
}) => {
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { createFolder, isLoading } = useCreateFolder();
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Reset state when modal becomes visible
  useEffect(() => {
    if (visible) {
      setFolderName('');
      setError(null);
    }
  }, [visible]);

  const handleCreate = async () => {
    // Reset error
    setError(null);

    // Validate folder name
    const trimmedName = folderName.trim();
    if (!trimmedName) {
      setError('Folder name is required');
      return;
    }

    if (trimmedName.length > 255) {
      setError('Folder name must be 255 characters or less');
      return;
    }

    try {
      const newFolder = await createFolder({
        name: trimmedName,
        parentFolderId: parentFolderId || undefined,
      });

      if (!isMountedRef.current) return;

      if (newFolder) {
        setFolderName('');
        setError(null);
        onSuccess?.(newFolder);
        onClose();
        toast.success(`"${newFolder.name}" folder created`);
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      
      const errorMessage = err.message || 'Failed to create folder';
      setError(errorMessage);
      
      // Show alert only if modal is still visible
      if (visible) {
        Alert.alert('Error', errorMessage);
      }
    }
  };

  const handleClose = () => {
    setFolderName('');
    setError(null);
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
          <Text style={styles.title}>
            {parentFolderId ? 'Create Sub-folder' : 'Create Folder'}
          </Text>

          {parentFolderId && parentFolderName && (
            <View style={styles.parentInfo}>
              <Text style={styles.parentLabel}>Inside:</Text>
              <Text style={styles.parentName}>{parentFolderName}</Text>
            </View>
          )}

          <TextInput
            style={[styles.input, error ? styles.inputError : null]}
            placeholder="Folder name"
            placeholderTextColor={colors.textSecondary}
            value={folderName}
            onChangeText={(text) => {
              setFolderName(text);
              setError(null);
            }}
            autoFocus={true}
            maxLength={255}
            editable={!isLoading}
          />

          {error && (
            <Text style={styles.errorText}>{error}</Text>
          )}

          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton]}
              onPress={handleClose}
              disabled={isLoading}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.button,
                styles.createButton,
                (!folderName.trim() || isLoading) && styles.buttonDisabled,
              ]}
              onPress={handleCreate}
              disabled={!folderName.trim() || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.createButtonText}>Create</Text>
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
    marginBottom: spacing.lg,
  },
  parentInfo: {
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
  },
  parentLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  parentName: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputError: {
    borderColor: colors.error,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
    marginBottom: spacing.md,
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
  createButton: {
    backgroundColor: colors.primary,
  },
  createButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default FolderCreateModal;

