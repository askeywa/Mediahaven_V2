import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Folder, FolderTree } from '../../types/folder.types';
import { AppStackParamList } from '../../types/navigation.types';
import { useFolders, useDeleteFolder } from '../../hooks/useFolders';
import FolderItem from '../../components/folders/FolderItem';
import FolderCreateModal from '../../components/folders/FolderCreateModal';
import FolderRenameModal from '../../components/folders/FolderRenameModal';
import FolderDeleteConfirmDialog from '../../components/folders/FolderDeleteConfirmDialog';
import FolderMoveModal from '../../components/folders/FolderMoveModal';
import { colors, spacing, typography } from '../../utils/theme';
import { SelectionProvider, useSelectionContext } from '../../contexts/SelectionContext';
import SelectionModeBar from '../../components/selection/SelectionModeBar';
import SelectionActionBar from '../../components/selection/SelectionActionBar';
import toast from '../../utils/toast';

type FoldersScreenNavigationProp = StackNavigationProp<AppStackParamList, 'FoldersMain'>;

/**
 * FoldersScreen Component
 * 
 * Main screen for viewing and managing folders
 * - Grid view of folders
 * - Create new folder
 * - Long-press for selection mode
 * - Folder actions (rename, delete, move)
 */
const FoldersScreen: React.FC = () => {
  const navigation = useNavigation<FoldersScreenNavigationProp>();
  const [viewMode] = useState<'grid' | 'tree'>('grid');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<FolderTree | null>(null);

  const { folders, isLoading, error, refetch } = useFolders();
  const { deleteFolder, isLoading: isDeleting } = useDeleteFolder();

  // Track if this is the initial load to avoid double-loading on focus
  const isInitialLoadRef = useRef(true);

  // Refresh when screen comes into focus (e.g., after removing images from folder)
  useFocusEffect(
    useCallback(() => {
      // Skip refresh on initial mount
      if (isInitialLoadRef.current) {
        isInitialLoadRef.current = false;
        return;
      }
      
      // Refresh when screen gains focus to show updated thumbnails
      refetch();
    }, [refetch])
  );

  const handleFolderPress = useCallback((folder: FolderTree) => {
    navigation.navigate('FolderContent', {
      folderId: folder.id,
      folderName: folder.name,
    });
  }, [navigation]);

  const handleLongPress = useCallback((folder: FolderTree) => {
    // Show context menu for folder actions
    Alert.alert(
      folder.name,
      'Choose an action',
      [
        {
          text: 'Rename',
          onPress: () => {
            setSelectedFolder(folder);
            setShowRenameModal(true);
          },
        },
        {
          text: 'Move',
          onPress: () => {
            setSelectedFolder(folder);
            setShowMoveModal(true);
          },
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setSelectedFolder(folder);
            setShowDeleteModal(true);
          },
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ],
      { cancelable: true }
    );
  }, []);

  const handleCreateFolderSuccess = useCallback((folder: Folder) => {
    refetch();
    toast.success(`"${folder.name}" folder created`);
  }, [refetch]);

  const handleRenameFolderSuccess = useCallback((updatedFolder: Folder) => {
    refetch();
    toast.success(`Folder renamed to "${updatedFolder.name}"`);
  }, [refetch]);

  const handleDeleteFolder = useCallback(async () => {
    if (!selectedFolder || isDeleting) return; // Prevent double-clicks
    
    try {
      await deleteFolder(selectedFolder.id);
      // Only update state if operation succeeded
      setShowDeleteModal(false);
      setSelectedFolder(null);
      refetch();
      toast.success(`"${selectedFolder.name}" folder deleted`);
    } catch (err: any) {
      // Show error to user
      toast.error(err.message || 'Failed to delete folder. Please try again.');
      // Don't close modal on error - let user retry or cancel
    }
  }, [selectedFolder, deleteFolder, refetch, isDeleting]);

  const renderFolderItem = useCallback(({ item }: { item: FolderTree }) => (
    <FolderItem
      folder={item}
      onPress={handleFolderPress}
      onLongPress={handleLongPress}
    />
  ), [handleFolderPress, handleLongPress]);

  const renderEmpty = () => {
    if (isLoading) return null;
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📁</Text>
        <Text style={styles.emptyText}>No folders yet</Text>
        <Text style={styles.emptySubtext}>Create your first folder to organize images</Text>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => setShowCreateModal(true)}
        >
          <Text style={styles.createButtonText}>Create Folder</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading && folders.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading folders...</Text>
      </View>
    );
  }

  return (
    <SelectionProvider>
      <FoldersScreenContent
        folders={folders}
        isLoading={isLoading}
        error={error}
        viewMode={viewMode}
        renderFolderItem={renderFolderItem}
        renderEmpty={renderEmpty}
        onCreateFolder={() => setShowCreateModal(true)}
        selectedFolder={selectedFolder}
        showCreateModal={showCreateModal}
        showRenameModal={showRenameModal}
        showDeleteModal={showDeleteModal}
        showMoveModal={showMoveModal}
        onCloseCreateModal={() => setShowCreateModal(false)}
        onCloseRenameModal={() => {
          setShowRenameModal(false);
          setSelectedFolder(null);
        }}
        onCloseDeleteModal={() => {
          setShowDeleteModal(false);
          setSelectedFolder(null);
        }}
        onCloseMoveModal={() => {
          setShowMoveModal(false);
          setSelectedFolder(null);
        }}
        onDeleteFolder={handleDeleteFolder}
        isDeleting={isDeleting}
        onRenameFolderSuccess={handleRenameFolderSuccess}
        onCreateFolderSuccess={handleCreateFolderSuccess}
      />
    </SelectionProvider>
  );
};

// Internal component that uses SelectionContext
const FoldersScreenContent: React.FC<{
  folders: FolderTree[];
  isLoading: boolean;
  error: Error | null;
  viewMode: 'grid' | 'tree';
  renderFolderItem: ({ item }: { item: FolderTree }) => React.ReactElement;
  renderEmpty: () => React.ReactElement | null;
  onCreateFolder: () => void;
  selectedFolder: FolderTree | null;
  showCreateModal: boolean;
  showRenameModal: boolean;
  showDeleteModal: boolean;
  showMoveModal: boolean;
  onCloseCreateModal: () => void;
  onCloseRenameModal: () => void;
  onCloseDeleteModal: () => void;
  onCloseMoveModal: () => void;
  onDeleteFolder: () => void;
  isDeleting: boolean;
  onRenameFolderSuccess: (folder: Folder) => void;
  onCreateFolderSuccess: (folder: Folder) => void;
}> = ({
  folders,
  isLoading,
  error,
  renderFolderItem,
  renderEmpty,
  onCreateFolder,
  selectedFolder,
  showCreateModal,
  showRenameModal,
  showDeleteModal,
  showMoveModal,
  onCloseCreateModal,
  onCloseRenameModal,
  onCloseDeleteModal,
  onCloseMoveModal,
        onDeleteFolder,
        isDeleting,
        onRenameFolderSuccess,
        onCreateFolderSuccess,
}) => {
  const {
    isSelectionMode,
    selectionMode,
    exitSelectionMode,
    selectedItems,
  } = useSelectionContext();

  return (
    <View style={styles.container}>
      {/* Selection Mode Bar (Top) */}
      {isSelectionMode && selectionMode === 'folders' && (
        <SelectionModeBar
          onCancel={exitSelectionMode}
          availableItemsCount={folders.length}
        />
      )}

      {/* Normal Header */}
      {!isSelectionMode && (
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.headerTitle}>Folders</Text>
            <TouchableOpacity
              style={styles.createButtonHeader}
              onPress={onCreateFolder}
            >
              <Text style={styles.createButtonHeaderText}>+ New</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.headerSubtitle}>
            {folders.length} folder{folders.length !== 1 ? 's' : ''}
          </Text>
        </View>
      )}

      {/* Error State */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error.message}</Text>
        </View>
      )}

      {/* Folders Grid */}
      <FlatList
        data={folders}
        renderItem={renderFolderItem}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={true}
      />

      {/* Selection Action Bar (Bottom) */}
      {isSelectionMode && selectionMode === 'folders' && (
        <SelectionActionBar
          onDelete={() => {
            // TODO: Implement folder deletion in selection mode
            const selectedIds = Array.from(selectedItems);
            console.log('Delete folders:', selectedIds);
          }}
        />
      )}

      {/* Modals */}
      <FolderCreateModal
        visible={showCreateModal}
        onClose={onCloseCreateModal}
        onSuccess={(folder) => {
          onCreateFolderSuccess(folder);
          onCloseCreateModal();
        }}
      />

      {selectedFolder && (
        <>
          <FolderRenameModal
            visible={showRenameModal}
            onClose={onCloseRenameModal}
            folder={selectedFolder}
            onSuccess={(updatedFolder) => {
              onRenameFolderSuccess(updatedFolder);
              onCloseRenameModal();
            }}
          />

          <FolderDeleteConfirmDialog
            visible={showDeleteModal}
            onClose={onCloseDeleteModal}
            folder={selectedFolder}
            imageCount={selectedFolder.imageCount}
            onConfirm={onDeleteFolder}
            isLoading={isDeleting}
          />

          <FolderMoveModal
            visible={showMoveModal}
            onClose={onCloseMoveModal}
            folder={selectedFolder}
            onSuccess={() => {
              onCloseMoveModal();
            }}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  headerTitle: {
    ...typography.h1,
    color: colors.text,
  },
  createButtonHeader: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: 8,
  },
  createButtonHeaderText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  headerSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  list: {
    padding: spacing.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  createButton: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: 8,
  },
  createButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: '600',
  },
  errorContainer: {
    padding: spacing.lg,
    backgroundColor: colors.error + '15',
    margin: spacing.md,
    borderRadius: 8,
  },
  errorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
  },
});

export default FoldersScreen;

