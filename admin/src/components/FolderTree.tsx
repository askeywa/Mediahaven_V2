import React, { useState } from 'react';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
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
        <ListItemButton onClick={handleSelect} selected={isSelected}>
          <ListItemIcon sx={{ minWidth: 32 }}>
            {hasChildren ? (
              <IconButton
                size="small"
                onClick={handleToggle}
                sx={{ p: 0.5 }}
              >
                {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
              </IconButton>
            ) : (
              <Box sx={{ width: 24 }} />
            )}
          </ListItemIcon>
          <ListItemIcon sx={{ minWidth: 32 }}>
            {expanded ? (
              <FolderOpenIcon sx={{ color: folder.color || 'primary.main' }} />
            ) : (
              <FolderIcon sx={{ color: folder.color || 'primary.main' }} />
            )}
          </ListItemIcon>
          <ListItemText
            primary={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2">{folder.name}</Typography>
                {folder.mediaCount !== undefined && (
                  <Typography variant="caption" color="text.secondary">
                    ({folder.mediaCount})
                  </Typography>
                )}
              </Box>
            }
            secondary={
              folder.isArchived ? (
                <Typography variant="caption" color="warning.main">
                  Archived
                </Typography>
              ) : folder.visibility === 'premium' ? (
                <Typography variant="caption" color="secondary.main">
                  Premium
                </Typography>
              ) : null
            }
          />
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

