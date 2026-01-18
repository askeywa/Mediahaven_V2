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
import { useUpdateFolder } from '../../hooks/useFolders';
import { Folder } from '../../types/folder.types';

interface FolderRenameModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: (folder: Folder) => void;
  folder: Folder | null;
}

/**
 * FolderRenameModal Component
 * 
 * Modal for renaming a folder
 * - Pre-filled with current name
 * - Validation (unique name)
 * - Error handling
 */
const FolderRenameModal: React.FC<FolderRenameModalProps> = ({
  visible,
  onClose,
  onSuccess,
  folder,
}) => {
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { updateFolder, isLoading } = useUpdateFolder();
  const isMountedRef = useRef(true);
  const previousFolderIdRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Update folder name when folder ID changes (not just folder object)
  useEffect(() => {
    if (folder && folder.id !== previousFolderIdRef.current) {
      setFolderName(folder.name);
      setError(null);
      previousFolderIdRef.current = folder.id;
    }
  }, [folder?.id]);

  const handleRename = async () => {
    if (!folder) return;

    // Reset error
    setError(null);

    // Validate folder name
    const trimmedName = folderName.trim();
    if (!trimmedName) {
      setError('Folder name is required');
      return;
    }

    if (trimmedName === folder.name) {
      // No change, just close
      onClose();
      return;
    }

    if (trimmedName.length > 255) {
      setError('Folder name must be 255 characters or less');
      return;
    }

    try {
      const updatedFolder = await updateFolder(folder.id, {
        name: trimmedName,
      });

      if (!isMountedRef.current) return;

      if (updatedFolder) {
        setError(null);
        onSuccess?.(updatedFolder);
        onClose();
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      
      const errorMessage = err.message || 'Failed to rename folder';
      setError(errorMessage);
      
      // Show alert only if modal is still visible
      if (visible) {
        Alert.alert('Error', errorMessage);
      }
    }
  };

  const handleClose = () => {
    if (folder) {
      setFolderName(folder.name);
    }
    setError(null);
    onClose();
  };

  // Don't render modal if folder is null (even if visible is true)
  if (!folder || !visible) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.content}>
          <Text style={styles.title}>Rename Folder</Text>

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
                styles.renameButton,
                (!folderName.trim() || isLoading) && styles.buttonDisabled,
              ]}
              onPress={handleRename}
              disabled={!folderName.trim() || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.renameButtonText}>Rename</Text>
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
  renameButton: {
    backgroundColor: colors.primary,
  },
  renameButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

export default FolderRenameModal;

