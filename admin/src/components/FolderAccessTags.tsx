import React from 'react';
import { Box, Chip } from '@mui/material';
import { Folder, FolderTreeNode } from '../types/folder.types';

export interface FolderAccessTagsProps {
  folder: Folder | FolderTreeNode | Partial<Folder>;
  size?: 'small' | 'medium';
}

const FolderAccessTags: React.FC<FolderAccessTagsProps> = ({
  folder,
  size = 'small',
}) => {
  // Primary visibility tag
  const getVisibilityTag = () => {
    // Ensure we read visibility correctly - handle both string and undefined
    const visibility = (folder.visibility || 'public').toLowerCase();
    switch (visibility) {
      case 'public':
        return { label: 'Public', color: 'success' as const, icon: '🌍' };
      case 'premium':
        return { label: 'Premium Only', color: 'warning' as const, icon: '⭐' };
      case 'hidden':
        return { label: 'Hidden', color: 'info' as const, icon: '👁️' };
      case 'restricted':
        return { label: 'Restricted', color: 'error' as const, icon: '🔒' };
      default:
        return { label: 'Public', color: 'success' as const, icon: '🌍' };
    }
  };

  // User tier tags (compact - no "Users" text)
  const getTierTags = () => {
    const tags: Array<{ label: string; color: 'default' | 'secondary' }> = [];
    
    if (folder.allowedUserTiers?.includes('free')) {
      tags.push({ label: 'Free', color: 'default' });
    }
    
    if (folder.allowedUserTiers?.includes('premium')) {
      tags.push({ label: 'Premium', color: 'secondary' });
    }
    
    return tags;
  };

  const visibilityTag = getVisibilityTag();
  const tierTags = getTierTags();

  // Don't render if folder doesn't have visibility (search results might not have it)
  if (!folder.visibility && !folder.allowedUserTiers) {
    return null;
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 0.4,
        alignItems: 'center',
        lineHeight: 1.2,
      }}
    >
      {/* Primary visibility tag */}
      <Chip
        label={`${visibilityTag.icon} ${visibilityTag.label}`}
        color={visibilityTag.color}
        size={size}
        sx={{
          fontWeight: 600,
          fontSize: size === 'small' ? '0.65rem' : '0.7rem',
          height: size === 'small' ? '20px' : '24px',
          '& .MuiChip-label': {
            px: 0.75,
            py: 0,
          },
        }}
      />
      
      {/* Secondary tier tags */}
      {tierTags.map((tag) => (
        <Chip
          key={tag.label}
          label={tag.label}
          color={tag.color}
          size={size}
          variant="outlined"
          sx={{
            fontSize: size === 'small' ? '0.6rem' : '0.65rem',
            height: size === 'small' ? '20px' : '24px',
            opacity: 0.85,
            '& .MuiChip-label': {
              px: 0.75,
              py: 0,
            },
          }}
        />
      ))}
    </Box>
  );
};

export default FolderAccessTags;
