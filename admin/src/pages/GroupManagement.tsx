import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  Snackbar,
  Chip,
  Tooltip,
} from '@mui/material';
import {
  Add,
  Edit,
  Delete,
  People,
  PersonAdd,
  PersonRemove,
} from '@mui/icons-material';
import { groupService } from '../services/group.service';
import { userService } from '../services/user.service';
import { UserGroup, User } from '../types';

const GroupManagement: React.FC = () => {
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [membersDialogOpen, setMembersDialogOpen] = useState(false);
  const [addMembersDialogOpen, setAddMembersDialogOpen] = useState(false);

  // Form states
  const [selectedGroup, setSelectedGroup] = useState<UserGroup | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupMembers, setGroupMembers] = useState<Array<{
    id: string;
    email: string;
    fullName: string;
    subscriptionPlan: 'free' | 'paid';
    isActive: boolean;
  }>>([]);

  // User selection for adding members
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Refs to prevent race conditions
  const abortControllerRef = useRef<AbortController | null>(null);

  // Load groups
  const loadGroups = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setLoading(true);
    setError('');

    try {
      const response = await groupService.getAll();
      if (abortController.signal.aborted) return;

      setGroups(response.data.groups);
    } catch (err: any) {
      if (abortController.signal.aborted) return;
      if (err.name === 'AbortError') return;

      setError(err.response?.data?.error || 'Failed to load groups');
    } finally {
      if (!abortController.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadGroups();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadGroups]);

  // Load available users for adding to group
  const loadAvailableUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const response = await userService.getAll({ page: 1, limit: 1000 });
      // Filter out users already in the group
      const memberIds = new Set(groupMembers.map(m => m.id));
      const available = response.data.users.filter(u => !memberIds.has(u.id));
      setAvailableUsers(available);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load users');
    } finally {
      setLoadingUsers(false);
    }
  }, [groupMembers]);

  // Open create dialog
  const handleCreateClick = () => {
    setGroupName('');
    setGroupDescription('');
    setCreateDialogOpen(true);
  };

  // Open edit dialog
  const handleEditClick = (group: UserGroup) => {
    setSelectedGroup(group);
    setGroupName(group.name);
    setGroupDescription(group.description || '');
    setEditDialogOpen(true);
  };

  // Open delete dialog
  const handleDeleteClick = (group: UserGroup) => {
    setSelectedGroup(group);
    setDeleteDialogOpen(true);
  };

  // Open members dialog
  const handleViewMembersClick = async (group: UserGroup) => {
    setSelectedGroup(group);
    setMembersDialogOpen(true);
    try {
      const response = await groupService.getMembers(group.id);
      setGroupMembers(response.data.members);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load group members');
    }
  };

  // Open add members dialog
  const handleAddMembersClick = async () => {
    if (!selectedGroup) return;
    setSelectedUserIds([]);
    await loadAvailableUsers();
    setAddMembersDialogOpen(true);
  };

  // Create group
  const handleCreate = async () => {
    if (!groupName.trim()) {
      setError('Group name is required');
      return;
    }

    try {
      await groupService.create({
        name: groupName.trim(),
        description: groupDescription.trim() || undefined,
      });
      setCreateDialogOpen(false);
      setSuccessMessage('Group created successfully');
      loadGroups();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create group');
    }
  };

  // Update group
  const handleUpdate = async () => {
    if (!selectedGroup || !groupName.trim()) {
      setError('Group name is required');
      return;
    }

    try {
      await groupService.update(selectedGroup.id, {
        name: groupName.trim(),
        description: groupDescription.trim() || undefined,
      });
      setEditDialogOpen(false);
      setSuccessMessage('Group updated successfully');
      loadGroups();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update group');
    }
  };

  // Delete group
  const handleDelete = async () => {
    if (!selectedGroup) return;

    try {
      await groupService.delete(selectedGroup.id);
      setDeleteDialogOpen(false);
      setSuccessMessage(`Group "${selectedGroup.name}" deleted successfully`);
      loadGroups();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete group');
    }
  };

  // Add members to group
  const handleAddMembers = async () => {
    if (!selectedGroup || selectedUserIds.length === 0) return;

    try {
      const response = await groupService.addMembers(selectedGroup.id, selectedUserIds);
      setAddMembersDialogOpen(false);
      setSuccessMessage(response.message);
      // Reload members
      const membersResponse = await groupService.getMembers(selectedGroup.id);
      setGroupMembers(membersResponse.data.members);
      loadGroups(); // Refresh group list to update member count
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add members');
    }
  };

  // Remove member from group
  const handleRemoveMember = async (userId: string) => {
    if (!selectedGroup) return;

    try {
      await groupService.removeMember(selectedGroup.id, userId);
      setSuccessMessage('Member removed from group');
      // Reload members
      const membersResponse = await groupService.getMembers(selectedGroup.id);
      setGroupMembers(membersResponse.data.members);
      loadGroups(); // Refresh group list to update member count
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to remove member');
    }
  };

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Paper sx={{ p: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
          <Typography variant="h4" component="h1">
            User Groups
          </Typography>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleCreateClick}
          >
            Create Group
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {successMessage && (
          <Snackbar
            open={!!successMessage}
            autoHideDuration={6000}
            onClose={() => setSuccessMessage('')}
            message={successMessage}
          />
        )}

        {loading ? (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Members</TableCell>
                  <TableCell>Created</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No groups found. Create your first group to get started.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  groups.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell>
                        <Typography variant="body1" fontWeight="medium">
                          {group.name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {group.description || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          icon={<People />}
                          label={`${group.memberCount || 0} member${(group.memberCount || 0) !== 1 ? 's' : ''}`}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {new Date(group.createdAt).toLocaleDateString()}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="View Members">
                          <IconButton
                            size="small"
                            onClick={() => handleViewMembersClick(group)}
                          >
                            <People />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => handleEditClick(group)}
                          >
                            <Edit />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteClick(group)}
                          >
                            <Delete />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Create Group Dialog */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create New Group</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Group Name"
            fullWidth
            variant="outlined"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            sx={{ mb: 2 }}
            required
          />
          <TextField
            margin="dense"
            label="Description"
            fullWidth
            variant="outlined"
            multiline
            rows={3}
            value={groupDescription}
            onChange={(e) => setGroupDescription(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleCreate} variant="contained">
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Group Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Group</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Group Name"
            fullWidth
            variant="outlined"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            sx={{ mb: 2 }}
            required
          />
          <TextField
            margin="dense"
            label="Description"
            fullWidth
            variant="outlined"
            multiline
            rows={3}
            value={groupDescription}
            onChange={(e) => setGroupDescription(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleUpdate} variant="contained">
            Update
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Group</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete the group "{selectedGroup?.name}"?
            {selectedGroup && (selectedGroup.memberCount || 0) > 0 && (
              <strong>
                <br />
                <br />
                This will remove {selectedGroup.memberCount} member{(selectedGroup.memberCount || 0) !== 1 ? 's' : ''} from the group.
              </strong>
            )}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDelete} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Members Dialog */}
      <Dialog open={membersDialogOpen} onClose={() => setMembersDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          Group Members: {selectedGroup?.name}
        </DialogTitle>
        <DialogContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="body2" color="text.secondary">
              {groupMembers.length} member{groupMembers.length !== 1 ? 's' : ''}
            </Typography>
            <Button
              variant="outlined"
              size="small"
              startIcon={<PersonAdd />}
              onClick={handleAddMembersClick}
            >
              Add Members
            </Button>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Plan</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groupMembers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No members in this group
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  groupMembers.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell>{member.fullName}</TableCell>
                      <TableCell>{member.email}</TableCell>
                      <TableCell>
                        <Chip
                          label={member.subscriptionPlan}
                          size="small"
                          color={member.subscriptionPlan === 'paid' ? 'primary' : 'default'}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={member.isActive ? 'Active' : 'Inactive'}
                          size="small"
                          color={member.isActive ? 'success' : 'default'}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleRemoveMember(member.id)}
                        >
                          <PersonRemove />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMembersDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Add Members Dialog */}
      <Dialog open={addMembersDialogOpen} onClose={() => setAddMembersDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Members to Group</DialogTitle>
        <DialogContent>
          {loadingUsers ? (
            <Box display="flex" justifyContent="center" p={4}>
              <CircularProgress />
            </Box>
          ) : availableUsers.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No available users to add
            </Typography>
          ) : (
            <Box>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Select users to add to the group:
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox">Select</TableCell>
                      <TableCell>Name</TableCell>
                      <TableCell>Email</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {availableUsers.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell padding="checkbox">
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(user.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedUserIds([...selectedUserIds, user.id]);
                              } else {
                                setSelectedUserIds(selectedUserIds.filter(id => id !== user.id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell>{user.fullName}</TableCell>
                        <TableCell>{user.email}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddMembersDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleAddMembers}
            variant="contained"
            disabled={selectedUserIds.length === 0}
          >
            Add {selectedUserIds.length > 0 ? `(${selectedUserIds.length})` : ''}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default GroupManagement;
