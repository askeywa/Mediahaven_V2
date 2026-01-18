import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  TableSortLabel,
  IconButton,
  Chip,
  CircularProgress,
  Alert,
  TextField,
  Pagination,
  InputAdornment,
  Switch,
  Select,
  MenuItem,
  FormControl,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Snackbar,
} from '@mui/material';
import {
  Search,
  Delete,
  Save,
  Cancel,
} from '@mui/icons-material';
import { userService } from '../services/user.service';
import { User } from '../types';

type SortField = 'email' | 'full_name' | 'created_at' | 'last_login' | 'subscription_plan' | 'is_active';
type SortOrder = 'ASC' | 'DESC';

interface UserChanges {
  [userId: string]: {
    isActive?: boolean;
    subscriptionPlan?: 'free' | 'paid';
  };
}

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('DESC');
  
  // Track pending changes (not yet saved)
  const [pendingChanges, setPendingChanges] = useState<UserChanges>({});
  const [saving, setSaving] = useState(false);
  
  // FIX: Refresh trigger to force reload after save/delete
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  
  // FIX: Store original user values to prevent state desynchronization
  const originalUsersRef = useRef<Map<string, User>>(new Map());
  
  // Confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  
  // Refs to prevent race conditions and memory leaks
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Memoized: Check if there are pending changes
  const hasPendingChanges = useMemo(() => {
    return Object.keys(pendingChanges).length > 0;
  }, [pendingChanges]);

  // Memoized: Count of changes
  const changeCount = useMemo(() => {
    return Object.keys(pendingChanges).length;
  }, [pendingChanges]);

  // Effect with proper cleanup to prevent memory leaks
  // CRITICAL FIX: Inline loadUsers to avoid infinite loop from useCallback dependencies
  useEffect(() => {
    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new abort controller for this request
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    // CRITICAL FIX: Inline async function to use current state values directly
    const loadUsers = async (abortSignal: AbortSignal) => {
      try {
        setLoading(true);
        setError('');
        
        const params: {
          page?: number;
          limit?: number;
          search?: string;
          sortBy?: string;
          sortOrder?: SortOrder;
        } = {
          page,
          limit: 20,
          sortBy,
          sortOrder,
        };

        if (search.trim()) {
          params.search = search.trim();
        }

        const response = await userService.getAll(params);
        
        // Check if request was aborted
        if (abortSignal.aborted) {
          return;
        }

        if (response.success) {
          setUsers(response.data.users);
          setTotalPages(response.data.pagination.totalPages);
          
          // FIX: Store original user values to prevent state desynchronization
          const newOriginalUsers = new Map<string, User>();
          response.data.users.forEach((u: User) => {
            newOriginalUsers.set(u.id, { ...u });
          });
          originalUsersRef.current = newOriginalUsers;
          
          // Clear pending changes for users that are no longer in the list
          setPendingChanges(prev => {
            const newChanges: UserChanges = {};
            const userIds = new Set(response.data.users.map((u: User) => u.id));
            Object.keys(prev).forEach(userId => {
              if (userIds.has(userId)) {
                newChanges[userId] = prev[userId];
              }
            });
            return newChanges;
          });
        }
      } catch (err: any) {
        // Don't set error if request was aborted
        if (abortSignal.aborted) {
          return;
        }
        setError(err.response?.data?.error || 'Failed to load users');
      } finally {
        if (!abortSignal.aborted) {
          setLoading(false);
        }
      }
    };

    loadUsers(abortController.signal);

    // Cleanup function
    return () => {
      abortController.abort();
      if (abortControllerRef.current === abortController) {
        abortControllerRef.current = null;
      }
    };
  }, [page, search, sortBy, sortOrder, refreshTrigger]); // Include refreshTrigger to force reload

  // Debounced search to prevent race conditions
  // FIX: Actually debounce the search - the useEffect above will trigger loadUsers
  // when search changes, so we just need to reset page after debounce
  useEffect(() => {
    // Clear previous timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    // Set new timeout to reset page (loadUsers will be triggered by main useEffect)
    searchTimeoutRef.current = setTimeout(() => {
      setPage(1); // Reset to first page on search
    }, 300);

    // Cleanup
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = null;
      }
    };
  }, [search]);

  // Handle sort change
  const handleSort = useCallback((field: SortField) => {
    if (sortBy === field) {
      // Toggle order if same field
      setSortOrder(prev => prev === 'ASC' ? 'DESC' : 'ASC');
    } else {
      // New field, default to DESC
      setSortBy(field);
      setSortOrder('DESC');
    }
    setPage(1); // Reset to first page
  }, [sortBy]);

  // Handle inline edit - track changes locally (not saved yet)
  // FIX: Use originalUsersRef instead of users array to prevent desynchronization
  const handleChange = useCallback((userId: string, field: 'isActive' | 'subscriptionPlan', value: boolean | 'free' | 'paid') => {
    setPendingChanges(prev => {
      const newChanges = { ...prev };
      if (!newChanges[userId]) {
        newChanges[userId] = {};
      }
      newChanges[userId][field] = value as any;
      
      // FIX: Use original user value from ref, not current users array
      const originalUser = originalUsersRef.current.get(userId);
      if (originalUser) {
        if (field === 'isActive' && value === originalUser.isActive) {
          delete newChanges[userId].isActive;
        }
        if (field === 'subscriptionPlan' && value === originalUser.subscriptionPlan) {
          delete newChanges[userId].subscriptionPlan;
        }
        
        // Remove user from changes if no fields left
        if (Object.keys(newChanges[userId]).length === 0) {
          delete newChanges[userId];
        }
      }
      
      return newChanges;
    });
  }, []); // FIX: No dependencies - uses ref

  // Cancel all pending changes
  const handleCancelChanges = useCallback(() => {
    setPendingChanges({});
  }, []);

  // Save all pending changes
  const handleSaveChanges = useCallback(async () => {
    if (!hasPendingChanges || saving) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccessMessage('');

    try {
      // Prepare bulk update payload
      const updates = Object.entries(pendingChanges).map(([userId, changes]) => ({
        id: userId,
        ...changes,
      }));

      const response = await userService.bulkUpdate(updates);

      if (response.success) {
        const { success, failed } = response.data.summary;
        
        // FIX: Show detailed results including failures
        if (failed > 0) {
          const failedUsers = response.data.results
            .filter(r => !r.success)
            .map(r => r.id)
            .slice(0, 5); // Show first 5 failed IDs
          
          setError(
            `Partially saved: ${success} succeeded, ${failed} failed. ` +
            `Failed users: ${failedUsers.join(', ')}${failedUsers.length < failed ? '...' : ''}`
          );
          
          // Keep pending changes for failed users
          setPendingChanges(prev => {
            const newChanges: UserChanges = {};
            response.data.results.forEach(result => {
              if (!result.success && prev[result.id]) {
                newChanges[result.id] = prev[result.id];
              }
            });
            return newChanges;
          });
        } else {
          setSuccessMessage(`Successfully updated ${success} user(s)`);
          setPendingChanges({});
        }
        
        // Reload users by triggering refresh
        setRefreshTrigger(prev => prev + 1);
      } else {
        setError(response.message || 'Failed to save changes');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save changes');
    } finally {
      setSaving(false);
      setSaveDialogOpen(false);
    }
  }, [hasPendingChanges, pendingChanges, saving]);

  // Handle delete with confirmation
  const handleDeleteClick = useCallback((userId: string) => {
    setDeleteUserId(userId);
    setDeleteDialogOpen(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteUserId) {
      return;
    }

    try {
      setError('');
      await userService.delete(deleteUserId);
      setSuccessMessage('User deleted successfully');
      setDeleteDialogOpen(false);
      setDeleteUserId(null);
      
      // Reload users by triggering refresh
      setRefreshTrigger(prev => prev + 1);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Delete failed');
      setDeleteDialogOpen(false);
      setDeleteUserId(null);
    }
  }, [deleteUserId]);

  // Get current value for a field (original or pending change)
  const getFieldValue = useCallback((user: User, field: 'isActive' | 'subscriptionPlan') => {
    if (pendingChanges[user.id] && pendingChanges[user.id][field] !== undefined) {
      return pendingChanges[user.id][field] as any;
    }
    return user[field];
  }, [pendingChanges]);

  // Format date helper
  const formatDate = useCallback((dateString?: string) => {
    if (!dateString) return 'Never';
    try {
      return new Date(dateString).toLocaleDateString();
    } catch {
      return 'Invalid';
    }
  }, []);

  // Get status chip color
  const getStatusColor = useCallback((isActive: boolean) => {
    return isActive ? 'success' : 'error';
  }, []);

  // Get status label
  const getStatusLabel = useCallback((isActive: boolean) => {
    return isActive ? 'Active' : 'Blocked';
  }, []);

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h4" component="h1">
          User Management
        </Typography>
        
        {hasPendingChanges && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<Cancel />}
              onClick={handleCancelChanges}
              disabled={saving}
            >
              Cancel ({changeCount})
            </Button>
            <Button
              variant="contained"
              startIcon={<Save />}
              onClick={() => setSaveDialogOpen(true)}
              disabled={saving}
              color="primary"
            >
              Save Changes ({changeCount})
            </Button>
          </Box>
        )}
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
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Alert severity="success" onClose={() => setSuccessMessage('')}>
            {successMessage}
          </Alert>
        </Snackbar>
      )}

      <Box sx={{ mb: 2 }}>
        <TextField
          placeholder="Search users by email or name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search />
              </InputAdornment>
            ),
          }}
          sx={{ width: 300 }}
        />
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'email'}
                  direction={sortBy === 'email' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('email')}
                >
                  Email
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'full_name'}
                  direction={sortBy === 'full_name' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('full_name')}
                >
                  Full Name
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'subscription_plan'}
                  direction={sortBy === 'subscription_plan' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('subscription_plan')}
                >
                  Subscription
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'is_active'}
                  direction={sortBy === 'is_active' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('is_active')}
                >
                  Status
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'last_login'}
                  direction={sortBy === 'last_login' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('last_login')}
                >
                  Last Activity
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'created_at'}
                  direction={sortBy === 'created_at' ? sortOrder.toLowerCase() as 'asc' | 'desc' : 'asc'}
                  onClick={() => handleSort('created_at')}
                >
                  Created
                </TableSortLabel>
              </TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  No users found
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => {
                const isActive = getFieldValue(user, 'isActive');
                const subscriptionPlan = getFieldValue(user, 'subscriptionPlan');
                const hasChanges = !!pendingChanges[user.id];
                
                return (
                  <TableRow 
                    key={user.id}
                    sx={{
                      backgroundColor: hasChanges ? 'action.hover' : 'inherit',
                    }}
                  >
                    <TableCell>{user.email}</TableCell>
                    <TableCell>{user.fullName}</TableCell>
                    <TableCell>
                      <FormControl size="small" sx={{ minWidth: 100 }}>
                        <Select
                          value={subscriptionPlan}
                          onChange={(e) => handleChange(user.id, 'subscriptionPlan', e.target.value as 'free' | 'paid')}
                          disabled={saving}
                        >
                          <MenuItem value="free">Free</MenuItem>
                          <MenuItem value="paid">Paid</MenuItem>
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Switch
                          checked={isActive}
                          onChange={(e) => handleChange(user.id, 'isActive', e.target.checked)}
                          disabled={saving}
                          size="small"
                        />
                        <Chip
                          label={getStatusLabel(isActive)}
                          color={getStatusColor(isActive)}
                          size="small"
                        />
                      </Box>
                    </TableCell>
                    <TableCell>{formatDate(user.lastLogin)}</TableCell>
                    <TableCell>{formatDate(user.createdAt)}</TableCell>
                    <TableCell>
                      <IconButton
                        color="error"
                        onClick={() => handleDeleteClick(user.id)}
                        size="small"
                        disabled={saving}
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

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setDeleteUserId(null);
        }}
      >
        <DialogTitle>Delete User</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete this user? This action cannot be undone and will permanently remove the user and all associated data.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setDeleteDialogOpen(false);
            setDeleteUserId(null);
          }}>
            Cancel
          </Button>
          <Button onClick={handleDeleteConfirm} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Save Confirmation Dialog */}
      <Dialog
        open={saveDialogOpen}
        onClose={() => setSaveDialogOpen(false)}
      >
        <DialogTitle>Save Changes</DialogTitle>
        <DialogContent>
          <DialogContentText>
            You are about to save {changeCount} change(s). This will update the selected users. Continue?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSaveDialogOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button 
            onClick={handleSaveChanges} 
            color="primary" 
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} /> : <Save />}
          >
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default UserManagement;
