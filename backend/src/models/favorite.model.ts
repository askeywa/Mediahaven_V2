import pool from '../config/database';
import logger from '../utils/logger';

export interface Favorite {
  id: string;
  userId: string;
  mediaId: string;
  addedAt: Date;
}

export async function addFavorite(
  userId: string,
  mediaId: string
): Promise<Favorite> {
  try {
    const result = await pool.query(
      `INSERT INTO user_favorites (user_id, media_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, media_id) DO NOTHING
       RETURNING *`,
      [userId, mediaId]
    );

    if (result.rows.length === 0) {
      // Already exists, return existing
      const existing = await pool.query(
        'SELECT * FROM user_favorites WHERE user_id = $1 AND media_id = $2',
        [userId, mediaId]
      );
      return existing.rows[0];
    }

    logger.info(`✅ Favorite added: user ${userId} -> media ${mediaId}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to add favorite:', error);
    throw error;
  }
}

export async function removeFavorite(
  userId: string,
  mediaId: string
): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM user_favorites WHERE user_id = $1 AND media_id = $2',
      [userId, mediaId]
    );
    logger.info(`✅ Favorite removed: user ${userId} -> media ${mediaId}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to remove favorite:', error);
    throw error;
  }
}

export async function getUserFavorites(
  userId: string,
  limit: number = 20,
  offset: number = 0
): Promise<{ favorites: Favorite[]; total: number }> {
  try {
    // Get total count
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM user_favorites WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get favorites with pagination
    const result = await pool.query(
      `SELECT * FROM user_favorites
       WHERE user_id = $1
       ORDER BY added_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    return {
      favorites: result.rows,
      total,
    };
  } catch (error) {
    logger.error('Failed to get user favorites:', error);
    throw error;
  }
}

export async function isFavorite(
  userId: string,
  mediaId: string
): Promise<boolean> {
  try {
    const result = await pool.query(
      'SELECT 1 FROM user_favorites WHERE user_id = $1 AND media_id = $2',
      [userId, mediaId]
    );
    return result.rows.length > 0;
  } catch (error) {
    logger.error('Failed to check favorite:', error);
    throw error;
  }
}

