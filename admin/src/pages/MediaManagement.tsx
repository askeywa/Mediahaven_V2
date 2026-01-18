import React, { useState, useEffect, useCallback } from 'react';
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
  Card,
  CardMedia,
  CardContent,
  CardActionArea,
  Tooltip,
  Menu,
  Divider,
  InputAdornment,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  Add,
  Delete,
  Edit,
  FilterList,
  Clear,
  ViewModule,
  ViewList,
  Visibility,
  Search,
  Image as ImageIcon,
  VideoLibrary,
  ThumbUp,
  Visibility as VisibilityIcon,
  GetApp,
} from '@mui/icons-material';
import { mediaService } from '../services/media.service';
import { MediaContent } from '../types/folder.types';
import ThumbnailImage from '../components/ThumbnailImage';

type ViewMode = 'grid' | 'list';
type SortField = 'created_at' | 'title' | 'viewCount' | 'likeCount' | 'fileSize' | 'updated_at';
type SortOrder = 'ASC' | 'DESC';

const MediaManagement: React.FC = () => {
  const [media, setMedia] = useState<MediaContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('DESC');
  
  // Upload dialog
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadType, setUploadType] = useState<'image' | 'video'>('image');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadPremium, setUploadPremium] = useState(false);
  const [uploading, setUploading] = useState(false);
  
  // Edit dialog
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingMedia, setEditingMedia] = useState<MediaContent | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPremium, setEditPremium] = useState(false);
  
  // Preview dialog
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaContent | null>(null);
  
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
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  
  // Bulk operations
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const [bulkMenuAnchor, setBulkMenuAnchor] = useState<null | HTMLElement>(null);
  const [exportMenuAnchor, setExportMenuAnchor] = useState<null | HTMLElement>(null);
  
  // Context menu
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; media: MediaContent } | null>(null);

  const loadMedia = useCallback(async () => {
    try {
      setLoading(true);
      const offset = (page - 1) * pageSize;
      
      // Map frontend sort field names to backend field names
      const sortFieldMap: Record<SortField, string> = {
        'created_at': 'created_at',
        'updated_at': 'updated_at',
        'title': 'title', // Note: backend may not support title sorting
        'viewCount': 'view_count',
        'likeCount': 'like_count',
        'fileSize': 'file_size', // Note: backend may not support file_size sorting
      };
      
      const params: any = { 
        limit: pageSize, 
        offset,
        sortBy: sortFieldMap[sortField] || 'created_at',
        sortOrder,
      };
      
      if (filterType !== 'all') {
        params.type = filterType;
      }
      
      if (filterSearch) {
        params.search = filterSearch;
      }
      
      if (filterStatus !== 'all') {
        params.processingStatus = filterStatus;
      }

      if (filterPremium !== 'all') {
        params.isPremium = filterPremium === 'yes';
      }

      const response = await mediaService.getAll(params);
      if (response.success) {
        let filteredMedia = response.data.media;
        let serverTotal = response.data.total;

        // Apply client-side filters (note: these should ideally be server-side)
        // For now, we apply them but note that the total count may not be accurate
        // when these filters are active
        if (minViews) {
          filteredMedia = filteredMedia.filter(m => m.viewCount >= parseInt(minViews));
        }
        if (maxViews) {
          filteredMedia = filteredMedia.filter(m => m.viewCount <= parseInt(maxViews));
        }
        if (minLikes) {
          filteredMedia = filteredMedia.filter(m => m.likeCount >= parseInt(minLikes));
        }
        if (maxLikes) {
          filteredMedia = filteredMedia.filter(m => m.likeCount <= parseInt(maxLikes));
        }
        if (dateFrom) {
          const fromDate = new Date(dateFrom);
          filteredMedia = filteredMedia.filter(m => new Date(m.createdAt) >= fromDate);
        }
        if (dateTo) {
          const toDate = new Date(dateTo);
          toDate.setHours(23, 59, 59, 999);
          filteredMedia = filteredMedia.filter(m => new Date(m.createdAt) <= toDate);
        }

        // Use server total (which includes all media, not just current page)
        // Note: Client-side filters (views, likes, dates) are applied per-page
        // For accurate pagination with these filters, they should be moved to server-side
        setMedia(filteredMedia);
        // Use server total for pagination - it represents all media matching server-side filters
        // Client-side filters are applied per-page, so total may be approximate
        setTotalItems(serverTotal);
        setTotalPages(Math.ceil(serverTotal / pageSize));
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load media');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortField, sortOrder, filterType, filterStatus, filterPremium, filterSearch, minViews, maxViews, minLikes, maxLikes, dateFrom, dateTo]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const handleClearFilters = () => {
    setFilterType('all');
    setFilterStatus('all');
    setFilterPremium('all');
    setFilterSearch('');
    setMinViews('');
    setMaxViews('');
    setMinLikes('');
    setMaxLikes('');
    setDateFrom('');
    setDateTo('');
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
      setBulkMenuAnchor(null);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Bulk delete failed');
    }
  };

  const handleBulkEdit = () => {
    // TODO: Implement bulk edit dialog
    setBulkMenuAnchor(null);
    alert('Bulk edit feature coming soon!');
  };

  const handleExportCSV = () => {
    const headers = ['Title', 'Type', 'Status', 'Views', 'Likes', 'Premium', 'File Size', 'Created At'];
    const rows = media.map(item => [
      item.title,
      item.type,
      item.processingStatus,
      item.viewCount,
      item.likeCount,
      item.isPremium ? 'Yes' : 'No',
      item.fileSize ? `${(item.fileSize / 1024 / 1024).toFixed(2)} MB` : 'N/A',
      new Date(item.createdAt).toLocaleDateString(),
    ]);
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `media-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    const dataStr = JSON.stringify(media, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `media-export-${new Date().toISOString().split('T')[0]}.json`;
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

  const handlePreview = (item: MediaContent) => {
    setPreviewMedia(item);
    setPreviewDialogOpen(true);
  };

  const getMediaUrl = (path: string | undefined | null): string | null => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    
    const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';
    const baseUrl = apiUrl.replace('/api/v1', '').replace(/\/$/, '');
    const normalizedPath = path.startsWith('uploads/') ? path : `uploads/${path}`;
    return `${baseUrl}/${normalizedPath}`;
  };

  const formatFileSize = (bytes: number | undefined): string => {
    if (!bytes) return 'N/A';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const handleContextMenu = (event: React.MouseEvent, item: MediaContent) => {
    event.preventDefault();
    setContextMenu(
      contextMenu === null
        ? { mouseX: event.clientX + 2, mouseY: event.clientY - 6, media: item }
        : null
    );
  };

  const handleCloseContextMenu = () => {
    setContextMenu(null);
  };

  const renderGridView = () => (
    <Grid container spacing={1.5}>
      {loading ? (
        <Grid item xs={12}>
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress size={24} />
          </Box>
        </Grid>
      ) : media.length === 0 ? (
        <Grid item xs={12}>
          <Paper sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              No media found
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Try adjusting your filters or upload new media
            </Typography>
          </Paper>
        </Grid>
      ) : (
        media.map((item) => {
          const thumbnailUrl = item.thumbnailPath
            ? getMediaUrl(item.thumbnailPath)
            : item.type === 'image' && item.filePath
            ? getMediaUrl(item.filePath)
            : null;
          
          return (
            <Grid item xs={6} sm={4} md={3} lg={3} xl={2} key={item.id}>
              <Card
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative',
                  '&:hover': {
                    boxShadow: 4,
                  },
                }}
                onContextMenu={(e) => handleContextMenu(e, item)}
              >
                {/* Thumbnail - Hug Content */}
                <CardActionArea onClick={() => handlePreview(item)} sx={{ p: 0 }}>
                  <Box sx={{ position: 'relative', height: 130, overflow: 'hidden' }}>
                    <CardMedia
                      component="div"
                      sx={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <ThumbnailImage
                        src={thumbnailUrl || ''}
                        alt={item.title}
                        type={item.type}
                      />
                    </CardMedia>
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        display: 'flex',
                        gap: 0.5,
                        alignItems: 'flex-start',
                      }}
                    >
                      <Checkbox
                        checked={selectedItems.includes(item.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleSelectItem(item.id, e.target.checked);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        size="small"
                        sx={{
                          bgcolor: 'rgba(255, 255, 255, 0.9)',
                          p: 0.25,
                          '&:hover': { bgcolor: 'rgba(255, 255, 255, 1)' },
                        }}
                      />
                      {item.isPremium && (
                        <Chip
                          label="Premium"
                          size="small"
                          color="secondary"
                          sx={{ height: 18, fontSize: '0.65rem', px: 0.5 }}
                        />
                      )}
                    </Box>
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 4,
                        left: 4,
                        right: 4,
                        display: 'flex',
                        gap: 0.5,
                      }}
                    >
                      <Chip
                        icon={<VisibilityIcon sx={{ fontSize: '0.75rem !important' }} />}
                        label={item.viewCount}
                        size="small"
                        sx={{ 
                          bgcolor: 'rgba(0, 0, 0, 0.7)', 
                          color: 'white',
                          height: 18,
                          fontSize: '0.65rem',
                          '& .MuiChip-icon': { marginLeft: 0.25, fontSize: '0.75rem' },
                        }}
                      />
                      <Chip
                        icon={<ThumbUp sx={{ fontSize: '0.75rem !important' }} />}
                        label={item.likeCount}
                        size="small"
                        sx={{ 
                          bgcolor: 'rgba(0, 0, 0, 0.7)', 
                          color: 'white',
                          height: 18,
                          fontSize: '0.65rem',
                          '& .MuiChip-icon': { marginLeft: 0.25, fontSize: '0.75rem' },
                        }}
                      />
                    </Box>
                  </Box>
                </CardActionArea>
                
                {/* Content - Tight Grouping */}
                <CardContent sx={{ flexGrow: 1, p: 1, pt: 0.75, pb: 0.5, '&:last-child': { pb: 0.5 } }}>
                  <Typography
                    variant="body2"
                    fontWeight="medium"
                    noWrap
                    title={item.title}
                    sx={{ 
                      fontSize: '0.8125rem',
                      mb: 0.5,
                      lineHeight: 1.2,
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Chip
                      label={item.type}
                      size="small"
                      color={item.type === 'video' ? 'primary' : 'default'}
                      icon={item.type === 'video' ? <VideoLibrary sx={{ fontSize: '0.75rem !important' }} /> : <ImageIcon sx={{ fontSize: '0.75rem !important' }} />}
                      sx={{ height: 18, fontSize: '0.65rem' }}
                    />
                    <Chip
                      label={item.processingStatus}
                      size="small"
                      color={
                        item.processingStatus === 'completed'
                          ? 'success'
                          : item.processingStatus === 'failed'
                          ? 'error'
                          : 'warning'
                      }
                      sx={{ height: 18, fontSize: '0.65rem' }}
                    />
                  </Box>
                </CardContent>
                
                {/* Actions - Minimal Padding */}
                <Box sx={{ 
                  px: 1, 
                  pb: 0.75, 
                  pt: 0.5,
                  display: 'flex', 
                  gap: 0.25, 
                  justifyContent: 'flex-end',
                  borderTop: '1px solid',
                  borderColor: 'divider',
                  minHeight: 28,
                  alignItems: 'center',
                }}>
                  <Tooltip title="Preview">
                    <IconButton 
                      size="small" 
                      onClick={() => handlePreview(item)}
                      sx={{ p: 0.5, width: 28, height: 28 }}
                    >
                      <Visibility fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Edit">
                    <IconButton 
                      size="small" 
                      onClick={() => handleEdit(item)}
                      sx={{ p: 0.5, width: 28, height: 28 }}
                    >
                      <Edit fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton 
                      size="small" 
                      color="error" 
                      onClick={() => handleDelete(item.id)}
                      sx={{ p: 0.5, width: 28, height: 28 }}
                    >
                      <Delete fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Card>
            </Grid>
          );
        })
      )}
    </Grid>
  );

  const renderListView = () => (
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
            <TableCell>File Size</TableCell>
            <TableCell>Created</TableCell>
            <TableCell>Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={11} align="center">
                <CircularProgress />
              </TableCell>
            </TableRow>
          ) : media.length === 0 ? (
            <TableRow>
              <TableCell colSpan={11} align="center">
                No media found
              </TableCell>
            </TableRow>
          ) : (
            media.map((item) => {
              const thumbnailUrl = item.thumbnailPath
                ? getMediaUrl(item.thumbnailPath)
                : item.type === 'image' && item.filePath
                ? getMediaUrl(item.filePath)
                : null;
              
              return (
                <TableRow key={item.id} selected={selectedItems.includes(item.id)} hover>
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selectedItems.includes(item.id)}
                      onChange={(e) => handleSelectItem(item.id, e.target.checked)}
                    />
                  </TableCell>
                  <TableCell>
                    <Box
                      sx={{ cursor: 'pointer' }}
                      onClick={() => handlePreview(item)}
                    >
                      <ThumbnailImage
                        src={thumbnailUrl || ''}
                        alt={item.title}
                        type={item.type}
                      />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Tooltip title={item.title}>
                      <Typography variant="body2" noWrap sx={{ maxWidth: 200 }}>
                        {item.title}
                      </Typography>
                    </Tooltip>
                  </TableCell>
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
                  <TableCell>{formatFileSize(item.fileSize)}</TableCell>
                  <TableCell>
                    {new Date(item.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <IconButton
                      color="primary"
                      onClick={() => handlePreview(item)}
                      size="small"
                      sx={{ mr: 1 }}
                    >
                      <Visibility />
                    </IconButton>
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
              );
            })
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      {/* Header - Compact Single Row */}
      <Box sx={{ mb: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5" component="h1" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
            Media Management
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, newMode) => newMode && setViewMode(newMode)}
              size="small"
            >
              <ToggleButton value="grid" sx={{ px: 1.5 }}>
                <ViewModule fontSize="small" />
              </ToggleButton>
              <ToggleButton value="list" sx={{ px: 1.5 }}>
                <ViewList fontSize="small" />
              </ToggleButton>
            </ToggleButtonGroup>
            <Button
              variant="outlined"
              size="small"
              startIcon={<FilterList />}
              onClick={() => setFiltersOpen(!filtersOpen)}
              sx={{ px: 1.5 }}
            >
              Filters
            </Button>
            {selectedItems.length > 0 && (
              <>
                <Button
                  variant="outlined"
                  size="small"
                  color="error"
                  onClick={(e) => setBulkMenuAnchor(e.currentTarget)}
                  sx={{ px: 1.5 }}
                >
                  Bulk ({selectedItems.length})
                </Button>
                <Menu
                  anchorEl={bulkMenuAnchor}
                  open={Boolean(bulkMenuAnchor)}
                  onClose={() => setBulkMenuAnchor(null)}
                >
                  <MenuItem onClick={handleBulkEdit}>
                    <Edit sx={{ mr: 1 }} /> Edit Selected
                  </MenuItem>
                  <MenuItem onClick={handleBulkDelete}>
                    <Delete sx={{ mr: 1 }} /> Delete Selected
                  </MenuItem>
                </Menu>
              </>
            )}
            <Button
              variant="outlined"
              size="small"
              startIcon={<GetApp />}
              onClick={(e) => setExportMenuAnchor(e.currentTarget)}
              sx={{ px: 1.5 }}
            >
              Export
            </Button>
            <Menu
              anchorEl={exportMenuAnchor}
              open={Boolean(exportMenuAnchor)}
              onClose={() => setExportMenuAnchor(null)}
            >
              <MenuItem onClick={() => {
                handleExportCSV();
                setExportMenuAnchor(null);
              }}>
                Export as CSV
              </MenuItem>
              <MenuItem onClick={() => {
                handleExportJSON();
                setExportMenuAnchor(null);
              }}>
                Export as JSON
              </MenuItem>
            </Menu>
            <Button
              variant="contained"
              size="small"
              startIcon={<Add />}
              onClick={() => {
                setUploadType('image');
                setUploadDialogOpen(true);
              }}
              sx={{ px: 1.5 }}
            >
              Image
            </Button>
            <Button
              variant="contained"
              size="small"
              startIcon={<Add />}
              onClick={() => {
                setUploadType('video');
                setUploadDialogOpen(true);
              }}
              sx={{ px: 1.5 }}
            >
              Video
            </Button>
          </Box>
        </Box>
        {/* Compact Stats Row */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.875rem' }}>
            <strong>{totalItems}</strong> media
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.875rem' }}>
            <strong>{media.filter(m => m.type === 'image').length}</strong> images
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.875rem' }}>
            <strong>{media.filter(m => m.type === 'video').length}</strong> videos
          </Typography>
          {selectedItems.length > 0 && (
            <Typography variant="body2" color="primary" sx={{ fontSize: '0.875rem', fontWeight: 600 }}>
              <strong>{selectedItems.length}</strong> selected
            </Typography>
          )}
        </Box>
      </Box>

      {/* Filters and Sort - Compact Row */}
      <Paper sx={{ p: 1.5, mb: 2 }}>
        <Grid container spacing={1.5} alignItems="center">
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search..."
              value={filterSearch}
              onChange={(e) => {
                setFilterSearch(e.target.value);
                setPage(1);
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  height: '36px',
                },
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: filterSearch && (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setFilterSearch('')} sx={{ p: 0.5 }}>
                      <Clear fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={6} sm={3} md={1.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Sort</InputLabel>
              <Select
                value={sortField}
                label="Sort"
                onChange={(e) => setSortField(e.target.value as SortField)}
                sx={{
                  height: '36px',
                }}
              >
                <MenuItem value="created_at">Date</MenuItem>
                <MenuItem value="updated_at">Updated</MenuItem>
                <MenuItem value="title">Title</MenuItem>
                <MenuItem value="viewCount">Views</MenuItem>
                <MenuItem value="likeCount">Likes</MenuItem>
                <MenuItem value="fileSize">Size</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={1.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Order</InputLabel>
              <Select
                value={sortOrder}
                label="Order"
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                sx={{
                  height: '36px',
                }}
              >
                <MenuItem value="DESC">Desc</MenuItem>
                <MenuItem value="ASC">Asc</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={1.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Per Page</InputLabel>
              <Select
                value={pageSize}
                label="Per Page"
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                sx={{
                  height: '36px',
                }}
              >
                <MenuItem value={12}>12</MenuItem>
                <MenuItem value={24}>24</MenuItem>
                <MenuItem value={48}>48</MenuItem>
                <MenuItem value={96}>96</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={1.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Type</InputLabel>
              <Select
                value={filterType}
                label="Type"
                onChange={(e) => {
                  setFilterType(e.target.value as any);
                  setPage(1);
                }}
                sx={{
                  height: '36px',
                }}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="image">Image</MenuItem>
                <MenuItem value="video">Video</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* Advanced Filters */}
      <Collapse in={filtersOpen}>
        <Paper sx={{ p: 1.5, mb: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontSize: '0.875rem', fontWeight: 600 }}>
              Advanced Filters
            </Typography>
            <Button size="small" startIcon={<Clear />} onClick={handleClearFilters} sx={{ fontSize: '0.8125rem' }}>
              Clear All
            </Button>
          </Box>
          <Grid container spacing={1.5}>
            <Grid item xs={6} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Status</InputLabel>
                <Select
                  value={filterStatus}
                  label="Status"
                  onChange={(e) => {
                    setFilterStatus(e.target.value as any);
                    setPage(1);
                  }}
                  sx={{ height: '36px' }}
                >
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="pending">Pending</MenuItem>
                  <MenuItem value="processing">Processing</MenuItem>
                  <MenuItem value="completed">Completed</MenuItem>
                  <MenuItem value="failed">Failed</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Premium</InputLabel>
                <Select
                  value={filterPremium}
                  label="Premium"
                  onChange={(e) => {
                    setFilterPremium(e.target.value as any);
                    setPage(1);
                  }}
                  sx={{ height: '36px' }}
                >
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="yes">Premium</MenuItem>
                  <MenuItem value="no">Free</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label="Min Views"
                type="number"
                value={minViews}
                onChange={(e) => {
                  setMinViews(e.target.value);
                  setPage(1);
                }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label="Max Views"
                type="number"
                value={maxViews}
                onChange={(e) => {
                  setMaxViews(e.target.value);
                  setPage(1);
                }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label="Min Likes"
                type="number"
                value={minLikes}
                onChange={(e) => {
                  setMinLikes(e.target.value);
                  setPage(1);
                }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label="Max Likes"
                type="number"
                value={maxLikes}
                onChange={(e) => {
                  setMaxLikes(e.target.value);
                  setPage(1);
                }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
              />
            </Grid>
            <Grid item xs={6} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                label="Date From"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                InputLabelProps={{ shrink: true }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
              />
            </Grid>
            <Grid item xs={6} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                label="Date To"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                InputLabelProps={{ shrink: true }}
                sx={{ '& .MuiOutlinedInput-root': { height: '36px' } }}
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

      {/* Media Display */}
      {viewMode === 'grid' ? renderGridView() : renderListView()}

      {/* Pagination */}
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 3 }}>
          <Typography variant="body2" color="text.secondary">
            Showing {((page - 1) * pageSize) + 1} - {Math.min(page * pageSize, totalItems)} of {totalItems}
          </Typography>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, value) => setPage(value)}
            color="primary"
            showFirstButton
            showLastButton
          />
        </Box>
      )}

      {/* Preview Dialog - Compact Admin Layout */}
      <Dialog
        open={previewDialogOpen}
        onClose={() => setPreviewDialogOpen(false)}
        maxWidth="sm"
        PaperProps={{
          sx: {
            maxWidth: '600px',
            maxHeight: '85vh',
          },
        }}
      >
        {previewMedia && (
          <>
            <DialogTitle sx={{ pb: 1, px: 2, pt: 1.5 }}>
              <Box 
                sx={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  gap: 1.5,
                }}
              >
                <Typography 
                  variant="h6" 
                  sx={{ 
                    fontSize: '1.1rem', 
                    fontWeight: 600,
                    flexGrow: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {previewMedia.title}
                </Typography>
                <Box 
                  sx={{ 
                    display: 'flex', 
                    gap: 0.5,
                    flexShrink: 0,
                  }}
                >
                  <Tooltip title="Edit">
                    <IconButton 
                      size="small" 
                      onClick={() => {
                        setPreviewDialogOpen(false);
                        handleEdit(previewMedia);
                      }}
                    >
                      <Edit fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton 
                      size="small" 
                      color="error"
                      onClick={() => {
                        setPreviewDialogOpen(false);
                        handleDelete(previewMedia.id);
                      }}
                    >
                      <Delete fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <IconButton size="small" onClick={() => setPreviewDialogOpen(false)}>
                    <Clear fontSize="small" />
                  </IconButton>
                </Box>
              </Box>
            </DialogTitle>
            <DialogContent sx={{ px: 2, py: 1.5 }}>
              {/* CSS Grid Layout: 180px fixed left, flexible right */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '180px 1fr',
                  gap: 2,
                  alignItems: 'start',
                }}
              >
                {/* Left Column - Preview (Fixed 180px) */}
                <Box
                  sx={{
                    width: '180px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                    flexShrink: 0,
                  }}
                >
                  {previewMedia.type === 'image' ? (
                    (() => {
                      const thumbnailUrl = previewMedia.thumbnailPath
                        ? getMediaUrl(previewMedia.thumbnailPath)
                        : getMediaUrl(previewMedia.filePath);
                      const fullImageUrl = getMediaUrl(previewMedia.filePath);
                      
                      return (
                        <>
                          <Box
                            sx={{
                              width: '180px',
                              height: '180px',
                              maxHeight: '180px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              bgcolor: 'grey.50',
                              borderRadius: 1,
                              border: '1px solid',
                              borderColor: 'grey.300',
                              overflow: 'hidden',
                              flexShrink: 0,
                            }}
                          >
                            <img
                              src={thumbnailUrl || fullImageUrl || ''}
                              alt={previewMedia.title}
                              style={{
                                maxWidth: '100%',
                                maxHeight: '100%',
                                objectFit: 'contain',
                              }}
                              onError={(e) => {
                                if (thumbnailUrl && thumbnailUrl !== fullImageUrl) {
                                  (e.target as HTMLImageElement).src = fullImageUrl || '';
                                }
                              }}
                            />
                          </Box>
                          {fullImageUrl && thumbnailUrl !== fullImageUrl && (
                            <Button
                              variant="outlined"
                              size="small"
                              startIcon={<Visibility />}
                              onClick={() => window.open(fullImageUrl, '_blank')}
                              sx={{ 
                                fontSize: '0.75rem', 
                                py: 0.5,
                                width: '100%',
                              }}
                            >
                              Full Size
                            </Button>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <Box 
                      sx={{ 
                        width: '180px',
                        height: '180px',
                        maxHeight: '180px',
                        flexShrink: 0,
                      }}
                    >
                      <video
                        src={getMediaUrl(previewMedia.filePath) || ''}
                        controls
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: 4,
                        }}
                        onError={(e) => {
                          console.error('Video load error:', e);
                        }}
                      />
                    </Box>
                  )}
                </Box>

                {/* Right Column - Metadata (Flexible) */}
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                    minWidth: 0,
                  }}
                >
                  {/* Badge Row - Fixed container with gap */}
                  <Box
                    sx={{
                      display: 'flex',
                      gap: 1,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      mb: 0.5,
                    }}
                  >
                    <Chip
                      label={previewMedia.type}
                      size="small"
                      sx={{ height: 24, fontSize: '0.75rem' }}
                    />
                    <Chip
                      label={previewMedia.processingStatus}
                      size="small"
                      color={
                        previewMedia.processingStatus === 'completed'
                          ? 'success'
                          : previewMedia.processingStatus === 'failed'
                          ? 'error'
                          : 'warning'
                      }
                      sx={{ height: 24, fontSize: '0.75rem' }}
                    />
                    {previewMedia.isPremium && (
                      <Chip
                        label="Premium"
                        size="small"
                        color="secondary"
                        sx={{ height: 24, fontSize: '0.75rem' }}
                      />
                    )}
                  </Box>

                  {/* Description */}
                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        display: 'block',
                        mb: 0.5,
                      }}
                    >
                      Description
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: '0.875rem',
                        color: previewMedia.description ? 'text.primary' : 'text.disabled',
                        lineHeight: 1.4,
                      }}
                    >
                      {previewMedia.description || 'No description'}
                    </Typography>
                  </Box>

                  {/* Details Grid - 2 columns */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      rowGap: 1.25,
                      columnGap: 3,
                    }}
                  >
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          display: 'block',
                          mb: 0.5,
                        }}
                      >
                        Views
                      </Typography>
                      <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                        {previewMedia.viewCount.toLocaleString()}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          display: 'block',
                          mb: 0.5,
                        }}
                      >
                        Likes
                      </Typography>
                      <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                        {previewMedia.likeCount.toLocaleString()}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          display: 'block',
                          mb: 0.5,
                        }}
                      >
                        File Size
                      </Typography>
                      <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                        {formatFileSize(previewMedia.fileSize)}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          display: 'block',
                          mb: 0.5,
                        }}
                      >
                        Created
                      </Typography>
                      <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                        {new Date(previewMedia.createdAt).toLocaleDateString()}
                      </Typography>
                    </Box>
                  </Box>

                  {/* Media ID */}
                  <Box sx={{ mt: 0.5 }}>
                    <Typography
                      variant="caption"
                      color="text.disabled"
                      sx={{ fontSize: '0.65rem', fontFamily: 'monospace' }}
                    >
                      ID: {previewMedia.id.substring(0, 8)}...
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 2, py: 1, justifyContent: 'flex-end', gap: 1 }}>
              <Button
                size="small"
                onClick={() => setPreviewDialogOpen(false)}
                sx={{ minWidth: 60 }}
              >
                Close
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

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

      {/* Context Menu */}
      <Menu
        open={contextMenu !== null}
        onClose={handleCloseContextMenu}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : undefined
        }
      >
        {contextMenu && (
          <>
            <MenuItem onClick={() => {
              handlePreview(contextMenu.media);
              handleCloseContextMenu();
            }}>
              <Visibility sx={{ mr: 1 }} /> Preview
            </MenuItem>
            <MenuItem onClick={() => {
              handleEdit(contextMenu.media);
              handleCloseContextMenu();
            }}>
              <Edit sx={{ mr: 1 }} /> Edit
            </MenuItem>
            <Divider />
            <MenuItem onClick={() => {
              handleDelete(contextMenu.media.id);
              handleCloseContextMenu();
            }}>
              <Delete sx={{ mr: 1 }} /> Delete
            </MenuItem>
          </>
        )}
      </Menu>
    </Container>
  );
};

export default MediaManagement;
