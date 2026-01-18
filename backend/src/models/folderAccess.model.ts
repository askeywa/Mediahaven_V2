import pool from '../config/database';
import logger from '../utils/logger';

export type AccessType = 'allow' | 'block';
export type TargetType = 'user' | 'group' | 'tier';

export interface FolderPermission {
  id: string;
  folderId: string;
  accessType: AccessType;
  targetType: TargetType;
  targetId: string;
  grantedBy: string;
  grantedAt: Date;
}

export interface MediaPermission {
  id: string;
  mediaId: string;
  accessType: AccessType;
  targetType: TargetType;
  targetId: string;
  grantedBy: string;
  grantedAt: Date;
}

export interface CreateFolderPermissionData {
  folderId: string;
  accessType: AccessType;
  targetType: TargetType;
  targetId: string;
}

export interface CreateMediaPermissionData {
  mediaId: string;
  accessType: AccessType;
  targetType: TargetType;
  targetId: string;
}

/**
 * Add folder permission
 */
export const addFolderPermission = async (
  data: CreateFolderPermissionData,
  adminId: string
): Promise<FolderPermission> => {
  const client = await pool.connect();
  try {
    const query = `
      INSERT INTO folder_access_permissions (
        folder_id, access_type, target_type, target_id, granted_by
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (folder_id, access_type, target_type, target_id) DO UPDATE
      SET granted_by = EXCLUDED.granted_by,
          granted_at = CURRENT_TIMESTAMP
      RETURNING *
    `;

    const values = [
      data.folderId,
      data.accessType,
      data.targetType,
      data.targetId,
      adminId,
    ];

    const result = await client.query(query, values);

    logger.info('Folder permission added', {
      folderId: data.folderId,
      accessType: data.accessType,
      targetType: data.targetType,
      targetId: data.targetId,
      adminId,
    });

    return mapDatabaseFolderPermissionToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Remove folder permission
 */
export const removeFolderPermission = async (
  folderId: string,
  accessType: AccessType,
  targetType: TargetType,
  targetId: string
): Promise<boolean> => {
  const query = `
    DELETE FROM folder_access_permissions
    WHERE folder_id = $1 
      AND access_type = $2 
      AND target_type = $3 
      AND target_id = $4
  `;

  const result = await pool.query(query, [folderId, accessType, targetType, targetId]);
  const deleted = (result.rowCount || 0) > 0;

  if (deleted) {
    logger.info('Folder permission removed', {
      folderId,
      accessType,
      targetType,
      targetId,
    });
  }

  return deleted;
};

/**
 * Get all permissions for a folder
 */
export const getFolderPermissions = async (
  folderId: string
): Promise<FolderPermission[]> => {
  const query = `
    SELECT *
    FROM folder_access_permissions
    WHERE folder_id = $1
    ORDER BY access_type, target_type, granted_at ASC
  `;

  const result = await pool.query(query, [folderId]);
  return result.rows.map(mapDatabaseFolderPermissionToModel);
};

/**
 * Get all allowed users/groups for a folder
 */
export const getFolderAllowedTargets = async (
  folderId: string
): Promise<Array<{ type: TargetType; id: string }>> => {
  const query = `
    SELECT target_type, target_id
    FROM folder_access_permissions
    WHERE folder_id = $1 AND access_type = 'allow'
  `;

  const result = await pool.query(query, [folderId]);
  const targets = result.rows.map(row => ({
    type: row.target_type as TargetType,
    id: row.target_id as string,
  }));
  
  // DEBUG: Log permission query
  if (process.env.NODE_ENV !== 'production') {
    logger.debug('📋 getFolderAllowedTargets: Query result', {
      folderId,
      targetCount: targets.length,
      targets: targets.map(t => `${t.type}:${t.id}`),
    });
  }
  
  return targets;
};

/**
 * Get all blocked users/groups for a folder
 */
export const getFolderBlockedTargets = async (
  folderId: string
): Promise<Array<{ type: TargetType; id: string }>> => {
  const query = `
    SELECT target_type, target_id
    FROM folder_access_permissions
    WHERE folder_id = $1 AND access_type = 'block'
  `;

  const result = await pool.query(query, [folderId]);
  const targets = result.rows.map(row => ({
    type: row.target_type as TargetType,
    id: row.target_id as string,
  }));
  
  // DEBUG: Log permission query
  if (process.env.NODE_ENV !== 'production') {
    logger.debug('📋 getFolderBlockedTargets: Query result', {
      folderId,
      targetCount: targets.length,
      targets: targets.map(t => `${t.type}:${t.id}`),
    });
  }
  
  return targets;
};

/**
 * Clear all permissions for a folder
 */
export const clearFolderPermissions = async (folderId: string): Promise<number> => {
  const query = `DELETE FROM folder_access_permissions WHERE folder_id = $1`;
  const result = await pool.query(query, [folderId]);
  const deleted = result.rowCount || 0;

  if (deleted > 0) {
    logger.info('Folder permissions cleared', { folderId, count: deleted });
  }

  return deleted;
};

/**
 * Bulk update folder permissions
 */
export const updateFolderPermissions = async (
  folderId: string,
  permissions: CreateFolderPermissionData[],
  adminId: string
): Promise<void> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Clear existing permissions
    await client.query('DELETE FROM folder_access_permissions WHERE folder_id = $1', [
      folderId,
    ]);

    // Insert new permissions
    for (const perm of permissions) {
      await client.query(
        `
        INSERT INTO folder_access_permissions (
          folder_id, access_type, target_type, target_id, granted_by
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
        [folderId, perm.accessType, perm.targetType, perm.targetId, adminId]
      );
    }

    await client.query('COMMIT');

    logger.info('Folder permissions updated', {
      folderId,
      permissionCount: permissions.length,
      adminId,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Add media permission
 */
export const addMediaPermission = async (
  data: CreateMediaPermissionData,
  adminId: string
): Promise<MediaPermission> => {
  const client = await pool.connect();
  try {
    const query = `
      INSERT INTO media_access_permissions (
        media_id, access_type, target_type, target_id, granted_by
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (media_id, access_type, target_type, target_id) DO UPDATE
      SET granted_by = EXCLUDED.granted_by,
          granted_at = CURRENT_TIMESTAMP
      RETURNING *
    `;

    const values = [
      data.mediaId,
      data.accessType,
      data.targetType,
      data.targetId,
      adminId,
    ];

    const result = await client.query(query, values);

    logger.info('Media permission added', {
      mediaId: data.mediaId,
      accessType: data.accessType,
      targetType: data.targetType,
      targetId: data.targetId,
      adminId,
    });

    return mapDatabaseMediaPermissionToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Get all permissions for a media item
 */
export const getMediaPermissions = async (
  mediaId: string
): Promise<MediaPermission[]> => {
  const query = `
    SELECT *
    FROM media_access_permissions
    WHERE media_id = $1
    ORDER BY access_type, target_type, granted_at ASC
  `;

  const result = await pool.query(query, [mediaId]);
  return result.rows.map(mapDatabaseMediaPermissionToModel);
};

/**
 * Remove media permission
 */
export const removeMediaPermission = async (
  mediaId: string,
  accessType: AccessType,
  targetType: TargetType,
  targetId: string
): Promise<boolean> => {
  const query = `
    DELETE FROM media_access_permissions
    WHERE media_id = $1 
      AND access_type = $2 
      AND target_type = $3 
      AND target_id = $4
  `;

  const result = await pool.query(query, [mediaId, accessType, targetType, targetId]);
  const deleted = (result.rowCount || 0) > 0;

  if (deleted) {
    logger.info('Media permission removed', {
      mediaId,
      accessType,
      targetType,
      targetId,
    });
  }

  return deleted;
};

/**
 * Clear all permissions for a media item
 */
export const clearMediaPermissions = async (mediaId: string): Promise<number> => {
  const query = `DELETE FROM media_access_permissions WHERE media_id = $1`;
  const result = await pool.query(query, [mediaId]);
  const deleted = result.rowCount || 0;

  if (deleted > 0) {
    logger.info('Media permissions cleared', { mediaId, count: deleted });
  }

  return deleted;
};

/**
 * Map database row to FolderPermission model
 */
function mapDatabaseFolderPermissionToModel(
  row: Record<string, unknown>
): FolderPermission {
  return {
    id: row.id as string,
    folderId: row.folder_id as string,
    accessType: row.access_type as AccessType,
    targetType: row.target_type as TargetType,
    targetId: row.target_id as string,
    grantedBy: row.granted_by as string,
    grantedAt: row.granted_at as Date,
  };
}

/**
 * Map database row to MediaPermission model
 */
function mapDatabaseMediaPermissionToModel(
  row: Record<string, unknown>
): MediaPermission {
  return {
    id: row.id as string,
    mediaId: row.media_id as string,
    accessType: row.access_type as AccessType,
    targetType: row.target_type as TargetType,
    targetId: row.target_id as string,
    grantedBy: row.granted_by as string,
    grantedAt: row.granted_at as Date,
  };
}
