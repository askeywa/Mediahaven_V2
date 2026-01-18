import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { colors, spacing, typography, borderRadius, shadows } from '../../utils/theme';
import { FolderTree } from '../../types/folder.types';
import { getThumbnailUrl } from '../../services/api/mediaService';
import ImagePlaceholder from '../media/ImagePlaceholder';

const FOLDER_ASPECT_RATIO = 0.75; // Height is 75% of width

interface FolderItemProps {
  folder: FolderTree;
  onPress: (folder: FolderTree) => void;
  onLongPress?: (folder: FolderTree) => void;
  isSelected?: boolean;
}

/**
 * FolderItem Component
 *
 * Display folder in grid/list view
 * - Folder thumbnail (first image)
 * - Folder name
 * - Image count
 * - Long-press support for context menu
 * - Tap to open folder
 */
const FolderItem: React.FC<FolderItemProps> = React.memo(({
  folder,
  onPress,
  onLongPress,
  isSelected = false,
}) => {
  const { width } = useWindowDimensions();
  const [imageError, setImageError] = useState(false);
  
  const FOLDER_WIDTH = (width - spacing.xl * 3) / 2; // 2 columns with spacing
  const FOLDER_HEIGHT = FOLDER_WIDTH * FOLDER_ASPECT_RATIO;
  
  // Reset imageError when folder thumbnail changes
  useEffect(() => {
    setImageError(false);
  }, [folder.thumbnailPath]);
  
  const thumbnailUrl = folder.thumbnailPath && !imageError
    ? getThumbnailUrl(folder.thumbnailPath)
    : null;
  
  // Debug logging
  useEffect(() => {
    if (__DEV__) {
      console.log('📁 FolderItem render:', {
        folderId: folder.id,
        folderName: folder.name,
        thumbnailPath: folder.thumbnailPath || 'null',
        hasThumbnailUrl: !!thumbnailUrl,
        imageCount: folder.imageCount,
      });
    }
  }, [folder.id, folder.thumbnailPath, thumbnailUrl, folder.imageCount]);

  return (
    <TouchableOpacity
      style={[
        {
          width: FOLDER_WIDTH,
        },
        styles.container,
        isSelected && styles.containerSelected,
      ]}
      onPress={() => onPress(folder)}
      onLongPress={() => onLongPress?.(folder)}
      activeOpacity={0.7}
    >
      <View style={[styles.imageContainer, { height: FOLDER_HEIGHT }]}>
        {thumbnailUrl ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.image}
            resizeMode="cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <ImagePlaceholder width={FOLDER_WIDTH} height={FOLDER_HEIGHT} />
        )}
        
        {/* Folder icon overlay for empty folders */}
        {!thumbnailUrl && (
          <View style={styles.folderIconOverlay}>
            <Text style={styles.folderIcon}>📁</Text>
          </View>
        )}

        {/* Selection indicator */}
        {isSelected && (
          <View style={styles.selectedIndicator}>
            <View style={styles.checkmark}>
              <Text style={styles.checkmarkText}>✓</Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {folder.name}
        </Text>
        <Text style={styles.count}>
          {folder.imageCount !== undefined
            ? `${folder.imageCount} image${folder.imageCount !== 1 ? 's' : ''}`
            : '0 images'}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  containerSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  imageContainer: {
    width: '100%',
    position: 'relative',
    backgroundColor: colors.border,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  folderIconOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.border,
  },
  folderIcon: {
    fontSize: 48,
  },
  selectedIndicator: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmarkText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  info: {
    padding: spacing.sm,
  },
  name: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  count: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

FolderItem.displayName = 'FolderItem';

export default FolderItem;

