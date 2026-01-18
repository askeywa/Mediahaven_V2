import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  Chip,
  CircularProgress,
  Tabs,
  Tab,
  IconButton,
  InputAdornment,
} from '@mui/material';
import {
  Folder,
  Image,
  VideoFile,
  Label,
  Search as SearchIcon,
  Clear,
  ArrowForward,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { searchService, SearchResult } from '../services/search.service';
import { useNavigate } from 'react-router-dom';
import FolderAccessTags from './FolderAccessTags';

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  onSelectFolder?: (folderId: string) => void;
  onSelectMedia?: (mediaId: string) => void;
}

const SearchDialog: React.FC<SearchDialogProps> = ({
  open,
  onClose,
  onSelectFolder,
  onSelectMedia,
}) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Search query
  const { data: searchResults, isLoading } = useQuery<SearchResult>({
    queryKey: ['search', debouncedQuery],
    queryFn: () => searchService.search({ query: debouncedQuery }),
    enabled: debouncedQuery.trim().length > 0 && open,
  });

  const handleClose = () => {
    setSearchQuery('');
    setDebouncedQuery('');
    setActiveTab(0);
    onClose();
  };

  const handleFolderClick = (folderId: string) => {
    if (onSelectFolder) {
      onSelectFolder(folderId);
    }
    handleClose();
  };

  const handleMediaClick = (mediaId: string, folderId?: string) => {
    if (onSelectMedia) {
      onSelectMedia(mediaId);
    } else if (folderId) {
      // Navigate to folder and select media
      navigate(`/explorer?folder=${folderId}&media=${mediaId}`);
    }
    handleClose();
  };

  const handleTagClick = (tagName: string) => {
    // Navigate to media management with tag filter
    navigate(`/media?tag=${encodeURIComponent(tagName)}`);
    handleClose();
  };

  const renderFolders = () => {
    if (!searchResults?.folders.length) return null;

    return (
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          Folders ({searchResults.folders.length})
        </Typography>
        <List>
          {searchResults.folders.map((folder) => (
            <ListItem
              key={folder.id}
              button
              onClick={() => handleFolderClick(folder.id)}
              sx={{
                borderRadius: 1,
                mb: 0.5,
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <ListItemIcon>
                <Folder color="primary" />
              </ListItemIcon>
              <ListItemText
                primary={folder.name}
                secondaryTypographyProps={{ component: 'div' }}
                secondary={
                  <Box component="div" sx={{ mt: 0.5 }}>
                    <Box sx={{ display: 'flex', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                      {folder.description && (
                        <Typography variant="caption" color="text.secondary">
                          {folder.description}
                        </Typography>
                      )}
                      <Chip label={`${folder.mediaCount} items`} size="small" variant="outlined" />
                      {folder.subfolderCount > 0 && (
                        <Chip label={`${folder.subfolderCount} folders`} size="small" variant="outlined" />
                      )}
                    </Box>
                    <FolderAccessTags folder={folder} size="small" />
                  </Box>
                }
              />
              <ArrowForward fontSize="small" color="action" />
            </ListItem>
          ))}
        </List>
      </Box>
    );
  };

  const renderMedia = () => {
    if (!searchResults?.media.length) return null;

    return (
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          Media ({searchResults.media.length})
        </Typography>
        <List>
          {searchResults.media.map((item) => (
            <ListItem
              key={item.id}
              button
              onClick={() => handleMediaClick(item.id, item.folderId)}
              sx={{
                borderRadius: 1,
                mb: 0.5,
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <ListItemIcon>
                {item.type === 'image' ? (
                  <Image color="primary" />
                ) : (
                  <VideoFile color="secondary" />
                )}
              </ListItemIcon>
              <ListItemText
                primary={item.title}
                secondary={
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 0.5 }}>
                    {item.originalFilename && (
                      <Typography variant="caption" color="text.secondary">
                        {item.originalFilename}
                      </Typography>
                    )}
                    {item.description && (
                      <Typography variant="caption" color="text.secondary">
                        {item.description}
                      </Typography>
                    )}
                    {item.folderName && (
                      <Chip
                        label={`In: ${item.folderName}`}
                        size="small"
                        variant="outlined"
                        sx={{ width: 'fit-content' }}
                      />
                    )}
                    {item.tags.length > 0 && (
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                        {item.tags.slice(0, 3).map((tag) => (
                          <Chip key={tag} label={tag} size="small" />
                        ))}
                        {item.tags.length > 3 && (
                          <Chip label={`+${item.tags.length - 3}`} size="small" variant="outlined" />
                        )}
                      </Box>
                    )}
                  </Box>
                }
              />
              <ArrowForward fontSize="small" color="action" />
            </ListItem>
          ))}
        </List>
      </Box>
    );
  };

  const renderTags = () => {
    if (!searchResults?.tags.length) return null;

    return (
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          Tags ({searchResults.tags.length})
        </Typography>
        <List>
          {searchResults.tags.map((tag) => (
            <ListItem
              key={tag.id}
              button
              onClick={() => handleTagClick(tag.name)}
              sx={{
                borderRadius: 1,
                mb: 0.5,
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <ListItemIcon>
                <Label color="primary" />
              </ListItemIcon>
              <ListItemText
                primary={tag.name}
                secondary={`${tag.mediaCount} media items`}
              />
              <ArrowForward fontSize="small" color="action" />
            </ListItem>
          ))}
        </List>
      </Box>
    );
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      );
    }

    if (!debouncedQuery.trim()) {
      return (
        <Box sx={{ textAlign: 'center', p: 4 }}>
          <SearchIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="body1" color="text.secondary">
            Start typing to search folders, files, tags, and metadata
          </Typography>
        </Box>
      );
    }

    if (!searchResults || searchResults.total === 0) {
      return (
        <Box sx={{ textAlign: 'center', p: 4 }}>
          <Typography variant="body1" color="text.secondary">
            No results found for "{debouncedQuery}"
          </Typography>
        </Box>
      );
    }

    const tabs = [
      { label: 'All', count: searchResults.total },
      { label: 'Folders', count: searchResults.folders.length },
      { label: 'Media', count: searchResults.media.length },
      { label: 'Tags', count: searchResults.tags.length },
    ];

    return (
      <Box>
        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          {tabs.map((tab, index) => (
            <Tab
              key={index}
              label={`${tab.label} (${tab.count})`}
              disabled={tab.count === 0}
            />
          ))}
        </Tabs>

        <Box sx={{ maxHeight: '60vh', overflow: 'auto' }}>
          {activeTab === 0 && (
            <Box>
              {renderFolders()}
              {searchResults.folders.length > 0 && searchResults.media.length > 0 && (
                <Divider sx={{ my: 2 }} />
              )}
              {renderMedia()}
              {(searchResults.folders.length > 0 || searchResults.media.length > 0) &&
                searchResults.tags.length > 0 && <Divider sx={{ my: 2 }} />}
              {renderTags()}
            </Box>
          )}
          {activeTab === 1 && renderFolders()}
          {activeTab === 2 && renderMedia()}
          {activeTab === 3 && renderTags()}
        </Box>
      </Box>
    );
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          maxHeight: '80vh',
        },
      }}
    >
      <DialogTitle>
        <TextField
          fullWidth
          autoFocus
          placeholder="Search folders, files, tags, and metadata..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
            endAdornment: searchQuery && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setSearchQuery('')}>
                  <Clear />
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
      </DialogTitle>
      <DialogContent>{renderContent()}</DialogContent>
    </Dialog>
  );
};

export default SearchDialog;

