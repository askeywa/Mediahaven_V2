import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControlLabel,
  Checkbox,
  Chip,
  CircularProgress,
  Alert,
  Pagination,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Collapse,
  Grid,
} from '@mui/material';
import {
  Add,
  Delete,
  Edit,
  FilterList,
  Clear,
} from '@mui/icons-material';
import { mediaService } from '../services/media.service';
import { MediaContent } from '../types';
import ThumbnailImage from '../components/ThumbnailImage';

const MediaManagement: React.FC = () => {
  const [media, setMedia] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadType, setUploadType] = useState<'image' | 'video'>('image');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadPremium, setUploadPremium] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingMedia, setEditingMedia] = useState<MediaContent | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPremium, setEditPremium] = useState(false);
  
  // Advanced filtering
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'image' | 'video'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'processing' | 'completed' | 'failed'>('all');
  const [filterPremium, setFilterPremium] = useState<'all' | 'yes' | 'no'>('all');
  const [filterSearch, setFilterSearch] = useState('');
  const [minViews, setMinViews] = useState('');
  const [maxViews, setMaxViews] = useState('');
  const [minLikes, setMinLikes] = useState('');
  const [maxLikes, setMaxLikes] = useState('');
  
  // Bulk operations
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);

  useEffect(() => {
    loadMedia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterType, filterStatus, filterPremium, filterSearch]);

  const loadMedia = async () => {
    try {
      setLoading(true);
      const params: any = { page, limit: 20 };
      
      if (filterType !== 'all') {
        params.type = filterType;
      }
      
      if (filterSearch) {
        params.search = filterSearch;
      }
      
      const response = await mediaService.getAll(params);
      if (response.success) {
        let filteredMedia = response.data.media;
        
        // Client-side filtering for status and premium
        if (filterStatus !== 'all') {
          filteredMedia = filteredMedia.filter(m => m.processingStatus === filterStatus);
        }
        
        if (filterPremium !== 'all') {
          filteredMedia = filteredMedia.filter(m => 
            filterPremium === 'yes' ? m.isPremium : !m.isPremium
          );
        }
        
        // Filter by views
        if (minViews) {
          filteredMedia = filteredMedia.filter(m => m.viewCount >= parseInt(minViews));
        }
        if (maxViews) {
          filteredMedia = filteredMedia.filter(m => m.viewCount <= parseInt(maxViews));
        }
        
        // Filter by likes
        if (minLikes) {
          filteredMedia = filteredMedia.filter(m => m.likeCount >= parseInt(minLikes));
        }
        if (maxLikes) {
          filteredMedia = filteredMedia.filter(m => m.likeCount <= parseInt(maxLikes));
        }
        
        setMedia(filteredMedia);
        // Calculate total pages from total count
        const totalPages = Math.ceil(response.data.total / (params?.limit || 20));
        setTotalPages(totalPages);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load media');
    } finally {
      setLoading(false);
    }
  };
  
  const handleClearFilters = () => {
    setFilterType('all');
    setFilterStatus('all');
    setFilterPremium('all');
    setFilterSearch('');
    setMinViews('');
    setMaxViews('');
    setMinLikes('');
    setMaxLikes('');
    setPage(1);
  };
  
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedItems(media.map(m => m.id));
      setSelectAll(true);
    } else {
      setSelectedItems([]);
      setSelectAll(false);
    }
  };
  
  const handleSelectItem = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedItems([...selectedItems, id]);
    } else {
      setSelectedItems(selectedItems.filter(item => item !== id));
      setSelectAll(false);
    }
  };
  
  const handleBulkDelete = async () => {
    if (selectedItems.length === 0) return;
    
    if (!window.confirm(`Are you sure you want to delete ${selectedItems.length} item(s)?`)) {
      return;
    }
    
    try {
      await Promise.all(selectedItems.map(id => mediaService.deleteMedia(id)));
      setSelectedItems([]);
      setSelectAll(false);
      loadMedia();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Bulk delete failed');
    }
  };
  
  const handleExportCSV = () => {
    const headers = ['Title', 'Type', 'Status', 'Views', 'Likes', 'Premium', 'Created At'];
    const rows = media.map(item => [
      item.title,
      item.type,
      item.processingStatus,
      item.viewCount,
      item.likeCount,
      item.isPremium ? 'Yes' : 'No',
      new Date(item.createdAt).toLocaleDateString(),
    ]);
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `media-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleUpload = async () => {
    if (!uploadFile || !uploadTitle) {
      setError('Please select a file and enter a title');
      return;
    }

    try {
      setUploading(true);
      setError('');

      const params = {
        title: uploadTitle,
        ...(uploadDescription && { description: uploadDescription }),
        isPremium: uploadPremium,
      };

      if (uploadType === 'image') {
        await mediaService.uploadImage(uploadFile!, params);
      } else {
        await mediaService.uploadVideo(uploadFile!, params);
      }

      setUploadDialogOpen(false);
      setUploadFile(null);
      setUploadTitle('');
      setUploadDescription('');
      setUploadPremium(false);
      loadMedia();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = (item: MediaContent) => {
    setEditingMedia(item);
    setEditTitle(item.title);
    setEditDescription(item.description || '');
    setEditPremium(item.isPremium);
    setEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingMedia || !editTitle) {
      setError('Title is required');
      return;
    }

    try {
      setError('');
      await mediaService.updateMedia(editingMedia.id, {
        title: editTitle,
        description: editDescription,
        isPremium: editPremium,
      });
      setEditDialogOpen(false);
      setEditingMedia(null);
      loadMedia();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Update failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this media?')) {
      return;
    }

    try {
      await mediaService.deleteMedia(id);
      loadMedia();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Delete failed');
    }
  };

  const getMediaUrl = (path: string | undefined | null): string | null => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    
    // Get base URL (without /api/v1)
    const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    const baseUrl = apiUrl.replace('/api/v1', '').replace(/\/$/, '');
    
    // Backend returns relative paths like "images/thumbnails/thumb_xxx.jpg"
    // They are served via /uploads route, so construct: http://localhost:5000/uploads/images/thumbnails/thumb_xxx.jpg
    // Handle paths that already start with "uploads/" or don't
    const normalizedPath = path.startsWith('uploads/') ? path : `uploads/${path}`;
    return `${baseUrl}/${normalizedPath}`;
  };

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Typography variant="h4" component="h1">
          Media Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={<FilterList />}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            Filters
          </Button>
          {selectedItems.length > 0 && (
            <>
              <Button
                variant="outlined"
                color="error"
                onClick={handleBulkDelete}
              >
                Delete ({selectedItems.length})
              </Button>
            </>
          )}
          <Button
            variant="outlined"
            onClick={handleExportCSV}
          >
            Export CSV
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => {
              setUploadType('image');
              setUploadDialogOpen(true);
            }}
          >
            Upload Image
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => {
              setUploadType('video');
              setUploadDialogOpen(true);
            }}
          >
            Upload Video
          </Button>
        </Box>
      </Box>

      {/* Advanced Filters */}
      <Collapse in={filtersOpen}>
        <Paper sx={{ p: 2, mb: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
            <Typography variant="h6">Advanced Filters</Typography>
            <Button size="small" startIcon={<Clear />} onClick={handleClearFilters}>
              Clear All
            </Button>
          </Box>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                label="Search"
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by title..."
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Type</InputLabel>
                <Select
                  value={filterType}
                  label="Type"
                  onChange={(e) => {
                    setFilterType(e.target.value as any);
                    setPage(1);
                  }}
                >
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="image">Image</MenuItem>
                  <MenuItem value="video">Video</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={filterStatus}
                  label="Status"
                  onChange={(e) => {
                    setFilterStatus(e.target.value as any);
                    setPage(1);
                  }}
                >
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="pending">Pending</MenuItem>
                  <MenuItem value="processing">Processing</MenuItem>
                  <MenuItem value="completed">Completed</MenuItem>
                  <MenuItem value="failed">Failed</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Premium</InputLabel>
                <Select
                  value={filterPremium}
                  label="Premium"
                  onChange={(e) => {
                    setFilterPremium(e.target.value as any);
                    setPage(1);
                  }}
                >
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="yes">Premium</MenuItem>
                  <MenuItem value="no">Free</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={1.5}>
              <TextField
                fullWidth
                label="Min Views"
                type="number"
                value={minViews}
                onChange={(e) => {
                  setMinViews(e.target.value);
                  setPage(1);
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={1.5}>
              <TextField
                fullWidth
                label="Max Views"
                type="number"
                value={maxViews}
                onChange={(e) => {
                  setMaxViews(e.target.value);
                  setPage(1);
                }}
              />
            </Grid>
          </Grid>
        </Paper>
      </Collapse>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  checked={selectAll}
                  indeterminate={selectedItems.length > 0 && selectedItems.length < media.length}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                />
              </TableCell>
              <TableCell sx={{ width: 140 }}>Thumbnail</TableCell>
              <TableCell>Title</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Views</TableCell>
              <TableCell>Likes</TableCell>
              <TableCell>Premium</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : media.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  No media found
                </TableCell>
              </TableRow>
            ) : (
              media.map((item) => (
                <TableRow key={item.id} selected={selectedItems.includes(item.id)}>
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selectedItems.includes(item.id)}
                      onChange={(e) => handleSelectItem(item.id, e.target.checked)}
                    />
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const thumbnailUrl = item.thumbnailPath
                        ? getMediaUrl(item.thumbnailPath)
                        : item.type === 'image' && item.filePath
                        ? getMediaUrl(item.filePath)
                        : null;
                      
                      return (
                        <ThumbnailImage
                          src={thumbnailUrl || ''}
                          alt={item.title}
                          type={item.type}
                        />
                      );
                    })()}
                  </TableCell>
                  <TableCell>{item.title}</TableCell>
                  <TableCell>
                    <Chip
                      label={item.type}
                      color={item.type === 'video' ? 'primary' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={item.processingStatus}
                      color={
                        item.processingStatus === 'completed'
                          ? 'success'
                          : item.processingStatus === 'failed'
                          ? 'error'
                          : 'warning'
                      }
                      size="small"
                    />
                  </TableCell>
                  <TableCell>{item.viewCount}</TableCell>
                  <TableCell>{item.likeCount}</TableCell>
                  <TableCell>
                    {item.isPremium ? (
                      <Chip label="Premium" color="secondary" size="small" />
                    ) : (
                      <Chip label="Free" size="small" />
                    )}
                  </TableCell>
                  <TableCell>
                    <IconButton
                      color="primary"
                      onClick={() => handleEdit(item)}
                      size="small"
                      sx={{ mr: 1 }}
                    >
                      <Edit />
                    </IconButton>
                    <IconButton
                      color="error"
                      onClick={() => handleDelete(item.id)}
                      size="small"
                    >
                      <Delete />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, value) => setPage(value)}
            color="primary"
          />
        </Box>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Upload {uploadType === 'image' ? 'Image' : 'Video'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField
              label="File"
              type="file"
              inputProps={{
                accept: uploadType === 'image' ? 'image/*' : 'video/*',
              }}
              onChange={(e: any) => setUploadFile(e.target.files[0])}
              fullWidth
            />
            <TextField
              label="Title"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Description"
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              fullWidth
              multiline
              rows={3}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={uploadPremium}
                  onChange={(e) => setUploadPremium(e.target.checked)}
                />
              }
              label="Premium Content"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUploadDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleUpload}
            variant="contained"
            disabled={uploading || !uploadFile || !uploadTitle}
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Media</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField
              label="Title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Description"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              fullWidth
              multiline
              rows={3}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={editPremium}
                  onChange={(e) => setEditPremium(e.target.checked)}
                />
              }
              label="Premium Content"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={!editTitle}>
            Save Changes
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default MediaManagement;

