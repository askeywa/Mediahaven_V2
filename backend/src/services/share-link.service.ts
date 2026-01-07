import pool from '../config/database';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import logger from '../utils/logger';

export interface CreateShareLinkDTO {
  folderId: string;
  expiresAt: Date;
  maxUses?: number;
  password?: string;
  canDownload?: boolean;
  canViewSubfolder?: boolean;
}

export class ShareLinkService {
  /**
   * Create share link
   */
  async createShareLink(data: CreateShareLinkDTO, adminId: string): Promise<any> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Generate secure token
      const token = crypto.randomBytes(32).toString('hex');

      // Hash password if provided
      let passwordHash: string | null = null;
      if (data.password) {
        passwordHash = await bcrypt.hash(data.password, 10);
      }

      // Insert share link
      const result = await client.query(
        `
        INSERT INTO folder_share_links (
          folder_id, token, password_hash, max_uses,
          expires_at, can_download, can_view_subfolder, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
      `,
        [
          data.folderId,
          token,
          passwordHash,
          data.maxUses || null,
          data.expiresAt,
          data.canDownload !== false, // Default true
          data.canViewSubfolder !== false, // Default true
          adminId,
        ]
      );

      await client.query('COMMIT');

      const shareLink = result.rows[0];
      // Don't return password hash
      delete shareLink.password_hash;

      return shareLink;
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error creating share link:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get share link by token
   */
  async getShareLinkByToken(token: string): Promise<any | null> {
    const result = await pool.query(
      `
      SELECT 
        sl.*,
        f.name as folder_name,
        f.visibility as folder_visibility
      FROM folder_share_links sl
      INNER JOIN folders f ON sl.folder_id = f.id
      WHERE sl.token = $1
        AND sl.expires_at > CURRENT_TIMESTAMP
        AND (sl.max_uses IS NULL OR sl.current_uses < sl.max_uses)
        AND f.is_deleted = false
    `,
      [token]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const shareLink = result.rows[0];
    delete shareLink.password_hash;

    return shareLink;
  }

  /**
   * Verify share link password
   */
  async verifyPassword(token: string, password: string): Promise<boolean> {
    const result = await pool.query(
      'SELECT password_hash FROM folder_share_links WHERE token = $1',
      [token]
    );

    if (result.rows.length === 0 || !result.rows[0].password_hash) {
      return false;
    }

    return await bcrypt.compare(password, result.rows[0].password_hash);
  }

  /**
   * Record share link access
   */
  async recordAccess(
    token: string,
    ipAddress?: string
  ): Promise<{ canAccess: boolean; shareLink: any | null }> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const shareLink = await this.getShareLinkByToken(token);

      if (!shareLink) {
        await client.query('ROLLBACK');
        return { canAccess: false, shareLink: null };
      }

      // Check if password required
      const hasPassword = await pool.query(
        'SELECT password_hash IS NOT NULL as has_password FROM folder_share_links WHERE token = $1',
        [token]
      );

      if (hasPassword.rows[0].has_password) {
        // Password verification should be done separately
        await client.query('ROLLBACK');
        return { canAccess: false, shareLink: null };
      }

      // Update access count
      await client.query(
        `
        UPDATE folder_share_links
        SET 
          current_uses = current_uses + 1,
          view_count = view_count + 1,
          last_accessed_at = CURRENT_TIMESTAMP,
          last_accessed_ip = $1
        WHERE token = $2
      `,
        [ipAddress || null, token]
      );

      await client.query('COMMIT');

      return { canAccess: true, shareLink };
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error recording share link access:', error);
      return { canAccess: false, shareLink: null };
    } finally {
      client.release();
    }
  }

  /**
   * Get share links for a folder
   */
  async getShareLinksByFolder(folderId: string, adminId: string): Promise<any[]> {
    const result = await pool.query(
      `
      SELECT 
        id, token, max_uses, current_uses, expires_at,
        can_download, can_view_subfolder, view_count,
        last_accessed_at, created_at
      FROM folder_share_links
      WHERE folder_id = $1 AND created_by = $2
      ORDER BY created_at DESC
    `,
      [folderId, adminId]
    );

    return result.rows;
  }

  /**
   * Delete share link
   */
  async deleteShareLink(shareLinkId: string, adminId: string): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Verify ownership
      const check = await client.query(
        'SELECT id FROM folder_share_links WHERE id = $1 AND created_by = $2',
        [shareLinkId, adminId]
      );

      if (check.rows.length === 0) {
        throw new Error('Share link not found or access denied');
      }

      await client.query('DELETE FROM folder_share_links WHERE id = $1', [shareLinkId]);

      await client.query('COMMIT');
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error deleting share link:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get folder content via share link
   */
  async getFolderContentByShareLink(token: string): Promise<any | null> {
    const shareLink = await this.getShareLinkByToken(token);

    if (!shareLink) {
      return null;
    }

    // Get folder with media
    const folderResult = await pool.query(
      `
      SELECT 
        f.*,
        fs.media_count,
        fs.subfolder_count
      FROM folders f
      LEFT JOIN folder_stats fs ON f.id = fs.folder_id
      WHERE f.id = $1 AND f.is_deleted = false
    `,
      [shareLink.folder_id]
    );

    if (folderResult.rows.length === 0) {
      return null;
    }

    const folder = folderResult.rows[0];

    // Get media in folder
    const mediaResult = await pool.query(
      `
      SELECT 
        m.*,
        fm.display_order
      FROM media_content m
      INNER JOIN folder_media fm ON m.id = fm.media_id
      WHERE fm.folder_id = $1
      ORDER BY fm.display_order, m.created_at DESC
    `,
      [shareLink.folder_id]
    );

    // Get subfolders if allowed
    let subfolders: any[] = [];
    if (shareLink.can_view_subfolder) {
      const subfoldersResult = await pool.query(
        `
        SELECT 
          f.*,
          fs.media_count,
          fs.subfolder_count
        FROM folders f
        LEFT JOIN folder_stats fs ON f.id = fs.folder_id
        WHERE f.parent_id = $1
          AND f.is_deleted = false
          AND f.visibility != 'restricted'
        ORDER BY f.display_order, f.name
      `,
        [shareLink.folder_id]
      );
      subfolders = subfoldersResult.rows;
    }

    return {
      folder,
      media: mediaResult.rows,
      subfolders,
      shareLink: {
        canDownload: shareLink.can_download,
        canViewSubfolder: shareLink.can_view_subfolder,
        expiresAt: shareLink.expires_at,
        maxUses: shareLink.max_uses,
        currentUses: shareLink.current_uses,
      },
    };
  }
}

export const shareLinkService = new ShareLinkService();

