import pool from '../config/database';
import logger from '../utils/logger';
import { cacheService } from './cache.service';

export interface FolderTreeNode {
  id: string;
  name: string;
  slug: string;
  description?: string;
  color?: string;
  parentId?: string;
  path: string;
  depth: number;
  displayOrder: number;
  visibility: string;
  allowedUserTiers: string[];
  mediaCount?: number;
  subfolderCount?: number;
  totalSize?: number;
  children: FolderTreeNode[];
}

export interface CreateFolderDTO {
  name: string;
  description?: string;
  parentId?: string;
  visibility?: string;
  allowedUserTiers?: string[];
  color?: string;
  defaultSortField?: string;
  defaultSortDirection?: 'ASC' | 'DESC';
}

export interface UpdateFolderDTO {
  name?: string;
  description?: string;
  parentId?: string;
  visibility?: string;
  allowedUserTiers?: string[];
  color?: string;
  defaultSortField?: string;
  defaultSortDirection?: 'ASC' | 'DESC';
  scheduledVisibleAt?: Date;
  scheduledHiddenAt?: Date;
  inheritPermissions?: boolean;
}

export interface AuditLogData {
  adminId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  changes: any;
  metadata?: any;
}

export class FolderService {
  /**
   * Get full folder tree with caching
   */
  async getFolderTree(adminId: string): Promise<FolderTreeNode[]> {
    // Try cache first
    const cached = await cacheService.getFolderTree(adminId);
    if (cached) {
      return cached;
    }

    try {
      // Check if is_deleted column exists
      const columnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'folders' AND column_name = 'is_deleted'
      `);
      const hasIsDeletedColumn = columnCheck.rows.length > 0;

      // Build WHERE clause based on column existence
      const whereClause = hasIsDeletedColumn 
        ? 'WHERE (f.is_deleted = false OR f.is_deleted IS NULL)'
        : 'WHERE 1=1';

      // Build subfolder_count subquery
      const subfolderWhere = hasIsDeletedColumn
        ? 'WHERE sf.parent_id = f.id AND (sf.is_deleted = false OR sf.is_deleted IS NULL)'
        : 'WHERE sf.parent_id = f.id';

      // Check if media_content has is_deleted column
      const mediaColumnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'media_content' AND column_name = 'is_deleted'
      `);
      const hasMediaIsDeletedColumn = mediaColumnCheck.rows.length > 0;

      // Build total_size subquery
      const mediaWhere = hasMediaIsDeletedColumn
        ? 'WHERE fm.folder_id = f.id AND (mc.is_deleted = false OR mc.is_deleted IS NULL)'
        : 'WHERE fm.folder_id = f.id';

      const query = `
        SELECT 
          f.*,
          COALESCE((
            SELECT COUNT(*)::int
            FROM folder_media fm
            WHERE fm.folder_id = f.id
          ), 0) as media_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM folders sf
            ${subfolderWhere}
          ), 0) as subfolder_count,
          COALESCE((
            SELECT SUM(COALESCE(mc.file_size, 0))::bigint
            FROM folder_media fm
            JOIN media_content mc ON fm.media_id = mc.id
            ${mediaWhere}
          ), 0) as total_size
        FROM folders f
        ${whereClause}
        ORDER BY f.path, f.display_order
      `;

      const result = await pool.query(query);

      const tree = this.buildTree(result.rows);

      // Cache for 5 minutes
      await cacheService.setFolderTree(adminId, tree);

      return tree;
    } catch (error: any) {
      logger.error('Error in getFolderTree:', error);
      throw error;
    }
  }

  /**
   * Build hierarchical tree structure
   */
  private buildTree(flatList: any[]): FolderTreeNode[] {
    const map = new Map<string, FolderTreeNode>();
    const roots: FolderTreeNode[] = [];

    // Create map of all nodes
    flatList.forEach((item) => {
      map.set(item.id, {
        id: item.id,
        name: item.name,
        slug: item.slug,
        description: item.description,
        color: item.color,
        parentId: item.parent_id,
        path: item.path,
        depth: item.depth,
        displayOrder: item.display_order,
        visibility: item.visibility,
        allowedUserTiers: item.allowed_user_tiers || [],
        mediaCount: item.media_count || 0,
        subfolderCount: item.subfolder_count || 0,
        totalSize: item.total_size || 0,
        children: [],
      });
    });

    // Build tree structure
    flatList.forEach((item) => {
      const node = map.get(item.id)!;
      if (item.parent_id) {
        const parent = map.get(item.parent_id);
        if (parent) {
          parent.children.push(node);
        }
      } else {
        roots.push(node);
      }
    });

    // Sort children by display_order
    const sortChildren = (nodes: FolderTreeNode[]) => {
      nodes.sort((a, b) => a.displayOrder - b.displayOrder);
      nodes.forEach((node) => {
        if (node.children.length > 0) {
          sortChildren(node.children);
        }
      });
    };

    sortChildren(roots);

    return roots;
  }

  /**
   * Get folder by ID
   */
  async getFolderById(folderId: string): Promise<any | null> {
    try {
      // Try cache first
      const cached = await cacheService.getFolderMetadata(folderId);
      if (cached) {
        return cached;
      }

      // Check if is_deleted column exists
      const columnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'folders' AND column_name = 'is_deleted'
      `);
      const hasIsDeletedColumn = columnCheck.rows.length > 0;

      // Check if media_content has is_deleted column
      const mediaColumnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'media_content' AND column_name = 'is_deleted'
      `);
      const hasMediaIsDeletedColumn = mediaColumnCheck.rows.length > 0;

      // Build WHERE clause based on column existence
      const whereClause = hasIsDeletedColumn 
        ? 'WHERE f.id = $1 AND (f.is_deleted = false OR f.is_deleted IS NULL)'
        : 'WHERE f.id = $1';

      // Build total_size subquery
      const mediaWhere = hasMediaIsDeletedColumn
        ? 'WHERE fm.folder_id = f.id AND (mc.is_deleted = false OR mc.is_deleted IS NULL)'
        : 'WHERE fm.folder_id = f.id';

      const subfolderWhereClause = hasIsDeletedColumn
        ? 'WHERE sf.parent_id = f.id AND (sf.is_deleted = false OR sf.is_deleted IS NULL)'
        : 'WHERE sf.parent_id = f.id';

      const query = `
      SELECT 
        f.*,
        COALESCE((
          SELECT COUNT(*)::int
          FROM folder_media fm
          WHERE fm.folder_id = f.id
        ), 0) as media_count,
        COALESCE((
          SELECT COUNT(*)::int
          FROM folders sf
          ${subfolderWhereClause}
        ), 0) as subfolder_count,
        COALESCE((
          SELECT SUM(COALESCE(mc.file_size, 0))::bigint
          FROM folder_media fm
          JOIN media_content mc ON fm.media_id = mc.id
          ${mediaWhere}
        ), 0) as total_size
      FROM folders f
      ${whereClause}
    `;

      const result = await pool.query(query, [folderId]);

      if (result.rows.length === 0) {
        return null;
      }

      const folder = result.rows[0];
      
      // Transform snake_case to camelCase for frontend
      const transformedFolder = {
        id: folder.id,
        name: folder.name,
        slug: folder.slug,
        description: folder.description,
        color: folder.color,
        parentId: folder.parent_id,
        path: folder.path,
        depth: folder.depth,
        displayOrder: folder.display_order,
        visibility: folder.visibility,
        allowedUserTiers: folder.allowed_user_tiers || [],
        scheduledVisibleAt: folder.scheduled_visible_at,
        scheduledHiddenAt: folder.scheduled_hidden_at,
        watermarkEnabled: folder.watermark_enabled || false,
        watermarkConfig: folder.watermark_config,
        inheritPermissions: folder.inherit_permissions || false,
        isArchived: folder.is_archived || false,
        archivedAt: folder.archived_at,
        createdAt: folder.created_at,
        updatedAt: folder.updated_at,
        mediaCount: folder.media_count || 0,
        subfolderCount: folder.subfolder_count || 0,
        totalSize: folder.total_size || 0,
        defaultSortField: folder.default_sort_field || 'created_at',
        defaultSortDirection: folder.default_sort_direction || 'DESC',
      };
      
      await cacheService.setFolderMetadata(folderId, transformedFolder);

      return transformedFolder;
    } catch (error: any) {
      logger.error('Error in getFolderById:', {
        folderId,
        error: error.message,
        stack: error.stack,
      });
      throw new Error(`Failed to fetch folder ${folderId}: ${error.message}`);
    }
  }

  /**
   * Create folder with validation
   */
  async createFolder(data: CreateFolderDTO, adminId: string): Promise<any> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Generate slug
      const slug = await this.generateUniqueSlug(data.name, data.parentId || null, client);

      // Get parent path and depth if parent exists
      let parentPath = '';
      let parentDepth = -1;

      if (data.parentId) {
        const parentCheck = await client.query(
          'SELECT id, depth, path FROM folders WHERE id = $1 AND is_deleted = false',
          [data.parentId]
        );

        if (parentCheck.rows.length === 0) {
          throw new Error('Parent folder not found');
        }

        if (parentCheck.rows[0].depth >= 6) {
          throw new Error('Maximum folder depth (7) exceeded');
        }

        parentPath = parentCheck.rows[0].path || '';
        parentDepth = parentCheck.rows[0].depth ?? -1;
      }

      // Calculate path and depth manually if triggers don't exist
      const newDepth = parentDepth + 1;
      // Handle NULL or empty parent path properly
      const newPath = data.parentId && parentPath
        ? `${parentPath}.${slug}`
        : slug;

      // Get next display_order for this parent
      const displayOrderResult = await client.query(
        `SELECT COALESCE(MAX(display_order), -1) + 1 as next_order 
         FROM folders 
         WHERE parent_id IS NOT DISTINCT FROM $1 AND is_deleted = false`,
        [data.parentId || null]
      );
      const displayOrder = displayOrderResult.rows[0].next_order;

      const result = await client.query(
        `
        INSERT INTO folders (
          name, slug, description, parent_id, visibility,
          allowed_user_tiers, created_by, color, 
          default_sort_field, default_sort_direction,
          path, depth, display_order
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *
      `,
        [
          data.name,
          slug,
          data.description || null,
          data.parentId || null,
          data.visibility || 'public',
          data.allowedUserTiers || ['free', 'premium'],
          adminId,
          data.color || null,
          data.defaultSortField || 'created_at',
          data.defaultSortDirection || 'DESC',
          newPath,
          newDepth,
          displayOrder,
        ]
      );

      const folder = result.rows[0];

      // Log audit
      await this.logAudit(client, {
        adminId,
        action: 'create_folder',
        resourceType: 'folder',
        resourceId: folder.id,
        changes: { created: folder },
      });

      await client.query('COMMIT');

      // Invalidate cache
      await cacheService.invalidateFolderTree();

      // Transform folder to match frontend expectations
      const transformedFolder = {
        id: folder.id,
        name: folder.name,
        slug: folder.slug,
        description: folder.description,
        color: folder.color,
        parentId: folder.parent_id,
        path: folder.path,
        depth: folder.depth,
        displayOrder: folder.display_order,
        visibility: folder.visibility,
        allowedUserTiers: folder.allowed_user_tiers || [],
        mediaCount: 0,
        subfolderCount: 0,
        totalSize: 0,
        createdAt: folder.created_at,
        updatedAt: folder.updated_at,
      };

      logger.info('Folder created successfully:', { 
        folderId: folder.id, 
        name: folder.name,
        path: folder.path,
        depth: folder.depth,
        displayOrder: folder.display_order
      });

      return transformedFolder;
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error creating folder:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Update folder
   */
  async updateFolder(folderId: string, data: UpdateFolderDTO, adminId: string): Promise<any> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get current folder
      const current = await client.query('SELECT * FROM folders WHERE id = $1', [folderId]);

      if (current.rows.length === 0) {
        throw new Error('Folder not found');
      }

      const currentFolder = current.rows[0];
      const changes: any = {};

      // Build update query dynamically
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (data.name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(data.name);
        changes.name = { from: currentFolder.name, to: data.name };

        // Update slug if name changed
        const newSlug = await this.generateUniqueSlug(
          data.name,
          currentFolder.parent_id,
          client,
          folderId
        );
        updates.push(`slug = $${paramIndex++}`);
        values.push(newSlug);
      }

      if (data.description !== undefined) {
        updates.push(`description = $${paramIndex++}`);
        values.push(data.description);
        changes.description = { from: currentFolder.description, to: data.description };
      }

      if (data.parentId !== undefined && data.parentId !== currentFolder.parent_id) {
        // Validate parent change
        if (data.parentId) {
          const parentCheck = await client.query(
            'SELECT depth FROM folders WHERE id = $1 AND is_deleted = false',
            [data.parentId]
          );

          if (parentCheck.rows.length === 0) {
            throw new Error('Parent folder not found');
          }

          if (parentCheck.rows[0].depth >= 6) {
            throw new Error('Maximum folder depth (7) exceeded');
          }

          // Check for circular reference
          const circularCheck = await client.query(
            `
            SELECT EXISTS(
              SELECT 1 FROM folders 
              WHERE id = $1 
              AND path <@ (SELECT path FROM folders WHERE id = $2)
            ) as is_circular
          `,
            [data.parentId, folderId]
          );

          if (circularCheck.rows[0].is_circular) {
            throw new Error('Cannot create circular reference');
          }
        }

        updates.push(`parent_id = $${paramIndex++}`);
        values.push(data.parentId);
        changes.parentId = { from: currentFolder.parent_id, to: data.parentId };
      }

      if (data.visibility !== undefined) {
        updates.push(`visibility = $${paramIndex++}`);
        values.push(data.visibility);
        changes.visibility = { from: currentFolder.visibility, to: data.visibility };
      }

      if (data.allowedUserTiers !== undefined) {
        updates.push(`allowed_user_tiers = $${paramIndex++}`);
        values.push(data.allowedUserTiers);
        changes.allowedUserTiers = { from: currentFolder.allowed_user_tiers, to: data.allowedUserTiers };
      }

      if (data.color !== undefined) {
        updates.push(`color = $${paramIndex++}`);
        values.push(data.color);
        changes.color = { from: currentFolder.color, to: data.color };
      }

      if (data.defaultSortField !== undefined) {
        updates.push(`default_sort_field = $${paramIndex++}`);
        values.push(data.defaultSortField);
      }

      if (data.defaultSortDirection !== undefined) {
        updates.push(`default_sort_direction = $${paramIndex++}`);
        values.push(data.defaultSortDirection);
      }

      if (data.scheduledVisibleAt !== undefined) {
        updates.push(`scheduled_visible_at = $${paramIndex++}`);
        values.push(data.scheduledVisibleAt);
      }

      if (data.scheduledHiddenAt !== undefined) {
        updates.push(`scheduled_hidden_at = $${paramIndex++}`);
        values.push(data.scheduledHiddenAt);
      }

      if (data.inheritPermissions !== undefined) {
        updates.push(`inherit_permissions = $${paramIndex++}`);
        values.push(data.inheritPermissions);
        changes.inheritPermissions = { from: currentFolder.inherit_permissions || false, to: data.inheritPermissions };
      }

      if (updates.length === 0) {
        await client.query('ROLLBACK');
        return currentFolder;
      }

      updates.push(`updated_by = $${paramIndex++}`);
      values.push(adminId);
      values.push(folderId);

      const result = await client.query(
        `
        UPDATE folders 
        SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING *
      `,
        values
      );

      const folder = result.rows[0];

      // Log audit
      await this.logAudit(client, {
        adminId,
        action: 'update_folder',
        resourceType: 'folder',
        resourceId: folderId,
        changes,
      });

      await client.query('COMMIT');

      // Invalidate cache
      await cacheService.invalidateFolderTree();
      await cacheService.invalidateFolderMetadata(folderId);

      return folder;
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error updating folder:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Delete folder (soft delete)
   */
  async deleteFolder(folderId: string, adminId: string): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Check if folder exists
      const folderCheck = await client.query(
        'SELECT id FROM folders WHERE id = $1 AND is_deleted = false',
        [folderId]
      );

      if (folderCheck.rows.length === 0) {
        throw new Error('Folder not found');
      }

      // Soft delete folder
      await client.query(
        `
        UPDATE folders 
        SET 
          is_deleted = true,
          deleted_at = CURRENT_TIMESTAMP,
          deleted_by = $1
        WHERE id = $2 OR path <@ (SELECT path FROM folders WHERE id = $2)
      `,
        [adminId, folderId]
      );

      // Log audit
      await this.logAudit(client, {
        adminId,
        action: 'delete_folder',
        resourceType: 'folder',
        resourceId: folderId,
        changes: { deleted: true },
      });

      await client.query('COMMIT');

      // Invalidate cache
      await cacheService.invalidateFolderTree();
      await cacheService.invalidateFolderMetadata(folderId);
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error deleting folder:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Bulk move folders
   */
  async bulkMove(
    folderIds: string[],
    newParentId: string | null,
    adminId: string
  ): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Validate no circular references
      if (newParentId) {
        const validation = await client.query(
          `
          SELECT EXISTS(
            SELECT 1 FROM folders 
            WHERE id = $1 
            AND path <@ ANY(
              SELECT path FROM folders WHERE id = ANY($2)
            )
          ) as is_circular
        `,
          [newParentId, folderIds]
        );

        if (validation.rows[0].is_circular) {
          throw new Error('Cannot create circular reference');
        }

        // Check depth
        const parentDepth = await client.query(
          'SELECT depth FROM folders WHERE id = $1',
          [newParentId]
        );

        if (parentDepth.rows.length > 0 && parentDepth.rows[0].depth >= 6) {
          throw new Error('Maximum folder depth (7) exceeded');
        }
      }

      // Move folders
      await client.query(
        `
        UPDATE folders 
        SET parent_id = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
        WHERE id = ANY($3)
      `,
        [newParentId, adminId, folderIds]
      );

      // Log audit
      await this.logAudit(client, {
        adminId,
        action: 'bulk_move_folders',
        resourceType: 'folder',
        changes: { folderIds, newParentId },
      });

      await client.query('COMMIT');

      // Invalidate cache
      await cacheService.invalidateFolderTree();
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error bulk moving folders:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Archive folder
   */
  async archiveFolder(folderId: string, adminId: string): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(
        `
        UPDATE folders 
        SET 
          is_archived = true,
          archived_at = CURRENT_TIMESTAMP,
          archived_by = $1,
          visibility = 'archived'
        WHERE id = $2
      `,
        [adminId, folderId]
      );

      // Log audit
      await this.logAudit(client, {
        adminId,
        action: 'archive_folder',
        resourceType: 'folder',
        resourceId: folderId,
        changes: { archived: true },
      });

      await client.query('COMMIT');

      await cacheService.invalidateFolderTree();
      await cacheService.invalidateFolderMetadata(folderId);
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error archiving folder:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Restore folder from archive
   */
  async restoreFolder(folderId: string, adminId: string): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(
        `
        UPDATE folders 
        SET 
          is_archived = false,
          archived_at = NULL,
          archived_by = NULL,
          visibility = 'public'
        WHERE id = $1
      `,
        [folderId]
      );

      await this.logAudit(client, {
        adminId,
        action: 'restore_folder',
        resourceType: 'folder',
        resourceId: folderId,
        changes: { restored: true },
      });

      await client.query('COMMIT');

      await cacheService.invalidateFolderTree();
      await cacheService.invalidateFolderMetadata(folderId);
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error restoring folder:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get archived folders
   */
  async getArchivedFolders(_adminId: string): Promise<any[]> {
    const result = await pool.query(
      `
      SELECT 
        f.*,
        COALESCE((
          SELECT COUNT(*)::int
          FROM folder_media fm
          WHERE fm.folder_id = f.id
        ), 0) as media_count,
        COALESCE((
          SELECT COUNT(*)::int
          FROM folders sf
          WHERE sf.parent_id = f.id AND (sf.is_deleted = false OR sf.is_deleted IS NULL)
        ), 0) as subfolder_count,
        COALESCE((
          SELECT SUM(COALESCE(mc.file_size, 0))::bigint
          FROM folder_media fm
          JOIN media_content mc ON fm.media_id = mc.id
          WHERE fm.folder_id = f.id
            AND (mc.is_deleted = false OR mc.is_deleted IS NULL)
        ), 0) as total_size
      FROM folders f
      WHERE f.is_archived = true AND (f.is_deleted = false OR f.is_deleted IS NULL)
      ORDER BY f.archived_at DESC
    `
    );

    // Transform to camelCase
    return result.rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      color: row.color,
      parentId: row.parent_id,
      path: row.path,
      depth: row.depth,
      displayOrder: row.display_order,
      visibility: row.visibility,
      allowedUserTiers: row.allowed_user_tiers || [],
      scheduledVisibleAt: row.scheduled_visible_at,
      scheduledHiddenAt: row.scheduled_hidden_at,
      watermarkEnabled: row.watermark_enabled || false,
      watermarkConfig: row.watermark_config,
      inheritPermissions: row.inherit_permissions || false,
      isArchived: row.is_archived || false,
      archivedAt: row.archived_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      mediaCount: row.media_count || 0,
      subfolderCount: row.subfolder_count || 0,
      totalSize: row.total_size || 0,
      defaultSortField: row.default_sort_field || 'created_at',
      defaultSortDirection: row.default_sort_direction || 'DESC',
    }));
  }

  /**
   * Apply permissions to all children
   */
  async applyPermissionsToChildren(folderId: string, adminId: string): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get parent folder settings
      const parent = await client.query('SELECT * FROM folders WHERE id = $1', [folderId]);

      if (parent.rows.length === 0) {
        throw new Error('Folder not found');
      }

      const settings = parent.rows[0];

      // Update all descendants
      await client.query(
        `
        UPDATE folders 
        SET 
          visibility = $1,
          allowed_user_tiers = $2,
          watermark_enabled = $3,
          watermark_config = $4,
          updated_by = $5
        WHERE path <@ (SELECT path FROM folders WHERE id = $6)
          AND id != $6
          AND inherit_permissions = true
      `,
        [
          settings.visibility,
          settings.allowed_user_tiers,
          settings.watermark_enabled,
          settings.watermark_config,
          adminId,
          folderId,
        ]
      );

      await this.logAudit(client, {
        adminId,
        action: 'apply_permissions_to_children',
        resourceType: 'folder',
        resourceId: folderId,
        changes: { applied: true },
      });

      await client.query('COMMIT');

      await cacheService.invalidateFolderTree();
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error applying permissions to children:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Reorder folders
   */
  async reorderFolders(
    folderOrders: Array<{ folderId: string; displayOrder: number }>,
    adminId: string
  ): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      for (const { folderId, displayOrder } of folderOrders) {
        await client.query(
          'UPDATE folders SET display_order = $1, updated_by = $2 WHERE id = $3',
          [displayOrder, adminId, folderId]
        );
      }

      await this.logAudit(client, {
        adminId,
        action: 'reorder_folders',
        resourceType: 'folder',
        changes: { folderOrders },
      });

      await client.query('COMMIT');

      await cacheService.invalidateFolderTree();
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error reordering folders:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Generate unique slug
   */
  private async generateUniqueSlug(
    name: string,
    parentId: string | null,
    client: any,
    excludeId?: string
  ): Promise<string> {
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    let slug = baseSlug;
    let counter = 1;

    while (true) {
      let query = 'SELECT id FROM folders WHERE slug = $1 AND parent_id';
      const params: any[] = [slug];

      if (parentId === null) {
        query += ' IS NULL';
      } else {
        query += ' = $2';
        params.push(parentId);
      }

      if (excludeId) {
        query += ` AND id != $${params.length + 1}`;
        params.push(excludeId);
      }

      const result = await client.query(query, params);

      if (result.rows.length === 0) {
        return slug;
      }

      slug = `${baseSlug}-${counter++}`;
    }
  }

  /**
   * Log audit entry
   */
  private async logAudit(client: any, data: AuditLogData): Promise<void> {
    try {
      await client.query(
        `
        INSERT INTO audit_logs (admin_id, action, resource_type, resource_id, changes, metadata)
        VALUES ($1, $2, $3, $4, $5, $6)
      `,
        [
          data.adminId,
          data.action,
          data.resourceType,
          data.resourceId || null,
          JSON.stringify(data.changes),
          data.metadata ? JSON.stringify(data.metadata) : null,
        ]
      );
    } catch (error) {
      logger.error('Error logging audit:', error);
      // Don't throw - audit logging failure shouldn't break the operation
    }
  }
}

export const folderService = new FolderService();

