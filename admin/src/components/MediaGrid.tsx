import React, { useState } from 'react';
import {
  Grid,
  Card,
  CardMedia,
  CardContent,
  Typography,
  Box,
  Checkbox,
  Tooltip,
  Chip,
  CircularProgress,
} from '@mui/material';
import {
  PlayArrow,
  Image as ImageIcon,
  VideoLibrary,
  CheckCircle,
  CheckCircleOutline,
} from '@mui/icons-material';
import { MediaContent } from '../types/folder.types';

interface MediaGridProps {
  media: MediaContent[];
  selectedMedia: Set<string>;
  onSelectMedia: (mediaId: string, selected: boolean) => void;
  onSelectAll: (selected: boolean) => void;
  onMediaClick: (media: MediaContent) => void;
  onContextMenu?: (media: MediaContent, event: React.MouseEvent) => void;
}

const MediaGrid: React.FC<MediaGridProps> = ({
  media,
  selectedMedia,
  onSelectMedia,
  onSelectAll,
  onMediaClick,
  onContextMenu,
}) => {
  const [hoveredMedia, setHoveredMedia] = useState<string | null>(null);
  const allSelected = media.length > 0 && media.every((m) => selectedMedia.has(m.id));
  const someSelected = media.some((m) => selectedMedia.has(m.id));

  const handleSelectAll = () => {
    onSelectAll(!allSelected);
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
    <Box>
      {media.length > 0 && (
        <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Checkbox
            checked={allSelected}
            indeterminate={someSelected && !allSelected}
            onChange={handleSelectAll}
          />
          <Typography variant="body2" color="text.secondary">
            {selectedMedia.size} of {media.length} selected
          </Typography>
        </Box>
      )}

      <Grid container spacing={2}>
        {media.map((item) => {
          const isSelected = selectedMedia.has(item.id);
          const isHovered = hoveredMedia === item.id;
          const thumbnailUrl = item.thumbnailPath
            ? getMediaUrl(item.thumbnailPath)
            : item.type === 'image' && item.filePath
            ? getMediaUrl(item.filePath)
            : null;

          return (
            <Grid item xs={6} sm={4} md={3} lg={2} key={item.id}>
              <Card
                sx={{
                  position: 'relative',
                  cursor: 'pointer',
                  border: isSelected ? 2 : 1,
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  '&:hover': {
                    boxShadow: 4,
                  },
                }}
                onMouseEnter={() => setHoveredMedia(item.id)}
                onMouseLeave={() => setHoveredMedia(null)}
                onClick={(e) => {
                  // If clicking on the checkbox area, don't toggle selection
                  if ((e.target as HTMLElement).closest('[data-checkbox-area]')) {
                    return;
                  }
                  // Toggle selection when clicking anywhere on the card
                  onSelectMedia(item.id, !isSelected);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (onContextMenu) {
                    onContextMenu(item, e);
                  }
                }}
              >
                {/* Thumbnail/Preview */}
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    paddingTop: '100%', // 1:1 aspect ratio
                    bgcolor: 'grey.200',
                  }}
                >
                  {item.processingStatus === 'processing' ? (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <CircularProgress size={40} />
                    </Box>
                  ) : thumbnailUrl ? (
                    <CardMedia
                      component="img"
                      image={thumbnailUrl}
                      alt={item.title}
                      onError={(e: any) => {
                        // Fallback to file path if thumbnail fails
                        if (item.filePath && item.type === 'image') {
                          const fallbackUrl = getMediaUrl(item.filePath);
                          if (fallbackUrl && e.target.src !== fallbackUrl) {
                            e.target.src = fallbackUrl;
                          } else {
                            // Hide broken image
                            e.target.style.display = 'none';
                          }
                        } else {
                          e.target.style.display = 'none';
                        }
                      }}
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        bgcolor: 'grey.200',
                      }}
                    />
                  ) : (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {item.type === 'image' ? (
                        <ImageIcon sx={{ fontSize: 48, color: 'grey.400' }} />
                      ) : (
                        <VideoLibrary sx={{ fontSize: 48, color: 'grey.400' }} />
                      )}
                    </Box>
                  )}

                  {/* Video indicator */}
                  {item.type === 'video' && (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 8,
                        right: 8,
                        bgcolor: 'rgba(0,0,0,0.7)',
                        borderRadius: 1,
                        p: 0.5,
                      }}
                    >
                      <PlayArrow sx={{ color: 'white', fontSize: 20 }} />
                    </Box>
                  )}

                  {/* Selection checkbox - always visible when selected */}
                  <Box
                    data-checkbox-area
                    sx={{
                      position: 'absolute',
                      top: 8,
                      left: 8,
                      bgcolor: isSelected ? 'primary.main' : 'rgba(255,255,255,0.9)',
                      borderRadius: '50%',
                      width: 32,
                      height: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s',
                      zIndex: 2,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMedia(item.id, !isSelected);
                    }}
                  >
                    {isSelected ? (
                      <CheckCircle sx={{ color: 'white', fontSize: 24 }} />
                    ) : (
                      <CheckCircleOutline sx={{ color: 'text.secondary', fontSize: 24 }} />
                    )}
                  </Box>

                  {/* Status badges */}
                  {isHovered && (
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 8,
                        left: 8,
                        right: 8,
                        display: 'flex',
                        gap: 0.5,
                        flexWrap: 'wrap',
                      }}
                    >
                      {item.isPremium && (
                        <Chip
                          label="Premium"
                          size="small"
                          color="secondary"
                          sx={{ fontSize: '0.7rem', height: 20 }}
                        />
                      )}
                      {item.processingStatus === 'failed' && (
                        <Chip
                          label="Failed"
                          size="small"
                          color="error"
                          sx={{ fontSize: '0.7rem', height: 20 }}
                        />
                      )}
                    </Box>
                  )}
                </Box>

                {/* Media info */}
                <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
                  <Tooltip title={item.title}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontWeight: 500,
                      }}
                    >
                      {item.title}
                    </Typography>
                  </Tooltip>
                  <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
                    <Typography variant="caption" color="text.secondary">
                      👁️ {item.viewCount}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ❤️ {item.likeCount}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      {media.length === 0 && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            py: 8,
            color: 'text.secondary',
          }}
        >
          <ImageIcon sx={{ fontSize: 64, mb: 2, opacity: 0.5 }} />
          <Typography variant="h6">No media in this folder</Typography>
          <Typography variant="body2">Upload files to get started</Typography>
        </Box>
      )}
    </Box>
  );
};

export default MediaGrid;

