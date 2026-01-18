import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Typography,
  Paper,
  Divider,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  IconButton,
  Tooltip,
  Snackbar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  CircularProgress,
} from '@mui/material';
import {
  CreateNewFolder,
  CloudUpload,
  Refresh,
  Archive,
  Analytics as AnalyticsIcon,
  Delete,
  Edit,
  Share,
  ArrowForward as ArrowForwardIcon,
  Info,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import FolderTree from '../components/FolderTree';
import MediaGrid from '../components/MediaGrid';
import BulkUploadDialog from '../components/BulkUploadDialog';
import FolderPropertiesDialog from '../components/FolderPropertiesDialog';
import BulkRenameDialog from '../components/BulkRenameDialog';
import ShareLinkDialog from '../components/ShareLinkDialog';
import AnalyticsPanel from '../components/AnalyticsPanel';
import ContextMenu, { ContextMenuOption } from '../components/ContextMenu';
import { folderService } from '../services/folder.service';
import { mediaService } from '../services/media.service';
import {
  FolderTreeNode,
  Folder,
  MediaContent,
  CreateFolderDTO,
} from '../types/folder.types';

const FileExplorer: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{
    anchorEl: HTMLElement;
    type: 'folder' | 'media';
    id: string;
  } | null>(null);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [showProperties, setShowProperties] = useState(false);
  const [showBulkRename, setShowBulkRename] = useState(false);
  const [showShareLink, setShowShareLink] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [renameMediaId, setRenameMediaId] = useState<string | null>(null);
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [sortField, setSortField] = useState('created_at');
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>('DESC');
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  // Fetch folder tree
  const { data: folderTree = [], refetch: refetchFolders } = useQuery<FolderTreeNode[]>({
    queryKey: ['folderTree'],
    queryFn: folderService.getFolderTree,
  });

  // Fetch selected folder details
  const { data: currentFolder } = useQuery<Folder>({
    queryKey: ['folder', selectedFolderId],
    queryFn: () => folderService.getFolderById(selectedFolderId!),
    enabled: !!selectedFolderId,
  });

  // Fetch media in selected folder
  const { data: mediaList = [], refetch: refetchMedia } = useQuery<MediaContent[]>({
    queryKey: ['folderMedia', selectedFolderId, sortField, sortDirection],
    queryFn: () =>
      folderService.getFolderMedia(selectedFolderId!, sortField, sortDirection),
    enabled: !!selectedFolderId && selectedFolderId !== 'null',
  });

  // Create folder mutation
  const createFolderMutation = useMutation({
    mutationFn: (data: CreateFolderDTO) => folderService.createFolder(data),
    onSuccess: async (newFolder) => {
      // Invalidate and refetch queries with await to prevent race conditions
      await queryClient.invalidateQueries({ queryKey: ['folderTree'] });
      await queryClient.refetchQueries({ queryKey: ['folderTree'], exact: true });
      
      setShowCreateFolder(false);
      setNewFolderParentId(null);
      
      // Auto-select new folder if it's a child of the currently selected folder
      if (newFolder?.parentId === selectedFolderId) {
        setSelectedFolderId(newFolder.id);
      }
      
      showSnackbar('Folder created successfully', 'success');
    },
    onError: (error: any) => {
      const errorMessage = error?.response?.data?.error || error?.message || 'Failed to create folder';
      showSnackbar(errorMessage, 'error');
    },
  });

  // Delete folder mutation
  const deleteFolderMutation = useMutation({
    mutationFn: (folderId: string) => folderService.deleteFolder(folderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folderTree'] });
      if (selectedFolderId) {
        setSelectedFolderId(null);
      }
      showSnackbar('Folder deleted successfully', 'success');
    },
    onError: () => {
      showSnackbar('Failed to delete folder', 'error');
    },
  });

  // Archive folder mutation
  const archiveFolderMutation = useMutation({
    mutationFn: (folderId: string) => folderService.archiveFolder(folderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folderTree'] });
      queryClient.invalidateQueries({ queryKey: ['folder', selectedFolderId] });
      showSnackbar('Folder archived successfully', 'success');
    },
    onError: () => {
      showSnackbar('Failed to archive folder', 'error');
    },
  });

  // Delete media mutation
  const deleteMediaMutation = useMutation({
    mutationFn: (mediaIds: string[]) => mediaService.deleteMultipleMedia(mediaIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folderMedia', selectedFolderId] });
      setSelectedMedia(new Set());
      showSnackbar('Media deleted successfully', 'success');
    },
    onError: (error: any) => {
      showSnackbar(error.message || 'Failed to delete media', 'error');
    },
  });

  // Update media mutation (for rename)
  const updateMediaMutation = useMutation({
    mutationFn: ({ mediaId, data }: { mediaId: string; data: { title?: string; description?: string } }) =>
      mediaService.updateMedia(mediaId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folderMedia', selectedFolderId] });
      setShowRenameDialog(false);
      setRenameMediaId(null);
      showSnackbar('Media renamed successfully', 'success');
    },
    onError: (error: any) => {
      showSnackbar(error.message || 'Failed to rename media', 'error');
    },
  });

  const showSnackbar = (message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  };

  const handleSelectFolder = (folderId: string) => {
    setSelectedFolderId(folderId);
    setSelectedMedia(new Set());
  };

  const handleSelectMedia = (mediaId: string, selected: boolean) => {
    setSelectedMedia((prev) => {
      const newSet = new Set(prev);
      if (selected) {
        newSet.add(mediaId);
      } else {
        newSet.delete(mediaId);
      }
      return newSet;
    });
  };

  const handleSelectAll = (selected: boolean) => {
    if (selected) {
      setSelectedMedia(new Set(mediaList.map((m) => m.id)));
    } else {
      setSelectedMedia(new Set());
    }
  };

  const handleCreateFolder = (parentId?: string) => {
    setNewFolderParentId(parentId || null);
    setShowCreateFolder(true);
  };

  const handleFolderContextMenu = (folderId: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    
    // Automatically select the folder if not already selected
    if (selectedFolderId !== folderId) {
      setSelectedFolderId(folderId);
      // Clear media selection when switching folders
      setSelectedMedia(new Set());
    }
    
    // Use currentTarget (the IconButton) as anchor element
    // This ensures the menu opens right under the three-dot button
    const target = event.currentTarget as HTMLElement;
    
    // Small delay to ensure selection state is updated before opening menu
    setTimeout(() => {
      setContextMenu({
        anchorEl: target,
        type: 'folder',
        id: folderId,
      });
    }, 0);
  };

  const handleMediaContextMenu = (media: MediaContent, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    // Use currentTarget to ensure we get the correct element
    const target = event.currentTarget as HTMLElement;
    setContextMenu({
      anchorEl: target,
      type: 'media',
      id: media.id,
    });
  };

  const getFolderContextMenuOptions = (folderId?: string): ContextMenuOption[] => {
    // Use provided folderId or fallback to selectedFolderId
    const targetFolderId = folderId || selectedFolderId;
    if (!targetFolderId) return [];

    return [
      {
        label: 'Rename',
        icon: <Edit />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          setShowProperties(true);
        },
        shortcut: 'F2',
      },
      {
        label: 'Create Subfolder',
        icon: <CreateNewFolder />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          handleCreateFolder(targetFolderId);
        },
        shortcut: 'Ctrl+Shift+N',
      },
      {
        label: 'Move To...',
        icon: <ArrowForwardIcon />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          // TODO: Implement move dialog
          showSnackbar('Move feature coming soon', 'success');
        },
        shortcut: 'Ctrl+M',
      },
      { divider: true },
      {
        label: 'Properties',
        icon: <Info />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          setShowProperties(true);
        },
        shortcut: 'Alt+Enter',
      },
      {
        label: 'Analytics',
        icon: <AnalyticsIcon />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          setShowAnalytics(true);
        },
      },
      { divider: true },
      {
        label: 'Share',
        icon: <Share />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          setShowShareLink(true);
        },
      },
      {
        label: 'Archive',
        icon: <Archive />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          archiveFolderMutation.mutate(targetFolderId);
        },
        shortcut: 'Ctrl+Shift+A',
      },
      { divider: true },
      {
        label: 'Delete',
        icon: <Delete />,
        action: () => {
          setSelectedFolderId(targetFolderId);
          if (window.confirm('Are you sure you want to delete this folder?')) {
            deleteFolderMutation.mutate(targetFolderId);
          }
        },
        shortcut: 'Delete',
        danger: true,
      },
    ];
  };

  const handleBulkRename = async (mediaIds: string[], pattern: string, config: any) => {
    try {
      await folderService.bulkRenameMedia(mediaIds, pattern as any, config);
      showSnackbar(`Successfully renamed ${mediaIds.length} items`, 'success');
      refetchMedia();
    } catch (error: any) {
      showSnackbar(error.message || 'Failed to rename items', 'error');
    }
  };

  const handleDeleteMedia = (mediaIds: string[]) => {
    if (mediaIds.length === 0) return;
    
    const count = mediaIds.length;
    const message = count === 1
      ? 'Are you sure you want to delete this media item? This action cannot be undone.'
      : `Are you sure you want to delete ${count} media items? This action cannot be undone.`;
    
    if (window.confirm(message)) {
      deleteMediaMutation.mutate(mediaIds);
    }
  };

  const handleRenameMedia = (mediaId: string) => {
    const media = mediaList.find((m) => m.id === mediaId);
    if (media) {
      setRenameMediaId(mediaId);
      setShowRenameDialog(true);
    }
  };

  const handleRenameSubmit = (newTitle: string) => {
    if (!renameMediaId || !newTitle.trim()) return;
    updateMediaMutation.mutate({
      mediaId: renameMediaId,
      data: { title: newTitle.trim() },
    });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyboard = (e: KeyboardEvent) => {
      // Ctrl/Cmd + N: New folder
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        handleCreateFolder();
      }

      // Ctrl/Cmd + U: Upload
      if ((e.ctrlKey || e.metaKey) && e.key === 'u') {
        e.preventDefault();
        if (selectedFolderId) {
          setShowBulkUpload(true);
        }
      }

      // Delete: Delete selected
      if (e.key === 'Delete' && selectedMedia.size > 0) {
        e.preventDefault();
        handleDeleteMedia(Array.from(selectedMedia));
      }

      // Ctrl/Cmd + A: Select all
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        handleSelectAll(true);
      }
    };

    window.addEventListener('keydown', handleKeyboard);
    return () => window.removeEventListener('keydown', handleKeyboard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMedia, selectedFolderId]);

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 64px)' }}>
      {/* Left Sidebar - Folder Tree */}
      <Paper
        sx={{
          width: 300,
          minWidth: 300,
          height: '100%',
          overflow: 'auto',
          borderRadius: 0,
        }}
      >
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Folders</Typography>
            <Tooltip title="New Folder (Ctrl+N)">
              <IconButton size="small" onClick={() => handleCreateFolder()}>
                <CreateNewFolder />
              </IconButton>
            </Tooltip>
          </Box>
          <FolderTree
            folders={folderTree}
            selectedFolderId={selectedFolderId || undefined}
            onSelectFolder={handleSelectFolder}
            onCreateFolder={handleCreateFolder}
            onContextMenu={handleFolderContextMenu}
          />
        </Box>
      </Paper>

      <Divider orientation="vertical" flexItem />

      {/* Main Content Area */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Toolbar */}
        <Paper sx={{ p: 2, borderRadius: 0 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h6">
                {currentFolder?.name || 'Select a folder'}
              </Typography>
              {currentFolder && (
                <Typography variant="caption" color="text.secondary">
                  {currentFolder.mediaCount || 0} items
                </Typography>
              )}
            </Box>

            <Box sx={{ display: 'flex', gap: 1 }}>
              {selectedFolderId && (
                <>
                  <Tooltip title="Bulk Upload (Ctrl+U)">
                    <Button
                      variant="contained"
                      startIcon={<CloudUpload />}
                      onClick={() => setShowBulkUpload(true)}
                    >
                      Upload
                    </Button>
                  </Tooltip>
                  <Tooltip title="Properties">
                    <IconButton onClick={() => setShowProperties(true)}>
                      <Info />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Analytics">
                    <IconButton onClick={() => setShowAnalytics(true)}>
                      <AnalyticsIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Share">
                    <IconButton onClick={() => setShowShareLink(true)}>
                      <Share />
                    </IconButton>
                  </Tooltip>
                </>
              )}
              <Tooltip title="Refresh (F5)">
                <IconButton onClick={() => { refetchFolders(); refetchMedia(); }}>
                  <Refresh />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          {/* Sort Controls */}
          {selectedFolderId && mediaList.length > 0 && (
            <Box sx={{ display: 'flex', gap: 2, mt: 2, alignItems: 'center' }}>
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel>Sort By</InputLabel>
                <Select
                  value={sortField}
                  label="Sort By"
                  onChange={(e) => setSortField(e.target.value)}
                >
                  <MenuItem value="name">Name</MenuItem>
                  <MenuItem value="created_at">Date Added</MenuItem>
                  <MenuItem value="file_size">File Size</MenuItem>
                  <MenuItem value="exif_date">Date Taken (EXIF)</MenuItem>
                </Select>
              </FormControl>
              <Button
                size="small"
                onClick={() => setSortDirection(sortDirection === 'ASC' ? 'DESC' : 'ASC')}
              >
                {sortDirection === 'ASC' ? '⬆️ Ascending' : '⬇️ Descending'}
              </Button>
              {selectedMedia.size > 0 && (
                <>
                  <Divider orientation="vertical" flexItem />
                  <Typography variant="body2" color="text.secondary">
                    {selectedMedia.size} selected
                  </Typography>
                  <Button
                    size="small"
                    onClick={() => setShowBulkRename(true)}
                    disabled={selectedMedia.size === 0}
                    startIcon={<Edit />}
                  >
                    Rename
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    onClick={() => handleDeleteMedia(Array.from(selectedMedia))}
                    disabled={selectedMedia.size === 0 || deleteMediaMutation.isPending}
                    startIcon={<Delete />}
                  >
                    {deleteMediaMutation.isPending ? 'Deleting...' : 'Delete'}
                  </Button>
                </>
              )}
            </Box>
          )}
        </Paper>

        {/* Media Grid */}
        <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
          {selectedFolderId ? (
            <MediaGrid
              media={mediaList}
              selectedMedia={selectedMedia}
              onSelectMedia={handleSelectMedia}
              onSelectAll={handleSelectAll}
              onMediaClick={(media) => {
                // Clicking on media now toggles selection (handled in MediaGrid)
                // This is kept for backward compatibility but selection is handled in MediaGrid
                // TODO: Open media viewer
                console.log('Open media:', media);
              }}
              onContextMenu={handleMediaContextMenu}
            />
          ) : (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                color: 'text.secondary',
              }}
            >
              <CreateNewFolder sx={{ fontSize: 64, mb: 2, opacity: 0.5 }} />
              <Typography variant="h6">Select a folder to view its contents</Typography>
            </Box>
          )}
        </Box>
      </Box>

      {/* Dialogs */}
      <Dialog open={showCreateFolder} onClose={() => setShowCreateFolder(false)}>
        <DialogTitle>Create New Folder</DialogTitle>
        <DialogContent>
          <CreateFolderForm
            parentId={newFolderParentId}
            onClose={() => setShowCreateFolder(false)}
            onSuccess={async (data) => {
              await createFolderMutation.mutateAsync(data);
            }}
          />
        </DialogContent>
      </Dialog>

      {selectedFolderId && (
        <>
          <BulkUploadDialog
            open={showBulkUpload}
            folderId={selectedFolderId}
            onClose={() => setShowBulkUpload(false)}
            onSuccess={() => {
              refetchMedia();
              refetchFolders();
            }}
          />

          {currentFolder && (
            <FolderPropertiesDialog
              open={showProperties}
              folder={currentFolder}
              onClose={() => setShowProperties(false)}
              onSave={async () => {
                // Invalidate and refetch folder tree to get updated visibility
                await queryClient.invalidateQueries({ queryKey: ['folderTree'] });
                await queryClient.invalidateQueries({ queryKey: ['folder', selectedFolderId] });
                refetchFolders();
              }}
            />
          )}

          <BulkRenameDialog
            open={showBulkRename}
            items={mediaList.filter((m) => selectedMedia.has(m.id))}
            onClose={() => setShowBulkRename(false)}
            onRename={handleBulkRename}
          />

          <ShareLinkDialog
            open={showShareLink}
            folderId={selectedFolderId}
            onClose={() => setShowShareLink(false)}
            onSuccess={() => {
              showSnackbar('Share link created successfully', 'success');
            }}
          />

          <AnalyticsPanel
            open={showAnalytics}
            folderId={selectedFolderId}
            onClose={() => setShowAnalytics(false)}
          />

          {/* Single Media Rename Dialog */}
          <Dialog open={showRenameDialog} onClose={() => !updateMediaMutation.isPending && setShowRenameDialog(false)} maxWidth="sm" fullWidth>
            <DialogTitle>Rename Media</DialogTitle>
            <DialogContent>
              <TextField
                autoFocus
                margin="dense"
                label="New Title"
                fullWidth
                variant="outlined"
                id="rename-media-input"
                defaultValue={renameMediaId ? mediaList.find((m) => m.id === renameMediaId)?.title : ''}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !updateMediaMutation.isPending) {
                    const input = e.target as HTMLInputElement;
                    handleRenameSubmit(input.value);
                  }
                }}
                disabled={updateMediaMutation.isPending}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setShowRenameDialog(false)} disabled={updateMediaMutation.isPending}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  const input = document.getElementById('rename-media-input') as HTMLInputElement;
                  if (input && input.value.trim()) {
                    handleRenameSubmit(input.value.trim());
                  }
                }}
                variant="contained"
                disabled={updateMediaMutation.isPending}
              >
                {updateMediaMutation.isPending ? 'Renaming...' : 'Rename'}
              </Button>
            </DialogActions>
          </Dialog>
        </>
      )}

      {/* Context Menu */}
      <ContextMenu
        open={!!contextMenu}
        anchorEl={contextMenu?.anchorEl || null}
        options={
          contextMenu?.type === 'folder'
            ? getFolderContextMenuOptions(contextMenu.id)
            : contextMenu
            ? [
                {
                  label: 'Rename',
                  icon: <Edit />,
                  action: () => {
                    handleRenameMedia(contextMenu.id);
                    setContextMenu(null);
                  },
                  shortcut: 'F2',
                },
                {
                  label: 'Delete',
                  icon: <Delete />,
                  action: () => {
                    if (window.confirm('Are you sure you want to delete this media item? This action cannot be undone.')) {
                      handleDeleteMedia([contextMenu.id]);
                    }
                    setContextMenu(null);
                  },
                  danger: true,
                  shortcut: 'Delete',
                },
              ]
            : []
        }
        onClose={() => setContextMenu(null)}
      />

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert severity={snackbar.severity}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};

// Create Folder Form Component
interface CreateFolderFormProps {
  parentId: string | null;
  onClose: () => void;
  onSuccess: (data: CreateFolderDTO) => Promise<void>;
}

const CreateFolderForm: React.FC<CreateFolderFormProps> = ({ parentId, onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await onSuccess({
        name: name.trim(),
        description: description.trim() || undefined,
        parentId: parentId || undefined,
        visibility,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <DialogContent>
        <TextField
          autoFocus
          label="Folder Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          fullWidth
          required
          sx={{ mb: 2 }}
          onKeyPress={(e) => {
            if (e.key === 'Enter') {
              handleSubmit();
            }
          }}
        />
        <TextField
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          fullWidth
          multiline
          rows={3}
          sx={{ mb: 2 }}
        />
        <FormControl fullWidth>
          <InputLabel>Visibility</InputLabel>
          <Select value={visibility} label="Visibility" onChange={(e) => setVisibility(e.target.value)}>
            <MenuItem value="public">Public</MenuItem>
            <MenuItem value="premium">Premium Only</MenuItem>
            <MenuItem value="hidden">Hidden</MenuItem>
            <MenuItem value="restricted">Restricted</MenuItem>
          </Select>
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button 
          onClick={handleSubmit} 
          variant="contained" 
          disabled={!name.trim() || isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={16} /> : null}
        >
          {isSubmitting ? 'Creating...' : 'Create'}
        </Button>
      </DialogActions>
    </>
  );
};

export default FileExplorer;

