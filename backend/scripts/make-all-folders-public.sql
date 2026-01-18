-- ============================================================================
-- Script: Make All Folders Public (Allow Free Tier Access)
-- Purpose: Grant public access to all folders so any user can view media
-- ============================================================================

-- Option 1: Add "free" tier permission to all folders that don't have any permissions
-- This preserves existing permissions and adds free tier access
INSERT INTO folder_access_permissions (folder_id, access_type, target_type, target_id, granted_by, created_at, updated_at)
SELECT 
  f.id as folder_id,
  'allow' as access_type,
  'tier' as target_type,
  'free' as target_id,
  '00000000-0000-0000-0000-000000000000'::uuid as granted_by, -- System user
  NOW() as created_at,
  NOW() as updated_at
FROM folders f
WHERE f.is_deleted = false
  AND NOT EXISTS (
    -- Only add if folder doesn't already have this permission
    SELECT 1 FROM folder_access_permissions fap
    WHERE fap.folder_id = f.id 
      AND fap.access_type = 'allow'
      AND fap.target_type = 'tier'
      AND fap.target_id = 'free'
  );

-- Option 2 (Alternative): Clear ALL permissions to make everything public by default
-- Uncomment below if you want to remove all permissions (use with caution!)
-- DELETE FROM folder_access_permissions;

-- Verify the changes
SELECT 
  COUNT(*) as total_folders,
  COUNT(DISTINCT folder_id) as folders_with_free_tier_access
FROM folder_access_permissions
WHERE access_type = 'allow' 
  AND target_type = 'tier' 
  AND target_id = 'free';
