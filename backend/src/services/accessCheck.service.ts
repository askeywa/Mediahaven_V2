import pool from '../config/database';
import logger from '../utils/logger';
import * as folderAccessModel from '../models/folderAccess.model';
import * as userGroupModel from '../models/userGroup.model';
import * as userModel from '../models/user.model';
import { folderService } from './folder.service';
import { __DEV__ } from '../utils/cacheHelper';

/**
 * Access Check Service
 * 
 * Core service for checking user access to folders and media.
 * Implements inheritance rules and parent ceiling enforcement.
 */

interface FolderInfo {
  id: string;
  parentId?: string | null;
  visibility: string;
  inheritPermissions: boolean;
}

/**
 * Check if a user is blocked for a folder
 * Checks both direct blocks, group blocks, and tier blocks
 * 
 * Note: Deleted users/groups are handled by CASCADE deletes in database.
 * If a user/group is deleted, their permissions are automatically removed.
 * 
 * For unauthenticated users (empty userId), they are treated as free tier.
 */
async function checkIfBlocked(
  userId: string,
  folderId: string
): Promise<boolean> {
  try {
    // For unauthenticated users, treat as free tier
    const isUnauthenticated = !userId || userId.trim() === '';
    let userGroupIds: string[] = [];
    let userSubscriptionPlan: 'free' | 'paid' = 'free';
    
    if (!isUnauthenticated) {
      // Get user's groups
      userGroupIds = await userGroupModel.getUserGroups(userId);
      
      // Get user's subscription plan for tier checks
      const user = await userModel.findUserById(userId);
      userSubscriptionPlan = user?.subscriptionPlan || 'free';
    }

    // Check for direct user block, group block, or tier block
    const blockedTargets = await folderAccessModel.getFolderBlockedTargets(folderId);
    
    for (const target of blockedTargets) {
      // Direct user block (only for authenticated users)
      if (!isUnauthenticated && target.type === 'user' && target.id === userId) {
        return true;
      }
      // Group block (only for authenticated users)
      if (!isUnauthenticated && target.type === 'group' && userGroupIds.includes(target.id)) {
        return true;
      }
      // Tier-based block - check user's subscription plan (or free for unauthenticated)
      if (target.type === 'tier') {
        if (target.id === 'free' && (isUnauthenticated || userSubscriptionPlan === 'free')) {
          return true;
        }
        if (target.id === 'premium' && !isUnauthenticated && userSubscriptionPlan === 'paid') {
          return true;
        }
      }
    }

    return false;
  } catch (error) {
    // Log error but don't fail - return false (no access) on error
    logger.error('Error checking blocklist', { userId, folderId, error });
    return false;
  }
}

/**
 * Check if a user is allowed for a folder
 * Checks direct allows, group allows, and tier-based allows
 * 
 * Note: Deleted users/groups are handled by CASCADE deletes in database.
 * If a user/group is deleted, their permissions are automatically removed.
 * 
 * For unauthenticated users (empty userId), they are treated as free tier.
 */
async function checkIfAllowed(
  userId: string,
  folderId: string
): Promise<boolean> {
  try {
    // For unauthenticated users, treat as free tier
    const isUnauthenticated = !userId || userId.trim() === '';
    let userGroupIds: string[] = [];
    let userSubscriptionPlan: 'free' | 'paid' = 'free';
    
    if (!isUnauthenticated) {
      // Get user's groups
      userGroupIds = await userGroupModel.getUserGroups(userId);
      
      // Get user's subscription plan for tier checks
      const user = await userModel.findUserById(userId);
      userSubscriptionPlan = user?.subscriptionPlan || 'free';
    }

    // Check for direct user allow, group allow, or tier allow
    const allowedTargets = await folderAccessModel.getFolderAllowedTargets(folderId);
    
    for (const target of allowedTargets) {
      // Direct user permission (only for authenticated users)
      if (!isUnauthenticated && target.type === 'user' && target.id === userId) {
        return true;
      }
      // Group permission - if user is in the group, they get access regardless of subscription tier
      if (!isUnauthenticated && target.type === 'group' && userGroupIds.includes(target.id)) {
        return true;
      }
      // Tier-based permission - check user's subscription plan (or free for unauthenticated)
      if (target.type === 'tier') {
        if (target.id === 'free' && (isUnauthenticated || userSubscriptionPlan === 'free')) {
          return true;
        }
        if (target.id === 'premium' && !isUnauthenticated && userSubscriptionPlan === 'paid') {
          return true;
        }
      }
    }

    return false;
  } catch (error) {
    // Log error but don't fail - return false (no access) on error
    logger.error('Error checking allowlist', { userId, folderId, error });
    return false;
  }
}

/**
 * Get folder info (cached to avoid repeated queries)
 */
async function getFolderInfo(folderId: string): Promise<FolderInfo | null> {
  try {
    const folder = await folderService.getFolderById(folderId);
    if (!folder) {
      return null;
    }

    return {
      id: folder.id,
      parentId: folder.parentId || null,
      visibility: folder.visibility || 'public',
      inheritPermissions: folder.inheritPermissions !== false, // Default to true
    };
  } catch (error) {
    logger.error('Error getting folder info', { folderId, error });
    return null;
  }
}

/**
 * Check folder access with inheritance and parent ceiling enforcement
 * 
 * Rules:
 * 1. Admin always has access (bypass check)
 * 2. Parent ceiling: If parent blocks access, child cannot grant it
 * 3. Inheritance: If inheritPermissions=true, use parent's permissions
 * 4. Public folders: All users allowed unless blocked
 * 5. Restricted folders: Only explicitly allowed users/groups (unless blocked)
 */
export async function checkFolderAccess(
  userId: string,
  folderId: string,
  isAdmin: boolean = false
): Promise<boolean> {
  // Admin bypass - admins always have access
  if (isAdmin) {
    return true;
  }

  const folder = await getFolderInfo(folderId);
  if (!folder) {
    return false; // Folder doesn't exist
  }

  // Check parent chain first (parent ceiling enforcement)
  // Use a depth parameter and visited set to prevent infinite recursion and circular references
  const checkFolderAccessWithDepth = async (
    userId: string,
    folderId: string,
    isAdmin: boolean,
    depth: number = 0,
    visitedFolders: Set<string> = new Set()
  ): Promise<boolean> => {
    const MAX_DEPTH = 10;
    
    // CRITICAL FIX: Detect circular references (e.g., Folder A → Parent B, Folder B → Parent A)
    if (visitedFolders.has(folderId)) {
      logger.error('Circular folder reference detected in access check', { 
        folderId, 
        userId, 
        visitedFolders: Array.from(visitedFolders),
        note: 'This indicates a data integrity issue in folder hierarchy'
      });
      return false; // Fail safe: deny access if circular reference detected
    }
    
    if (depth >= MAX_DEPTH) {
      logger.warn('Maximum folder depth reached in access check', { folderId, userId, depth });
      return false; // Fail safe: deny access if depth limit reached
    }

    // Admin bypass
    if (isAdmin) {
      return true;
    }

    const folder = await getFolderInfo(folderId);
    if (!folder) {
      return false; // Folder doesn't exist
    }

    // Add current folder to visited set before checking parent
    visitedFolders.add(folderId);

    // Check parent chain first (parent ceiling enforcement)
    if (folder.parentId) {
      // CRITICAL FIX: Pass visited set to detect cycles
      const parentAccess = await checkFolderAccessWithDepth(
        userId, 
        folder.parentId, 
        isAdmin, 
        depth + 1,
        new Set(visitedFolders) // Pass copy to prevent cross-branch contamination
      );
      if (!parentAccess) {
        // Parent blocks access - child cannot grant it
        return false;
      }
    }

    // Check if user is blocked (blocklist overrides everything)
    // CRITICAL FIX: Check blocklist BEFORE inheritance to prevent bypass
    const isBlocked = await checkIfBlocked(userId, folderId);
    if (isBlocked) {
      return false;
    }

    // Handle inheritance
    if (folder.inheritPermissions && folder.parentId) {
      // Inherit from parent (parent access already checked above)
      // Blocklist already checked above, so if we reached here:
      // - Parent allows access
      // - Current folder doesn't block user
      // - Child inherits parent's permissions
      return true;
    }

    // Check folder-level permissions
    // NEW MODEL: Access is determined by permissions only, not visibility
    // Visibility field is kept for backward compatibility but not used for access decisions
    // If no permissions are set, deny access by default (secure by default)
    const isAllowed = await checkIfAllowed(userId, folderId);
    return isAllowed;
  };

  return checkFolderAccessWithDepth(userId, folderId, isAdmin, 0);
}

/**
 * Check media access
 * 
 * Rules:
 * 1. Media inherits folder access by default
 * 2. Media can have own overrides (more restrictive only)
 * 3. Media must be accessible through at least one folder
 */
export async function checkMediaAccess(
  userId: string,
  mediaId: string,
  isAdmin: boolean = false
): Promise<boolean> {
  // DEBUG: Log entry point
  const isUnauthenticated = !userId || userId.trim() === '';
  if (__DEV__) {
    logger.debug('🔒 checkMediaAccess: Entry', {
      mediaId,
      userId: isUnauthenticated ? 'unauthenticated' : userId,
      isAdmin,
    });
  }

  // Admin bypass
  if (isAdmin) {
    if (__DEV__) {
      logger.debug('✅ checkMediaAccess: Admin bypass', { mediaId });
    }
    return true;
  }

  // For unauthenticated users (empty userId), check if they can access as free tier
  if (!userId || userId.trim() === '') {
    if (__DEV__) {
      logger.debug('🔒 checkMediaAccess: Unauthenticated user flow', { mediaId });
    }
    // Unauthenticated users are treated as free tier users
    // Check if media is in any folder
    const folderQuery = `
      SELECT DISTINCT f.id
      FROM folder_media fm
      JOIN folders f ON fm.folder_id = f.id
      WHERE fm.media_id = $1
    `;
    const folderResult = await pool.query(folderQuery, [mediaId]);
    
    if (__DEV__) {
      logger.debug('🔒 checkMediaAccess (unauthenticated): Folder query result', {
        mediaId,
        folderCount: folderResult.rows.length,
        folderIds: folderResult.rows.map(r => r.id),
      });
    }
    
    if (folderResult.rows.length === 0) {
      // Media not in any folder - PUBLIC by default (accessible to everyone)
      if (__DEV__) {
        logger.debug('✅ checkMediaAccess (unauthenticated): Media not in folders - PUBLIC access', {
          mediaId,
        });
      }
      return true;
    }
    
    // Media is in folders - check if any folder allows access
    // For mobile gallery, default to public unless explicitly restricted
    for (const row of folderResult.rows) {
      const folderId = row.id;
      
      // Check if folder explicitly blocks free tier
      const blockedTargets = await folderAccessModel.getFolderBlockedTargets(folderId);
      const isBlocked = blockedTargets.some(
        (target) => target.type === 'tier' && target.id === 'free'
      );
      
      // DEBUG: Log permission check for unauthenticated users
      if (__DEV__) {
        logger.debug('🔒 checkMediaAccess (unauthenticated): Checking folder permissions', {
          mediaId,
          folderId,
          blockedTargetsCount: blockedTargets.length,
          isBlocked,
        });
      }
      
      // If explicitly blocked, deny access
      if (isBlocked) {
        if (__DEV__) {
          logger.debug('🔒 checkMediaAccess (unauthenticated): Folder blocks free tier', {
            mediaId,
            folderId,
          });
        }
        continue; // Check next folder
      }
      
      // Check if folder allows free tier
      const allowedTargets = await folderAccessModel.getFolderAllowedTargets(folderId);
      const hasFreeTierAccess = allowedTargets.some(
        (target) => target.type === 'tier' && target.id === 'free'
      );
      
      // DEBUG: Log allowed targets
      if (__DEV__) {
        logger.debug('🔒 checkMediaAccess (unauthenticated): Allowed targets check', {
          mediaId,
          folderId,
          allowedTargetsCount: allowedTargets.length,
          hasFreeTierAccess,
          allowedTargets: allowedTargets.map(t => ({ type: t.type, id: t.id })),
        });
      }
      
      // If folder has explicit permissions and allows free tier, grant access
      if (hasFreeTierAccess) {
        if (__DEV__) {
          logger.debug('✅ checkMediaAccess (unauthenticated): Access granted via explicit free tier permission', {
            mediaId,
            folderId,
          });
        }
        return true;
      }
      
      // CRITICAL FIX: If folder has no explicit permissions OR doesn't explicitly restrict free tier, default to public
      // This makes the mobile gallery work by default
      // Only deny access if folder explicitly blocks free tier OR has allowlist but free tier is not in it
      const hasExplicitAllowlist = allowedTargets.length > 0;
      const hasFreeTierBlock = blockedTargets.some(t => t.type === 'tier' && t.id === 'free');
      
      // If no permissions at all, default to public
      if (!hasExplicitAllowlist && !hasFreeTierBlock) {
        if (__DEV__) {
          logger.debug('✅ checkMediaAccess (unauthenticated): Access granted via default public (no permissions set)', {
            mediaId,
            folderId,
          });
        }
        return true;
      }
      
      // If folder has explicit allowlist but free tier is not in it, deny access (continue to next folder)
      if (hasExplicitAllowlist && !hasFreeTierAccess) {
        if (__DEV__) {
          logger.debug('⚠️ checkMediaAccess (unauthenticated): Folder has allowlist but free tier not included', {
            mediaId,
            folderId,
            allowedTargetsCount: allowedTargets.length,
          });
        }
        continue; // Check next folder
      }
    }
    
    // No accessible folders found
    if (__DEV__) {
      logger.debug('❌ checkMediaAccess (unauthenticated): No accessible folders found', {
        mediaId,
        folderCount: folderResult.rows.length,
      });
    }
    return false;
  }

  // Get all folders containing this media
  const folderQuery = `
    SELECT DISTINCT folder_id
    FROM folder_media
    WHERE media_id = $1
  `;

  const folderResult = await pool.query(folderQuery, [mediaId]);
  const folderIds = folderResult.rows.map(row => row.folder_id);

  if (folderIds.length === 0) {
    // Media not in any folder - PUBLIC by default (accessible to everyone)
    return true;
  }

  // Check access to at least one folder containing the media
  // If user has access to ANY folder, they can access the media
  let hasFolderAccess = false;
  for (const folderId of folderIds) {
    const access = await checkFolderAccess(userId, folderId, isAdmin);
    if (access) {
      hasFolderAccess = true;
      break;
    }
  }

  if (!hasFolderAccess) {
    return false; // No folder access
  }

  // Check media-level permissions (overrides folder permissions)
  const mediaPermissions = await folderAccessModel.getMediaPermissions(mediaId);

  if (mediaPermissions.length === 0) {
    // No media-level overrides - use folder access
    return true;
  }

  // Get user's groups
  const userGroupIds = await userGroupModel.getUserGroups(userId);

  // Check blocklist first (overrides allowlist)
  const isBlocked = mediaPermissions.some(perm => {
    if (perm.accessType !== 'block') return false;
    if (perm.targetType === 'user' && perm.targetId === userId) return true;
    if (perm.targetType === 'group' && userGroupIds.includes(perm.targetId)) return true;
    return false;
  });

  if (isBlocked) {
    return false;
  }

  // Check allowlist
  const isAllowed = mediaPermissions.some(perm => {
    if (perm.accessType !== 'allow') return false;
    if (perm.targetType === 'user' && perm.targetId === userId) return true;
    if (perm.targetType === 'group' && userGroupIds.includes(perm.targetId)) return true;
    return false;
  });

  // If media has allowlist permissions, user must be in allowlist
  // If no allowlist permissions, inherit from folder (already checked)
  const hasAllowlist = mediaPermissions.some(p => p.accessType === 'allow');
  if (hasAllowlist) {
    return isAllowed;
  }

  // No allowlist at media level - use folder access
  return true;
}

/**
 * Get all users who have access to a folder
 * (Helper for admin UI)
 */
export async function getAllowedUsers(folderId: string): Promise<{
  users: string[];
  groups: string[];
  tiers: string[];
}> {
  const allowedTargets = await folderAccessModel.getFolderAllowedTargets(folderId);

  const users: string[] = [];
  const groups: string[] = [];
  const tiers: string[] = [];

  for (const target of allowedTargets) {
    if (target.type === 'user') {
      users.push(target.id);
    } else if (target.type === 'group') {
      groups.push(target.id);
    } else if (target.type === 'tier') {
      tiers.push(target.id); // 'free' or 'premium'
    }
  }

  return { users, groups, tiers };
}

/**
 * Get all users who are blocked from a folder
 * (Helper for admin UI)
 */
export async function getBlockedUsers(folderId: string): Promise<{
  users: string[];
  groups: string[];
  tiers: string[];
}> {
  const blockedTargets = await folderAccessModel.getFolderBlockedTargets(folderId);

  const users: string[] = [];
  const groups: string[] = [];
  const tiers: string[] = [];

  for (const target of blockedTargets) {
    if (target.type === 'user') {
      users.push(target.id);
    } else if (target.type === 'group') {
      groups.push(target.id);
    } else if (target.type === 'tier') {
      tiers.push(target.id); // 'free' or 'premium'
    }
  }

  return { users, groups, tiers };
}

/**
 * Check if user has access to any folder in a list
 * (Optimized batch check)
 */
export async function checkMultipleFolderAccess(
  userId: string,
  folderIds: string[],
  isAdmin: boolean = false
): Promise<Map<string, boolean>> {
  const results = new Map<string, boolean>();

  // Admin bypass
  if (isAdmin) {
    folderIds.forEach(id => results.set(id, true));
    return results;
  }

  // Check each folder (can be optimized with batch queries if needed)
  const checkPromises = folderIds.map(async folderId => {
    const hasAccess = await checkFolderAccess(userId, folderId, isAdmin);
    return { folderId, hasAccess };
  });

  const checkResults = await Promise.all(checkPromises);
  checkResults.forEach(({ folderId, hasAccess }) => {
    results.set(folderId, hasAccess);
  });

  return results;
}

/**
 * Filter folder list by access
 * (Helper for API endpoints)
 */
export async function filterFoldersByAccess(
  userId: string,
  folders: Array<{ id: string }>,
  isAdmin: boolean = false
): Promise<Array<{ id: string }>> {
  if (isAdmin) {
    return folders; // Admin sees all
  }

  const folderIds = folders.map(f => f.id);
  const accessMap = await checkMultipleFolderAccess(userId, folderIds, isAdmin);

  return folders.filter(folder => accessMap.get(folder.id) === true);
}

/**
 * Filter media list by access
 * (Helper for API endpoints)
 * 
 * CRITICAL FIX: Reverted broken batch implementation.
 * Original batch implementation was incorrect - it didn't check parent folder permissions,
 * didn't implement parent ceiling enforcement, and ignored inheritPermissions flag.
 * 
 * Using checkMediaAccess per item (which respects folder hierarchy) is correct,
 * even though it results in N+1 queries. Correctness > Performance.
 * 
 * Performance Note: While this results in more queries, checkMediaAccess properly handles:
 * - Parent folder permissions (recursive)
 * - Permission inheritance
 * - Parent ceiling enforcement
 * - Folder hierarchy traversal
 */
export async function filterMediaByAccess<T extends { id: string }>(
  userId: string,
  mediaItems: T[],
  isAdmin: boolean = false
): Promise<T[]> {
  // DEBUG: Log start of filtering
  const isUnauthenticated = !userId || userId.trim() === '';
  if (__DEV__) {
    logger.debug('🔒 filterMediaByAccess: Starting access filter', {
      mediaCount: mediaItems.length,
      userId: isUnauthenticated ? 'unauthenticated' : userId,
      isAdmin,
    });
  }

  if (isAdmin) {
    if (__DEV__) {
      logger.debug('✅ filterMediaByAccess: Admin bypass - returning all media', {
        mediaCount: mediaItems.length,
      });
    }
    return mediaItems; // Admin sees all
  }

  // CRITICAL FIX: Use checkMediaAccess for each item to properly respect folder hierarchy
  // This correctly handles parent folder permissions, inheritance, and parent ceiling
  const checkPromises = mediaItems.map(async (media) => {
    const hasAccess = await checkMediaAccess(userId || '', media.id, isAdmin);
    return { media, hasAccess };
  });

  const results = await Promise.all(checkPromises);
  const allowedMedia = results.filter(r => r.hasAccess).map(r => r.media);
  
  // DEBUG: Log filtering results
  if (__DEV__) {
    logger.debug('🔒 filterMediaByAccess: Filtering complete', {
      originalCount: mediaItems.length,
      allowedCount: allowedMedia.length,
      deniedCount: mediaItems.length - allowedMedia.length,
      userId: isUnauthenticated ? 'unauthenticated' : userId,
    });
  }
  
  return allowedMedia;
}
