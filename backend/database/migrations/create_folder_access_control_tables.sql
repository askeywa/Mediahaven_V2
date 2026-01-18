-- Migration: Create folder access control tables
-- Created: 2024
-- Description: Adds user groups and folder/media access permissions for fine-grained access control

-- ============================================================================
-- Table: user_groups
-- ============================================================================
-- Stores user groups for organizing users and managing bulk permissions
CREATE TABLE IF NOT EXISTS user_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  created_by UUID NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_groups_name ON user_groups(name);
CREATE INDEX IF NOT EXISTS idx_user_groups_created_by ON user_groups(created_by);

-- ============================================================================
-- Table: user_group_members
-- ============================================================================
-- Junction table linking users to groups
CREATE TABLE IF NOT EXISTS user_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_by UUID NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  CONSTRAINT unique_user_group UNIQUE (group_id, user_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_group_members_group_id ON user_group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_user_group_members_user_id ON user_group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_user_group_members_added_by ON user_group_members(added_by);

-- ============================================================================
-- Table: folder_access_permissions
-- ============================================================================
-- Stores folder-level access permissions (allowlist and blocklist)
-- Supports both user-level and group-level permissions
CREATE TABLE IF NOT EXISTS folder_access_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id UUID NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
  
  -- Access type: 'allow' grants access, 'block' denies access (overrides allow)
  access_type VARCHAR(10) NOT NULL CHECK (access_type IN ('allow', 'block')),
  
  -- Target: 'user' or 'group'
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('user', 'group')),
  target_id UUID NOT NULL, -- References users.id or user_groups.id (no FK to support both)
  
  -- Metadata
  granted_by UUID NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  CONSTRAINT unique_folder_permission UNIQUE (folder_id, access_type, target_type, target_id)
);

-- Indexes for performance (critical for access checks)
CREATE INDEX IF NOT EXISTS idx_folder_access_folder_id ON folder_access_permissions(folder_id);
CREATE INDEX IF NOT EXISTS idx_folder_access_target ON folder_access_permissions(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_folder_access_type ON folder_access_permissions(access_type);
CREATE INDEX IF NOT EXISTS idx_folder_access_composite ON folder_access_permissions(folder_id, access_type, target_type);

-- ============================================================================
-- Table: media_access_permissions
-- ============================================================================
-- Stores media-level access permissions (optional overrides)
-- Media inherits folder permissions by default, but can have custom rules
CREATE TABLE IF NOT EXISTS media_access_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  
  -- Access type: 'allow' or 'block'
  access_type VARCHAR(10) NOT NULL CHECK (access_type IN ('allow', 'block')),
  
  -- Target: 'user' or 'group'
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('user', 'group')),
  target_id UUID NOT NULL, -- References users.id or user_groups.id
  
  -- Metadata
  granted_by UUID NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  CONSTRAINT unique_media_permission UNIQUE (media_id, access_type, target_type, target_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_media_access_media_id ON media_access_permissions(media_id);
CREATE INDEX IF NOT EXISTS idx_media_access_target ON media_access_permissions(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_media_access_type ON media_access_permissions(access_type);
CREATE INDEX IF NOT EXISTS idx_media_access_composite ON media_access_permissions(media_id, access_type, target_type);

-- ============================================================================
-- Function: Update updated_at timestamp for user_groups
-- ============================================================================
CREATE OR REPLACE FUNCTION update_user_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER update_user_groups_updated_at
  BEFORE UPDATE ON user_groups
  FOR EACH ROW
  EXECUTE FUNCTION update_user_groups_updated_at();

-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE user_groups IS 'User groups for organizing users and managing bulk permissions';
COMMENT ON TABLE user_group_members IS 'Junction table linking users to groups (many-to-many)';
COMMENT ON TABLE folder_access_permissions IS 'Folder-level access permissions (allowlist and blocklist for users/groups)';
COMMENT ON TABLE media_access_permissions IS 'Media-level access permissions (optional overrides for individual images/videos)';
COMMENT ON COLUMN folder_access_permissions.access_type IS 'allow = grant access, block = deny access (overrides allow)';
COMMENT ON COLUMN folder_access_permissions.target_type IS 'user = individual user, group = user group';
COMMENT ON COLUMN media_access_permissions.access_type IS 'allow = grant access, block = deny access (overrides allow and folder permissions)';
