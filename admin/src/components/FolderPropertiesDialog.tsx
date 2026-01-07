import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Checkbox,
  FormGroup,
  Box,
  Tabs,
  Tab,
  Alert,
} from '@mui/material';
import { Folder, UpdateFolderDTO } from '../types/folder.types';
import { folderService } from '../services/folder.service';

interface FolderPropertiesDialogProps {
  open: boolean;
  folder: Folder | null;
  onClose: () => void;
  onSave: () => void;
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => {
  return (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
};

const FolderPropertiesDialog: React.FC<FolderPropertiesDialogProps> = ({
  open,
  folder,
  onClose,
  onSave,
}) => {
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<UpdateFolderDTO>({
    name: '',
    description: '',
    visibility: 'public',
    allowedUserTiers: ['free', 'premium'],
    color: undefined,
  });

  useEffect(() => {
    if (folder) {
      setFormData({
        name: folder.name,
        description: folder.description || '',
        visibility: folder.visibility,
        allowedUserTiers: folder.allowedUserTiers,
        color: folder.color,
        defaultSortField: folder.defaultSortField,
        defaultSortDirection: folder.defaultSortDirection,
        scheduledVisibleAt: folder.scheduledVisibleAt,
        scheduledHiddenAt: folder.scheduledHiddenAt,
      });
    }
  }, [folder]);

  const handleSave = async () => {
    if (!folder) return;

    setLoading(true);
    try {
      // Prepare data for API - remove undefined values and handle empty strings
      const updateData: UpdateFolderDTO = {
        name: formData.name,
        description: formData.description || undefined,
        visibility: formData.visibility,
        allowedUserTiers: formData.allowedUserTiers,
        color: formData.color && formData.color.trim() !== '' ? formData.color : undefined,
        defaultSortField: formData.defaultSortField,
        defaultSortDirection: formData.defaultSortDirection,
        scheduledVisibleAt: formData.scheduledVisibleAt,
        scheduledHiddenAt: formData.scheduledHiddenAt,
      };
      
      await folderService.updateFolder(folder.id, updateData);
      onSave();
      onClose();
    } catch (error: any) {
      console.error('Error updating folder:', error);
      alert(error.response?.data?.error || error.message || 'Failed to update folder');
    } finally {
      setLoading(false);
    }
  };

  const handleTierChange = (tier: string, checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      allowedUserTiers: checked
        ? [...(prev.allowedUserTiers || []), tier]
        : (prev.allowedUserTiers || []).filter((t) => t !== tier),
    }));
  };

  if (!folder) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Folder Properties: {folder.name}</DialogTitle>

      <DialogContent>
        <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)}>
          <Tab label="General" />
          <Tab label="Scheduling" />
          <Tab label="Permissions" />
        </Tabs>

        {/* General Tab */}
        <TabPanel value={tabValue} index={0}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              label="Folder Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              fullWidth
              required
            />

            <TextField
              label="Description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              fullWidth
              multiline
              rows={3}
            />

            <TextField
              label="Color (Hex)"
              value={formData.color || ''}
              onChange={(e) => setFormData({ ...formData, color: e.target.value })}
              placeholder="#1976d2"
              fullWidth
              inputProps={{ maxLength: 7 }}
            />

            <FormControl component="fieldset">
              <FormLabel component="legend">Visibility</FormLabel>
              <RadioGroup
                value={formData.visibility}
                onChange={(e) => setFormData({ ...formData, visibility: e.target.value as any })}
              >
                <FormControlLabel
                  value="public"
                  control={<Radio />}
                  label="🌍 Public - Visible to all users"
                />
                <FormControlLabel
                  value="premium"
                  control={<Radio />}
                  label="⭐ Premium Only - Only premium subscribers"
                />
                <FormControlLabel
                  value="hidden"
                  control={<Radio />}
                  label="👁️ Hidden - Hidden from lists, accessible via direct link"
                />
                <FormControlLabel
                  value="restricted"
                  control={<Radio />}
                  label="🔒 Restricted - Completely restricted, admin only"
                />
              </RadioGroup>
            </FormControl>

            <FormControl component="fieldset">
              <FormLabel component="legend">Allowed User Tiers</FormLabel>
              <FormGroup>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={formData.allowedUserTiers?.includes('free')}
                      onChange={(e) => handleTierChange('free', e.target.checked)}
                    />
                  }
                  label="Free Users"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={formData.allowedUserTiers?.includes('premium')}
                      onChange={(e) => handleTierChange('premium', e.target.checked)}
                    />
                  }
                  label="Premium Users"
                />
              </FormGroup>
            </FormControl>
          </Box>
        </TabPanel>

        {/* Scheduling Tab */}
        <TabPanel value={tabValue} index={1}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Alert severity="info" sx={{ mb: 2 }}>
              Schedule when this folder becomes visible or hidden automatically
            </Alert>

            <TextField
              label="Visible From"
              type="datetime-local"
              value={
                formData.scheduledVisibleAt
                  ? new Date(formData.scheduledVisibleAt).toISOString().slice(0, 16)
                  : ''
              }
              onChange={(e) =>
                setFormData({
                  ...formData,
                  scheduledVisibleAt: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                })
              }
              fullWidth
              InputLabelProps={{ shrink: true }}
            />

            <TextField
              label="Hidden After"
              type="datetime-local"
              value={
                formData.scheduledHiddenAt
                  ? new Date(formData.scheduledHiddenAt).toISOString().slice(0, 16)
                  : ''
              }
              onChange={(e) =>
                setFormData({
                  ...formData,
                  scheduledHiddenAt: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                })
              }
              fullWidth
              InputLabelProps={{ shrink: true }}
            />
          </Box>
        </TabPanel>

        {/* Permissions Tab */}
        <TabPanel value={tabValue} index={2}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Alert severity="info">
              Apply these settings to all subfolders and their contents
            </Alert>

            <Button
              variant="outlined"
              onClick={async () => {
                if (folder) {
                  try {
                    await folderService.applyPermissionsToChildren(folder.id);
                    alert('Permissions applied to all children successfully');
                  } catch (error) {
                    console.error('Error applying permissions:', error);
                  }
                }
              }}
            >
              Apply to All Children
            </Button>
          </Box>
        </TabPanel>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" disabled={loading}>
          Save Changes
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FolderPropertiesDialog;

