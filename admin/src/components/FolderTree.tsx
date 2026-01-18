import React, { useState } from 'react';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  Collapse,
  IconButton,
  Typography,
  Tooltip,
} from '@mui/material';
import {
  Folder as FolderIcon,
  FolderOpen as FolderOpenIcon,
  ExpandMore,
  ChevronRight,
  Add,
  MoreVert,
} from '@mui/icons-material';
import { FolderTreeNode } from '../types/folder.types';
import FolderAccessTags from './FolderAccessTags';

interface FolderTreeProps {
  folders: FolderTreeNode[];
  selectedFolderId?: string;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: (parentId?: string) => void;
  onContextMenu?: (folderId: string, event: React.MouseEvent) => void;
}

interface FolderItemProps {
  folder: FolderTreeNode;
  level: number;
  selectedFolderId?: string;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: (parentId?: string) => void;
  onContextMenu?: (folderId: string, event: React.MouseEvent) => void;
}

const FolderItem: React.FC<FolderItemProps> = ({
  folder,
  level,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onContextMenu,
}) => {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = folder.children && folder.children.length > 0;
  const isSelected = selectedFolderId === folder.id;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasChildren) {
      setExpanded(!expanded);
    }
  };

  const handleSelect = () => {
    onSelectFolder(folder.id);
    if (hasChildren && !expanded) {
      setExpanded(true);
    }
  };

  const handleCreateSubfolder = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCreateFolder(folder.id);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Automatically select the folder when clicking the three-dot menu
    if (!isSelected) {
      onSelectFolder(folder.id);
      // Expand folder if it has children
      if (hasChildren && !expanded) {
        setExpanded(true);
      }
    }
    
    // Use the actual button element (e.currentTarget) as anchor
    // This ensures the menu opens right under the three-dot button
    const buttonElement = e.currentTarget as HTMLElement;
    
    // Small delay to ensure selection state is updated before opening menu
    // This ensures the context menu has the correct selected folder context
    setTimeout(() => {
      if (onContextMenu) {
        // Pass the button element directly in the event
        // Create a new event-like object with the button as currentTarget
        const syntheticEvent = Object.assign(e, {
          currentTarget: buttonElement,
        });
        onContextMenu(folder.id, syntheticEvent as React.MouseEvent);
      }
    }, 0);
  };

  return (
    <>
      <ListItem
        disablePadding
        onContextMenu={handleContextMenu}
        sx={{
          pl: level * 2,
          bgcolor: isSelected ? 'action.selected' : 'transparent',
          '&:hover': {
            bgcolor: 'action.hover',
          },
        }}
      >
        <ListItemButton 
          onClick={handleSelect} 
          selected={isSelected}
          sx={{
            py: 1,
            px: 1.5,
            minHeight: 'auto',
            '&.Mui-selected': {
              bgcolor: 'primary.light',
              color: 'primary.contrastText',
              '&:hover': {
                bgcolor: 'primary.main',
              },
            },
          }}
        >
          {/* Expand/Collapse Icon */}
          <ListItemIcon sx={{ minWidth: 28, mr: 0.5 }}>
            {hasChildren ? (
              <IconButton
                size="small"
                onClick={handleToggle}
                sx={{ p: 0.25, width: 20, height: 20 }}
              >
                {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
              </IconButton>
            ) : (
              <Box sx={{ width: 20 }} />
            )}
          </ListItemIcon>
          
          {/* Folder Icon */}
          <ListItemIcon sx={{ minWidth: 32, mr: 1, alignSelf: 'center' }}>
            {expanded ? (
              <FolderOpenIcon 
                sx={{ 
                  color: folder.color || 'primary.main',
                  fontSize: 24,
                }} 
              />
            ) : (
              <FolderIcon 
                sx={{ 
                  color: folder.color || 'primary.main',
                  fontSize: 24,
                }} 
              />
            )}
          </ListItemIcon>
          
          {/* Folder Info - Two Row Layout */}
          <Box sx={{ flex: 1, minWidth: 0, py: 0.5 }}>
            {/* Row 1: Folder Name + Item Count */}
            <Box 
              sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 0.75,
                mb: 0.25,
                minHeight: 20,
              }}
            >
              <Typography 
                variant="body2" 
                sx={{ 
                  fontWeight: 500,
                  fontSize: '0.875rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1,
                }}
              >
                {folder.name}
              </Typography>
              {folder.mediaCount !== undefined && folder.mediaCount > 0 && (
                <>
                  <Typography 
                    component="span" 
                    sx={{ 
                      color: 'text.secondary',
                      fontSize: '0.75rem',
                      mx: 0.25,
                    }}
                  >
                    ·
                  </Typography>
                  <Typography 
                    variant="caption" 
                    color="text.secondary" 
                    sx={{ 
                      fontSize: '0.75rem',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {folder.mediaCount} {folder.mediaCount === 1 ? 'item' : 'items'}
                  </Typography>
                </>
              )}
            </Box>
            
            {/* Row 2: Tags */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minHeight: 20 }}>
              {folder.isArchived && (
                <Typography 
                  variant="caption" 
                  color="warning.main" 
                  sx={{ 
                    fontSize: '0.65rem',
                    mr: 0.5,
                  }}
                >
                  Archived
                </Typography>
              )}
              <FolderAccessTags folder={folder} size="small" />
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <Tooltip title="Create Subfolder">
              <IconButton
                size="small"
                onClick={handleCreateSubfolder}
                sx={{ opacity: 0.7 }}
              >
                <Add fontSize="small" />
              </IconButton>
            </Tooltip>
            <IconButton
              size="small"
              onClick={handleContextMenu}
              sx={{ opacity: 0.7 }}
            >
              <MoreVert fontSize="small" />
            </IconButton>
          </Box>
        </ListItemButton>
      </ListItem>
      {hasChildren && (
        <Collapse in={expanded} timeout="auto" unmountOnExit>
          <List component="div" disablePadding>
            {folder.children.map((child) => (
              <FolderItem
                key={child.id}
                folder={child}
                level={level + 1}
                selectedFolderId={selectedFolderId}
                onSelectFolder={onSelectFolder}
                onCreateFolder={onCreateFolder}
                onContextMenu={onContextMenu}
              />
            ))}
          </List>
        </Collapse>
      )}
    </>
  );
};

const FolderTree: React.FC<FolderTreeProps> = ({
  folders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onContextMenu,
}) => {
  return (
    <Box sx={{ width: '100%', maxWidth: 360, bgcolor: 'background.paper' }}>
      <List component="nav" dense>
        {folders.map((folder) => (
          <FolderItem
            key={folder.id}
            folder={folder}
            level={0}
            selectedFolderId={selectedFolderId}
            onSelectFolder={onSelectFolder}
            onCreateFolder={onCreateFolder}
            onContextMenu={onContextMenu}
          />
        ))}
      </List>
    </Box>
  );
};

export default FolderTree;

