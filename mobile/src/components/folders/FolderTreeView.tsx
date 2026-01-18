import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
} from 'react-native';
import { colors, spacing, typography } from '../../utils/theme';
import { FolderTree } from '../../types/folder.types';

interface FolderTreeViewProps {
  folders: FolderTree[];
  selectedFolderId?: string | null;
  onSelectFolder: (folder: FolderTree) => void;
  excludeFolderId?: string; // Prevent selecting this folder (for move operations)
  maxDepth?: number;
}

interface FolderItemProps {
  folder: FolderTree;
  level: number;
  isSelected: boolean;
  isExcluded: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
  isExpanded: boolean;
  maxDepth: number;
}

// Flattened tree item for efficient rendering
interface FlattenedTreeItem {
  folder: FolderTree;
  level: number;
  id: string;
}

/**
 * FolderTreeView Component
 * 
 * Expandable/collapsible tree view for folders
 * - Indentation for nesting
 * - Folder selection
 * - Supports up to 5 nesting levels
 */
const FolderItem: React.FC<FolderItemProps> = ({
  folder,
  level,
  isSelected,
  isExcluded,
  onSelect,
  onToggleExpand,
  isExpanded,
  maxDepth,
}) => {
  const hasChildren = folder.children && folder.children.length > 0;
  const canExpand = hasChildren && level < maxDepth;

  return (
    <View>
      <TouchableOpacity
        style={[
          styles.folderItem,
          { paddingLeft: spacing.md + level * spacing.lg },
          isSelected && styles.folderItemSelected,
          isExcluded && styles.folderItemExcluded,
        ]}
        onPress={onSelect}
        disabled={isExcluded}
      >
        <View style={styles.folderItemContent}>
          {canExpand && (
            <TouchableOpacity
              style={styles.expandButton}
              onPress={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
            >
              <Text style={styles.expandIcon}>
                {isExpanded ? '▼' : '▶'}
              </Text>
            </TouchableOpacity>
          )}
          {!canExpand && <View style={styles.expandPlaceholder} />}
          
          <View style={styles.folderInfo}>
            <Text
              style={[
                styles.folderName,
                isSelected && styles.folderNameSelected,
                isExcluded && styles.folderNameExcluded,
              ]}
              numberOfLines={1}
            >
              {folder.name}
            </Text>
            {folder.imageCount !== undefined && (
              <Text style={styles.folderCount}>
                {folder.imageCount} image{folder.imageCount !== 1 ? 's' : ''}
              </Text>
            )}
          </View>

          {isSelected && (
            <View style={styles.checkmark}>
              <Text style={styles.checkmarkText}>✓</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
};

const FolderTreeView: React.FC<FolderTreeViewProps> = ({
  folders,
  selectedFolderId,
  onSelectFolder,
  excludeFolderId,
  maxDepth = 5,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  // Debug logging
  useEffect(() => {
    if (__DEV__) {
      console.log('📁 FolderTreeView - Received folders:', {
        count: folders.length,
        folders: folders.map(f => ({ id: f.id, name: f.name, childrenCount: f.children?.length || 0 })),
      });
    }
  }, [folders]);

  // Reset expanded state when folders change (filter out invalid folder IDs)
  useEffect(() => {
    const validFolderIds = new Set<string>();
    const collectIds = (folderList: FolderTree[]) => {
      folderList.forEach((f) => {
        validFolderIds.add(f.id);
        if (f.children) {
          collectIds(f.children);
        }
      });
    };
    collectIds(folders);

    setExpandedFolders((prev) => {
      const filtered = new Set<string>();
      prev.forEach((id) => {
        if (validFolderIds.has(id)) {
          filtered.add(id);
        }
      });
      return filtered;
    });
  }, [folders]);

  const toggleExpand = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }, []);

  // Flatten the tree into a data array for efficient rendering
  const flattenedTree = useMemo((): FlattenedTreeItem[] => {
    const result: FlattenedTreeItem[] = [];
    const stack: Array<{ folder: FolderTree; level: number }> = [];

    // Initialize stack with root folders
    folders.forEach(folder => {
      stack.push({ folder, level: 0 });
    });

    // Process stack iteratively to avoid deep recursion
    while (stack.length > 0) {
      const { folder, level } = stack.pop()!;
      const isExpanded = expandedFolders.has(folder.id);

      // Add current folder
      result.push({
        folder,
        level,
        id: folder.id,
      });

      // Add children to stack if expanded and within depth limit
      if (isExpanded && folder.children && level < maxDepth) {
        // Add children in reverse order to maintain correct display order
        for (let i = folder.children.length - 1; i >= 0; i--) {
          stack.push({
            folder: folder.children[i],
            level: level + 1,
          });
        }
      }
    }

    return result;
  }, [folders, expandedFolders, maxDepth]);

  const renderTreeItem = useCallback(({ item }: { item: FlattenedTreeItem }) => {
    const { folder, level } = item;
    const isExpanded = expandedFolders.has(folder.id);
    const isSelected = selectedFolderId === folder.id;
    const isExcluded = excludeFolderId === folder.id;

    return (
      <FolderItem
        folder={folder}
        level={level}
        isSelected={isSelected}
        isExcluded={isExcluded}
        onSelect={() => !isExcluded && onSelectFolder(folder)}
        onToggleExpand={() => toggleExpand(folder.id)}
        isExpanded={isExpanded}
        maxDepth={maxDepth}
      />
    );
  }, [expandedFolders, selectedFolderId, excludeFolderId, onSelectFolder, toggleExpand, maxDepth]);

  if (folders.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📁</Text>
        <Text style={styles.emptyText}>No folders available</Text>
        <Text style={styles.emptySubtext}>Create a folder first to organize your images</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={flattenedTree}
        renderItem={renderTreeItem}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={true}
        initialNumToRender={20}
        maxToRenderPerBatch={10}
        windowSize={10}
        getItemLayout={(_, index) => ({
          length: 56, // Approximate item height
          offset: 56 * index,
          index,
        })}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  folderItem: {
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  folderItemSelected: {
    backgroundColor: colors.primary + '15',
  },
  folderItemExcluded: {
    opacity: 0.5,
  },
  folderItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expandButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.xs,
  },
  expandPlaceholder: {
    width: 24,
    marginRight: spacing.xs,
  },
  expandIcon: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  folderInfo: {
    flex: 1,
  },
  folderName: {
    ...typography.body,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  folderNameSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  folderNameExcluded: {
    color: colors.textSecondary,
  },
  folderCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  checkmarkText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyContainer: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

FolderTreeView.displayName = 'FolderTreeView';

export default FolderTreeView;

