-- Migration: Create folders and media_folders tables
-- Created: 2024
-- Description: Adds folder management functionality with support for nested folders (max 5 levels)

-- ============================================================================
-- Table: user_folders
-- ============================================================================
-- Stores user-created folders with hierarchical structure
CREATE TABLE IF NOT EXISTS user_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  parent_folder_id UUID REFERENCES user_folders(id) ON DELETE CASCADE,
  thumbnail_path TEXT, -- Cached thumbnail path (first image in folder)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  CONSTRAINT unique_folder_name_per_parent UNIQUE (user_id, name, parent_folder_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_folders_user_id ON user_folders(user_id);
CREATE INDEX IF NOT EXISTS idx_user_folders_parent_id ON user_folders(parent_folder_id);
CREATE INDEX IF NOT EXISTS idx_user_folders_user_parent ON user_folders(user_id, parent_folder_id);

-- ============================================================================
-- Table: media_folders
-- ============================================================================
-- Junction table for many-to-many relationship between media and folders
-- Supports both "move" (exclusive) and "copy" (multiple folders) operations
CREATE TABLE IF NOT EXISTS media_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  folder_id UUID NOT NULL REFERENCES user_folders(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT false, -- true = moved (exclusive), false = copied
  added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  CONSTRAINT unique_media_folder UNIQUE (media_id, folder_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_media_folders_media_id ON media_folders(media_id);
CREATE INDEX IF NOT EXISTS idx_media_folders_folder_id ON media_folders(folder_id);
CREATE INDEX IF NOT EXISTS idx_media_folders_is_primary ON media_folders(is_primary);
CREATE INDEX IF NOT EXISTS idx_media_folders_added_at ON media_folders(added_at DESC);

-- ============================================================================
-- Function: Update updated_at timestamp
-- ============================================================================
CREATE OR REPLACE FUNCTION update_folder_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER update_user_folders_updated_at
  BEFORE UPDATE ON user_folders
  FOR EACH ROW
  EXECUTE FUNCTION update_folder_updated_at();

-- ============================================================================
-- Function: Validate folder depth (max 5 levels)
-- ============================================================================
CREATE OR REPLACE FUNCTION validate_folder_depth()
RETURNS TRIGGER AS $$
DECLARE
  depth INTEGER := 0;
  current_id UUID := NEW.parent_folder_id;
BEGIN
  -- Calculate depth by traversing up the tree
  -- NEW folder itself will be at depth = parent_depth + 1
  -- So we need to ensure parent_depth < 5
  WHILE current_id IS NOT NULL AND depth < 5 LOOP
    SELECT parent_folder_id INTO current_id
    FROM user_folders
    WHERE id = current_id;
    
    -- If parent found, increment depth
    -- If current_id becomes NULL, we've reached root
    IF current_id IS NOT NULL THEN
      depth := depth + 1;
    END IF;
  END LOOP;
  
  -- Max depth is 5 (0 = root, 1-5 = 5 nested levels)
  -- NEW folder will be at depth = current_depth + 1
  -- So if current_depth >= 5, NEW would be at depth 6, which exceeds limit
  IF depth >= 5 THEN
    RAISE EXCEPTION 'Maximum folder depth (5 levels) exceeded';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to validate depth on insert/update
CREATE TRIGGER validate_user_folders_depth
  BEFORE INSERT OR UPDATE ON user_folders
  FOR EACH ROW
  WHEN (NEW.parent_folder_id IS NOT NULL)
  EXECUTE FUNCTION validate_folder_depth();

-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE user_folders IS 'User-created folders for organizing media (max 5 nesting levels)';
COMMENT ON TABLE media_folders IS 'Junction table linking media to folders (supports move and copy)';
COMMENT ON COLUMN media_folders.is_primary IS 'true = moved (exclusive to folder), false = copied (can be in multiple folders)';

