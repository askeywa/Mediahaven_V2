import pool from '../config/database';
import logger from '../utils/logger';

export interface WatchHistory {
  id: string;
  userId: string;
  mediaId: string;
  watchPosition: number;
  watchDuration: number;
  completed: boolean;
  lastWatchedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateWatchHistoryParams {
  watchPosition?: number;
  watchDuration?: number;
  completed?: boolean;
}

export async function updateWatchHistory(
  userId: string,
  mediaId: string,
  params: UpdateWatchHistoryParams
): Promise<WatchHistory> {
  try {
    // Check if record exists
    const existing = await pool.query(
      'SELECT * FROM watch_history WHERE user_id = $1 AND media_id = $2',
      [userId, mediaId]
    );

    if (existing.rows.length > 0) {
      // Update existing
      const updates: string[] = [];
      const values: unknown[] = [];
      let paramCount = 1;

      if (params.watchPosition !== undefined) {
        updates.push(`watch_position = $${paramCount++}`);
        values.push(params.watchPosition);
      }

      if (params.watchDuration !== undefined) {
        updates.push(`watch_duration = $${paramCount++}`);
        values.push(params.watchDuration);
      }

      if (params.completed !== undefined) {
        updates.push(`completed = $${paramCount++}`);
        values.push(params.completed);
      }

      updates.push(`last_watched_at = CURRENT_TIMESTAMP`);
      updates.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(userId, mediaId);

      const result = await pool.query(
        `UPDATE watch_history SET ${updates.join(', ')}
         WHERE user_id = $${paramCount++} AND media_id = $${paramCount++}
         RETURNING *`,
        values
      );

      logger.info(`✅ Watch history updated: user ${userId} -> media ${mediaId}`);
      return result.rows[0];
    } else {
      // Create new
      const result = await pool.query(
        `INSERT INTO watch_history (
          user_id, media_id, watch_position, watch_duration, completed
        ) VALUES ($1, $2, $3, $4, $5)
        RETURNING *`,
        [
          userId,
          mediaId,
          params.watchPosition || 0,
          params.watchDuration || 0,
          params.completed || false,
        ]
      );

      logger.info(`✅ Watch history created: user ${userId} -> media ${mediaId}`);
      return result.rows[0];
    }
  } catch (error) {
    logger.error('Failed to update watch history:', error);
    throw error;
  }
}

export async function getWatchHistory(
  userId: string,
  limit: number = 20,
  offset: number = 0
): Promise<{ history: WatchHistory[]; total: number }> {
  try {
    // Get total count
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM watch_history WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get history with pagination
    const result = await pool.query(
      `SELECT * FROM watch_history
       WHERE user_id = $1
       ORDER BY last_watched_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    return {
      history: result.rows,
      total,
    };
  } catch (error) {
    logger.error('Failed to get watch history:', error);
    throw error;
  }
}

export async function getWatchPosition(
  userId: string,
  mediaId: string
): Promise<WatchHistory | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM watch_history WHERE user_id = $1 AND media_id = $2',
      [userId, mediaId]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to get watch position:', error);
    throw error;
  }
}

export async function clearWatchHistory(userId: string): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM watch_history WHERE user_id = $1',
      [userId]
    );
    logger.info(`✅ Watch history cleared for user: ${userId}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to clear watch history:', error);
    throw error;
  }
}

