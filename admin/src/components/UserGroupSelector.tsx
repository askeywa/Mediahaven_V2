import React, { useState, useEffect } from 'react';
import {
  Box,
  Autocomplete,
  TextField,
  Chip,
  Typography,
  CircularProgress,
} from '@mui/material';
import { userService } from '../services/user.service';
import { groupService } from '../services/group.service';
import { User } from '../types';
import { UserGroup } from '../types';

interface UserGroupSelectorProps {
  selectedUserIds: string[];
  selectedGroupIds: string[];
  onUsersChange: (userIds: string[]) => void;
  onGroupsChange: (groupIds: string[]) => void;
  label?: string;
  type?: 'user' | 'group' | 'both';
}

const UserGroupSelector: React.FC<UserGroupSelectorProps> = ({
  selectedUserIds,
  selectedGroupIds,
  onUsersChange,
  onGroupsChange,
  label = 'Select Users and Groups',
  type = 'both',
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [usersResponse, groupsResponse] = await Promise.all([
          userService.getAll({ page: 1, limit: 1000 }),
          groupService.getAll(),
        ]);
        setUsers(usersResponse.data.users);
        setGroups(groupsResponse.data.groups);
      } catch (error) {
        console.error('Error loading users/groups:', error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const selectedUsers = users.filter((u) => selectedUserIds.includes(u.id));
  const selectedGroups = groups.filter((g) => selectedGroupIds.includes(g.id));

  const filteredUsers = users.filter(
    (u) =>
      !selectedUserIds.includes(u.id) &&
      (userSearch === '' ||
        u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.fullName.toLowerCase().includes(userSearch.toLowerCase()))
  );

  const filteredGroups = groups.filter(
    (g) =>
      !selectedGroupIds.includes(g.id) &&
      (groupSearch === '' || g.name.toLowerCase().includes(groupSearch.toLowerCase()))
  );

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={2}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="subtitle2" fontWeight="medium">
        {label}
      </Typography>

      {/* Selected Users */}
      {(type === 'user' || type === 'both') && selectedUsers.length > 0 && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
            Selected Users:
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {selectedUsers.map((user) => (
              <Chip
                key={user.id}
                label={`${user.fullName} (${user.email})`}
                onDelete={() => onUsersChange(selectedUserIds.filter((id) => id !== user.id))}
                size="small"
              />
            ))}
          </Box>
        </Box>
      )}

      {/* User Selector */}
      {(type === 'user' || type === 'both') && (
        <Autocomplete
          options={filteredUsers}
          getOptionLabel={(option) => `${option.fullName} (${option.email})`}
          value={null}
          onChange={(_, newValue) => {
            if (newValue) {
              onUsersChange([...selectedUserIds, newValue.id]);
              setUserSearch('');
            }
          }}
          inputValue={userSearch}
          onInputChange={(_, newInputValue) => setUserSearch(newInputValue)}
          renderInput={(params) => (
            <TextField {...params} label="Add User" placeholder="Search users..." />
          )}
          noOptionsText="No users found"
        />
      )}

      {/* Selected Groups */}
      {(type === 'group' || type === 'both') && selectedGroups.length > 0 && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
            Selected Groups:
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {selectedGroups.map((group) => (
              <Chip
                key={group.id}
                label={`${group.name} (${group.memberCount || 0} members)`}
                onDelete={() => onGroupsChange(selectedGroupIds.filter((id) => id !== group.id))}
                size="small"
                color="primary"
              />
            ))}
          </Box>
        </Box>
      )}

      {/* Group Selector */}
      {(type === 'group' || type === 'both') && (
        <Autocomplete
          options={filteredGroups}
          getOptionLabel={(option) => `${option.name} (${option.memberCount || 0} members)`}
          value={null}
          onChange={(_, newValue) => {
            if (newValue) {
              onGroupsChange([...selectedGroupIds, newValue.id]);
              setGroupSearch('');
            }
          }}
          inputValue={groupSearch}
          onInputChange={(_, newInputValue) => setGroupSearch(newInputValue)}
          renderInput={(params) => (
            <TextField {...params} label="Add Group" placeholder="Search groups..." />
          )}
          noOptionsText="No groups found"
        />
      )}
    </Box>
  );
};

export default UserGroupSelector;
