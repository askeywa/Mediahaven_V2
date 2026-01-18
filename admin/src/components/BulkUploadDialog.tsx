import React, { useState, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  LinearProgress,
  Alert,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  IconButton,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  FormLabel,
  Chip,
} from '@mui/material';
import {
  CloudUpload,
  Close,
  CheckCircle,
  Delete,
} from '@mui/icons-material';
import { folderService } from '../services/folder.service';

interface BulkUploadDialogProps {
  open: boolean;
  folderId: string;
  onClose: () => void;
  onSuccess: () => void;
}

interface FileWithStatus extends File {
  status?: 'pending' | 'uploading' | 'success' | 'error';
  error?: string;
}

const BulkUploadDialog: React.FC<BulkUploadDialogProps> = ({
  open,
  folderId,
  onClose,
  onSuccess,
}) => {
  const [files, setFiles] = useState<FileWithStatus[]>([]);
  const [duplicateAction, setDuplicateAction] = useState<'skip' | 'replace' | 'keep_both'>('skip');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const newFiles = Array.from(e.dataTransfer.files) as FileWithStatus[];
      setFiles((prev) => [...prev, ...newFiles]);
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files) as FileWithStatus[];
      setFiles((prev) => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadProgress(0);
    setUploadResult(null);

    try {
      const result = await folderService.bulkUpload(
        folderId,
        files,
        duplicateAction,
        (progress) => {
          setUploadProgress(progress);
        }
      );

      // Result is already in the correct format from the service
      setUploadResult(result);
      
      // Consider upload successful if at least some files were uploaded and no critical errors
      const isSuccessful = result.success && (result.uploaded > 0 || result.skipped > 0);
      
      if (isSuccessful && result.failed === 0) {
        setTimeout(() => {
          onSuccess();
          handleClose();
        }, 2000);
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      
      let errorMessage = 'Upload failed';
      
      // Handle specific error types
      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        errorMessage = 'Upload timed out. The files may be too large or too many. Please try uploading fewer files at once or check your internet connection.';
      } else if (error.code === 'ERR_CONNECTION_RESET' || error.code === 'ECONNRESET') {
        errorMessage = 'Connection was reset by the server. This may happen with large uploads. Please try uploading fewer files at once (max 50 files recommended).';
      } else if (error.code === 'ERR_NETWORK') {
        errorMessage = 'Network error. Please check your internet connection and try again.';
      } else if (error.response?.status === 413) {
        errorMessage = 'File size too large. Please ensure each file is under the maximum size limit.';
      } else if (error.response?.status === 400) {
        errorMessage = error.response?.data?.error || error.response?.data?.message || 'Invalid request. Please check your files and try again.';
      } else if (error.response?.status === 500) {
        errorMessage = error.response?.data?.error || error.response?.data?.message || 'Server error. Please try again later.';
      } else {
        errorMessage = error.response?.data?.error || error.response?.data?.message || error.message || 'Upload failed. Please try again.';
      }
      
      setUploadResult({
        success: false,
        error: errorMessage,
        details: error.response?.data?.details || null,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    if (!isUploading) {
      setFiles([]);
      setUploadProgress(0);
      setUploadResult(null);
      setDuplicateAction('skip');
      onClose();
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6">Bulk Upload Files</Typography>
          <IconButton onClick={handleClose} disabled={isUploading}>
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        {/* File Drop Zone */}
        <Box
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          sx={{
            border: '2px dashed',
            borderColor: dragActive ? 'primary.main' : 'grey.300',
            borderRadius: 2,
            p: 4,
            textAlign: 'center',
            bgcolor: dragActive ? 'action.hover' : 'background.paper',
            mb: 3,
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onClick={() => document.getElementById('file-input')?.click()}
        >
          <input
            id="file-input"
            type="file"
            multiple
            accept="image/*,video/*"
            style={{ display: 'none' }}
            onChange={handleFileInput}
          />
          <CloudUpload sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
          <Typography variant="h6" gutterBottom>
            Drop files here or click to browse
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Supports images and videos (max 100 files, 500MB per file). For best results, upload 50 files or fewer at once.
          </Typography>
        </Box>

        {/* Duplicate Handling */}
        {files.length > 0 && (
          <FormControl component="fieldset" sx={{ mb: 3 }}>
            <FormLabel component="legend">Duplicate Handling</FormLabel>
            <RadioGroup
              value={duplicateAction}
              onChange={(e) => setDuplicateAction(e.target.value as any)}
            >
              <FormControlLabel
                value="skip"
                control={<Radio />}
                label="Skip duplicates (recommended)"
              />
              <FormControlLabel
                value="replace"
                control={<Radio />}
                label="Replace existing files"
              />
              <FormControlLabel
                value="keep_both"
                control={<Radio />}
                label="Keep both (add suffix to new files)"
              />
            </RadioGroup>
          </FormControl>
        )}

        {/* File List */}
        {files.length > 0 && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Selected Files ({files.length})
            </Typography>
            <List dense sx={{ maxHeight: 300, overflow: 'auto' }}>
              {files.map((file, index) => (
                <ListItem
                  key={index}
                  secondaryAction={
                    <IconButton
                      edge="end"
                      onClick={() => handleRemoveFile(index)}
                      disabled={isUploading}
                    >
                      <Delete />
                    </IconButton>
                  }
                >
                  <ListItemIcon>
                    {file.type.startsWith('image/') ? (
                      <CheckCircle color="primary" />
                    ) : (
                      <CheckCircle color="secondary" />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={file.name}
                    secondary={formatFileSize(file.size)}
                  />
                </ListItem>
              ))}
            </List>
          </Box>
        )}

        {/* Upload Progress */}
        {isUploading && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" gutterBottom>
              Uploading... {uploadProgress}%
            </Typography>
            <LinearProgress variant="determinate" value={uploadProgress} />
          </Box>
        )}

        {/* Upload Result */}
        {uploadResult && (
          <Alert
            severity={uploadResult.success ? 'success' : 'error'}
            sx={{ mb: 2 }}
          >
            {uploadResult.success ? (
              <>
                Upload completed: {uploadResult.uploaded} uploaded, {uploadResult.skipped} skipped,
                {uploadResult.failed} failed
              </>
            ) : (
              uploadResult.error || 'Upload failed'
            )}
          </Alert>
        )}

        {/* Result Details - Show skipped and failed even if upload succeeded */}
        {uploadResult?.details && (
          <Box>
            {uploadResult.details.skipped && uploadResult.details.skipped.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" color="warning.main" gutterBottom>
                  Skipped ({uploadResult.details.skipped.length})
                </Typography>
                {uploadResult.details.skipped.slice(0, 10).map((item: any, idx: number) => (
                  <Chip
                    key={idx}
                    label={`${item.filename || item.name}: ${item.reason || 'Duplicate file'}`}
                    size="small"
                    color="warning"
                    sx={{ mr: 0.5, mb: 0.5 }}
                  />
                ))}
                {uploadResult.details.skipped.length > 10 && (
                  <Typography variant="caption" color="text.secondary">
                    ... and {uploadResult.details.skipped.length - 10} more
                  </Typography>
                )}
              </Box>
            )}
            {uploadResult.details.failed && uploadResult.details.failed.length > 0 && (
              <Box>
                <Typography variant="subtitle2" color="error.main" gutterBottom>
                  Failed ({uploadResult.details.failed.length})
                </Typography>
                {uploadResult.details.failed.slice(0, 10).map((item: any, idx: number) => (
                  <Chip
                    key={idx}
                    label={`${item.filename || item.name}: ${item.error || 'Unknown error'}`}
                    size="small"
                    color="error"
                    sx={{ mr: 0.5, mb: 0.5 }}
                  />
                ))}
                {uploadResult.details.failed.length > 10 && (
                  <Typography variant="caption" color="text.secondary">
                    ... and {uploadResult.details.failed.length - 10} more
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={isUploading}>
          Cancel
        </Button>
        <Button
          onClick={handleUpload}
          variant="contained"
          disabled={files.length === 0 || isUploading}
          startIcon={<CloudUpload />}
        >
          Upload {files.length} Files
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BulkUploadDialog;

