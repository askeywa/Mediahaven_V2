import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormControl,
  FormLabel,
  Checkbox,
  Alert,
  IconButton,
  InputAdornment,
} from '@mui/material';
import { ContentCopy, Visibility, VisibilityOff } from '@mui/icons-material';
import { folderService } from '../services/folder.service';

interface ShareLinkDialogProps {
  open: boolean;
  folderId: string;
  onClose: () => void;
  onSuccess: () => void;
}

const ShareLinkDialog: React.FC<ShareLinkDialogProps> = ({
  open,
  folderId,
  onClose,
  onSuccess,
}) => {
  const [expiryDuration, setExpiryDuration] = useState<'24h' | '7d' | '30d' | 'custom'>('7d');
  const [customExpiry, setCustomExpiry] = useState('');
  const [maxUses, setMaxUses] = useState<number | ''>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [canDownload, setCanDownload] = useState(true);
  const [canViewSubfolder, setCanViewSubfolder] = useState(true);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const getExpiryDate = (duration: string): Date => {
    const now = new Date();
    switch (duration) {
      case '24h':
        return new Date(now.getTime() + 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      default:
        return customExpiry ? new Date(customExpiry) : new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const expiresAt = expiryDuration === 'custom' && customExpiry
        ? new Date(customExpiry).toISOString()
        : getExpiryDate(expiryDuration).toISOString();

      const shareLink = await folderService.createShareLink(folderId, {
        expiresAt,
        maxUses: maxUses || undefined,
        password: password || undefined,
        canDownload,
        canViewSubfolder,
      });

      const link = `${window.location.origin}/shared/${shareLink.token}`;
      setGeneratedLink(link);
      onSuccess();
    } catch (error: any) {
      console.error('Error generating share link:', error);
      alert('Failed to generate share link');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (generatedLink) {
      navigator.clipboard.writeText(generatedLink);
      alert('Link copied to clipboard!');
    }
  };

  const handleClose = () => {
    setGeneratedLink(null);
    setExpiryDuration('7d');
    setCustomExpiry('');
    setMaxUses('');
    setPassword('');
    setCanDownload(true);
    setCanViewSubfolder(true);
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>Share Folder</DialogTitle>

      <DialogContent>
        {!generatedLink ? (
          <>
            <FormControl component="fieldset" sx={{ mb: 3 }}>
              <FormLabel component="legend">Expiry</FormLabel>
              <RadioGroup
                value={expiryDuration}
                onChange={(e) => setExpiryDuration(e.target.value as any)}
              >
                <FormControlLabel value="24h" control={<Radio />} label="24 Hours" />
                <FormControlLabel value="7d" control={<Radio />} label="7 Days" />
                <FormControlLabel value="30d" control={<Radio />} label="30 Days" />
                <FormControlLabel value="custom" control={<Radio />} label="Custom Date" />
              </RadioGroup>
            </FormControl>

            {expiryDuration === 'custom' && (
              <TextField
                label="Custom Expiry"
                type="datetime-local"
                value={customExpiry}
                onChange={(e) => setCustomExpiry(e.target.value)}
                fullWidth
                sx={{ mb: 2 }}
                InputLabelProps={{ shrink: true }}
              />
            )}

            <TextField
              label="Maximum Uses (Optional)"
              type="number"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value ? parseInt(e.target.value) : '')}
              fullWidth
              sx={{ mb: 2 }}
              placeholder="Unlimited"
              helperText="Leave empty for unlimited uses"
            />

            <TextField
              label="Password (Optional)"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              fullWidth
              sx={{ mb: 2 }}
              placeholder="Leave empty for no password"
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <FormControl component="fieldset" sx={{ mb: 2 }}>
              <FormLabel component="legend">Permissions</FormLabel>
              <Box>
                <FormControlLabel
                  control={
                    <Checkbox checked={canDownload} onChange={(e) => setCanDownload(e.target.checked)} />
                  }
                  label="Allow downloads"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={canViewSubfolder}
                      onChange={(e) => setCanViewSubfolder(e.target.checked)}
                    />
                  }
                  label="Allow access to subfolders"
                />
              </Box>
            </FormControl>
          </>
        ) : (
          <>
            <Alert severity="success" sx={{ mb: 2 }}>
              Link created successfully!
            </Alert>

            <Box sx={{ mb: 2 }}>
              <TextField
                label="Share Link"
                value={generatedLink}
                fullWidth
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={handleCopy} edge="end">
                        <ContentCopy />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 2 }}
              />

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Expires:</strong>{' '}
                  {expiryDuration === 'custom' && customExpiry
                    ? new Date(customExpiry).toLocaleString()
                    : getExpiryDate(expiryDuration).toLocaleString()}
                </Typography>
                {maxUses && (
                  <Typography variant="body2">
                    <strong>Max Uses:</strong> {maxUses}
                  </Typography>
                )}
                {password && (
                  <Typography variant="body2">
                    <strong>Password Protected:</strong> Yes
                  </Typography>
                )}
              </Box>
            </Box>
          </>
        )}
      </DialogContent>

      <DialogActions>
        {generatedLink ? (
          <Button onClick={handleClose} variant="contained">
            Done
          </Button>
        ) : (
          <>
            <Button onClick={handleClose}>Cancel</Button>
            <Button onClick={handleGenerate} variant="contained" disabled={loading}>
              Generate Link
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ShareLinkDialog;

