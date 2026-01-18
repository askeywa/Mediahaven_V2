import React, { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControlLabel,
  Checkbox,
  FormGroup,
  Box,
  Tabs,
  Tab,
  Alert,
  Divider,
  Typography,
  CircularProgress,
} from '@mui/material';
import { Folder, UpdateFolderDTO } from '../types/folder.types';
import { folderService } from '../services/folder.service';
import { folderAccessService } from '../services/folderAccess.service';
import UserGroupSelector from './UserGroupSelector';
import ColorPicker from './ColorPicker';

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
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [formData, setFormData] = useState<UpdateFolderDTO>({
    name: '',
    description: '',
    color: undefined,
  });

  // Access control state
  const [inheritPermissions, setInheritPermissions] = useState(false);
  const [allowedFreeTier, setAllowedFreeTier] = useState(false);
  const [allowedPremiumTier, setAllowedPremiumTier] = useState(false);
  const [allowedGroups, setAllowedGroups] = useState(false);
  const [allowedIndividualUsers, setAllowedIndividualUsers] = useState(false);
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>([]);
  const [allowedGroupIds, setAllowedGroupIds] = useState<string[]>([]);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [blockedGroupIds, setBlockedGroupIds] = useState<string[]>([]);
  const [blockedTiers, setBlockedTiers] = useState<string[]>([]);

  const loadFolderAccess = useCallback(async () => {
    if (!folder) return;

    setLoadingAccess(true);
    try {
      const response = await folderAccessService.getFolderAccess(folder.id);
      
      // Set tier permissions
      const freeTier = response.data.allowedTiers.includes('free');
      const premiumTier = response.data.allowedTiers.includes('premium');
      setAllowedFreeTier(freeTier);
      setAllowedPremiumTier(premiumTier);
      
      // Set group permissions
      const hasGroups = response.data.allowedGroups.length > 0;
      setAllowedGroups(hasGroups);
      setAllowedGroupIds(response.data.allowedGroups.map((g) => g.id));
      
      // Set individual user permissions
      const hasUsers = response.data.allowedUsers.length > 0;
      setAllowedIndividualUsers(hasUsers);
      setAllowedUserIds(response.data.allowedUsers.map((u) => u.id));
      
      // Set blocked permissions
      setBlockedUserIds(response.data.blockedUsers.map((u) => u.id));
      setBlockedGroupIds(response.data.blockedGroups.map((g) => g.id));
      setBlockedTiers(response.data.blockedTiers || []);
    } catch (error) {
      console.error('Error loading folder access:', error);
    } finally {
      setLoadingAccess(false);
    }
  }, [folder]);

  useEffect(() => {
    if (folder) {
      setFormData({
        name: folder.name,
        description: folder.description || '',
        color: folder.color,
        defaultSortField: folder.defaultSortField,
        defaultSortDirection: folder.defaultSortDirection,
        scheduledVisibleAt: folder.scheduledVisibleAt,
        scheduledHiddenAt: folder.scheduledHiddenAt,
      });

      setInheritPermissions(folder.inheritPermissions !== false);

      // Load access permissions
      loadFolderAccess();
    }
  }, [folder, loadFolderAccess]);

  const handleSave = async () => {
    if (!folder) return;

    setLoading(true);
    try {
      // Validate folder name before sending
      if (!formData.name || formData.name.trim() === '') {
        alert('Folder name is required');
        setLoading(false);
        return;
      }

      // Update folder basic properties (visibility is kept for backward compat but not used for access)
      const updateData: UpdateFolderDTO = {
        name: formData.name.trim(),
        description: formData.description && formData.description.trim() !== '' ? formData.description.trim() : undefined,
        color: formData.color && formData.color.trim() !== '' ? formData.color.trim() : undefined,
        defaultSortField: formData.defaultSortField && formData.defaultSortField.trim() !== '' ? formData.defaultSortField.trim() : undefined,
        defaultSortDirection: formData.defaultSortDirection,
        scheduledVisibleAt: formData.scheduledVisibleAt || undefined,
        scheduledHiddenAt: formData.scheduledHiddenAt || undefined,
        inheritPermissions: inheritPermissions,
      };
      
      await folderService.updateFolder(folder.id, updateData);

      // Update access permissions
      if (!inheritPermissions) {
        // Build allowed tiers array
        const newAllowedTiers: string[] = [];
        if (allowedFreeTier) newAllowedTiers.push('free');
        if (allowedPremiumTier) newAllowedTiers.push('premium');
        
        // Set custom permissions
        await folderAccessService.updateFolderAccess(folder.id, {
          allowedUserIds: allowedIndividualUsers ? allowedUserIds : [],
          allowedGroupIds: allowedGroups ? allowedGroupIds : [],
          allowedTiers: newAllowedTiers,
          blockedUserIds,
          blockedGroupIds,
          blockedTiers,
        });
      } else {
        // Clear permissions when inheritance is enabled
        await folderAccessService.updateFolderAccess(folder.id, {
          allowedUserIds: [],
          allowedGroupIds: [],
          allowedTiers: [],
          blockedUserIds: [],
          blockedGroupIds: [],
          blockedTiers: [],
        });
      }

      onSave();
      onClose();
    } catch (error: any) {
      console.error('Error updating folder:', error);
      
      // Show detailed validation errors if available
      if (error.response?.data?.details && Array.isArray(error.response.data.details)) {
        const validationErrors = error.response.data.details
          .map((err: any) => {
            const field = err.param || err.path || err.field || 'unknown field';
            const message = err.msg || err.message || 'Invalid value';
            return `${field}: ${message}`;
          })
          .join('\n');
        alert(`Validation failed:\n${validationErrors}`);
      } else {
        alert(error.response?.data?.error || error.message || 'Failed to update folder');
      }
    } finally {
      setLoading(false);
    }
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

            <Box>
              <Typography variant="body2" sx={{ mb: 1, fontWeight: 500 }}>
                Folder Color
              </Typography>
              <ColorPicker
                value={formData.color || ''}
                onChange={(color) => setFormData({ ...formData, color })}
              />
            </Box>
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
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {loadingAccess ? (
              <Box display="flex" justifyContent="center" p={4}>
                <CircularProgress />
              </Box>
            ) : (
              <>
                {/* Inheritance */}
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={inheritPermissions}
                      onChange={(e) => setInheritPermissions(e.target.checked)}
                    />
                  }
                  label="Inherit permissions from parent folder"
                />

                {inheritPermissions && (
                  <Alert severity="info">
                    This folder inherits access permissions from its parent folder. Uncheck to set custom permissions.
                  </Alert>
                )}

                {!inheritPermissions && (
                  <>
                    <Divider />

                    {/* Allowed Access Section */}
                    <Box>
                      <Typography variant="h6" gutterBottom>
                        Allowed Access
                      </Typography>
                      <Alert severity="info" sx={{ mb: 2 }}>
                        Select who can access this folder. If nothing is selected, the folder will be inaccessible to all users.
                      </Alert>

                      <FormGroup>
                        {/* Free Users */}
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={allowedFreeTier}
                              onChange={(e) => setAllowedFreeTier(e.target.checked)}
                            />
                          }
                          label="Free Users - All registered users with free subscription"
                        />

                        {/* Premium Users */}
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={allowedPremiumTier}
                              onChange={(e) => setAllowedPremiumTier(e.target.checked)}
                            />
                          }
                          label="Premium Users - All users with premium subscription"
                        />

                        {/* Groups */}
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={allowedGroups}
                              onChange={(e) => {
                                setAllowedGroups(e.target.checked);
                                if (!e.target.checked) {
                                  setAllowedGroupIds([]);
                                }
                              }}
                            />
                          }
                          label="Selected Groups - Choose specific user groups"
                        />
                        {allowedGroups && (
                          <Box sx={{ ml: 4, mt: 1 }}>
                            <UserGroupSelector
                              selectedUserIds={[]}
                              selectedGroupIds={allowedGroupIds}
                              onUsersChange={() => {}}
                              onGroupsChange={setAllowedGroupIds}
                              label="Select Groups"
                              type="group"
                            />
                          </Box>
                        )}

                        {/* Individual Users */}
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={allowedIndividualUsers}
                              onChange={(e) => {
                                setAllowedIndividualUsers(e.target.checked);
                                if (!e.target.checked) {
                                  setAllowedUserIds([]);
                                }
                              }}
                            />
                          }
                          label="Individual Users - Choose specific users"
                        />
                        {allowedIndividualUsers && (
                          <Box sx={{ ml: 4, mt: 1 }}>
                            <UserGroupSelector
                              selectedUserIds={allowedUserIds}
                              selectedGroupIds={[]}
                              onUsersChange={setAllowedUserIds}
                              onGroupsChange={() => {}}
                              label="Select Users"
                              type="user"
                            />
                          </Box>
                        )}
                      </FormGroup>
                    </Box>

                    <Divider />

                    {/* Blocked Access Section */}
                    <Box>
                      <Typography variant="h6" gutterBottom>
                        Blocked Access
                      </Typography>
                      <Alert severity="warning" sx={{ mb: 2 }}>
                        Users and groups listed here will be denied access, even if they are in the allowed list above.
                      </Alert>

                      <UserGroupSelector
                        selectedUserIds={blockedUserIds}
                        selectedGroupIds={blockedGroupIds}
                        onUsersChange={setBlockedUserIds}
                        onGroupsChange={setBlockedGroupIds}
                        label="Block Access For"
                        type="both"
                      />
                    </Box>
                  </>
                )}
              </>
            )}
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
