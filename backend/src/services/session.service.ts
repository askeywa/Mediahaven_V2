import { redisUtils } from '../config/redis';
import pool from '../config/database';
import { parseExpiryToSeconds } from './token.service';
import config from '../config/environment';
import logger from '../utils/logger';

interface SessionData {
  userId: string;
  userType: 'user' | 'admin';
  deviceInfo?: Record<string, unknown>;
}

interface CreateSessionParams {
  userId?: string;
  adminId?: string;
  userType: 'user' | 'admin';
  tokenHash: string;
  refreshTokenHash: string;
  deviceInfo?: Record<string, unknown>;
  expiresAt: Date;
}

/**
 * Create session in database and Redis
 */
export const createSession = async (params: CreateSessionParams): Promise<string> => {
  const client = await pool.connect();
  try {
    const query = `
      INSERT INTO user_sessions (
        user_id, admin_id, user_type, token_hash, refresh_token_hash, 
        device_info, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `;

    const values = [
      params.userId || null,
      params.adminId || null,
      params.userType,
      params.tokenHash,
      params.refreshTokenHash,
      params.deviceInfo ? JSON.stringify(params.deviceInfo) : null,
      params.expiresAt,
    ];

    const result = await client.query(query, values);
    const sessionId = result.rows[0].id;

    // Store in Redis for quick access
    const redisKey = `session:${params.tokenHash}`;
    const sessionData: SessionData = {
      userId: params.userId || params.adminId!,
      userType: params.userType,
      deviceInfo: params.deviceInfo,
    };

    const expirySeconds = parseExpiryToSeconds(config.jwt.accessExpiry);
    await redisUtils.setWithExpiry(redisKey, JSON.stringify(sessionData), expirySeconds);

    logger.info('Session created', {
      sessionId,
      userType: params.userType,
      userId: params.userId || params.adminId,
    });

    return sessionId;
  } finally {
    client.release();
  }
};

/**
 * Get session from Redis (fast) or database (fallback)
 */
export const getSession = async (tokenHash: string): Promise<SessionData | null> => {
  try {
    // Try Redis first
    const redisKey = `session:${tokenHash}`;
    const cached = await redisUtils.get(redisKey);

    if (cached) {
      return JSON.parse(cached);
    }

    // Fallback to database
    const query = `
      SELECT user_id, admin_id, user_type, device_info, expires_at
      FROM user_sessions
      WHERE token_hash = $1 AND expires_at > NOW()
      LIMIT 1
    `;

    const result = await pool.query(query, [tokenHash]);

    if (result.rows.length === 0) {
      return null;
    }

    const session = result.rows[0];
    const sessionData: SessionData = {
      userId: session.user_id || session.admin_id,
      userType: session.user_type,
      deviceInfo: session.device_info,
    };

    // Cache in Redis
    const expiryDate = new Date(session.expires_at);
    const expirySeconds = Math.floor((expiryDate.getTime() - Date.now()) / 1000);

    if (expirySeconds > 0) {
      await redisUtils.setWithExpiry(redisKey, JSON.stringify(sessionData), expirySeconds);
    }

    return sessionData;
  } catch (error) {
    logger.error('Error getting session', { error, tokenHash });
    return null;
  }
};

/**
 * Update session activity
 */
export const updateSessionActivity = async (tokenHash: string): Promise<void> => {
  try {
    const query = `
      UPDATE user_sessions
      SET last_activity = NOW()
      WHERE token_hash = $1
    `;

    await pool.query(query, [tokenHash]);

    // Update Redis TTL
    const redisKey = `session:${tokenHash}`;
    const exists = await redisUtils.exists(redisKey);

    if (exists) {
      const sessionData = await redisUtils.get(redisKey);
      if (sessionData) {
        const expirySeconds = parseExpiryToSeconds(config.session.timeout);
        await redisUtils.setWithExpiry(redisKey, sessionData, expirySeconds);
      }
    }
  } catch (error) {
    logger.error('Error updating session activity', { error, tokenHash });
  }
};

/**
 * Delete session (logout)
 */
export const deleteSession = async (tokenHash: string): Promise<void> => {
  try {
    // Delete from database
    const query = `DELETE FROM user_sessions WHERE token_hash = $1`;
    await pool.query(query, [tokenHash]);

    // Delete from Redis
    const redisKey = `session:${tokenHash}`;
    await redisUtils.delete(redisKey);

    logger.info('Session deleted', { tokenHash });
  } catch (error) {
    logger.error('Error deleting session', { error, tokenHash });
  }
};

/**
 * Delete all sessions for a user (logout from all devices)
 */
export const deleteAllUserSessions = async (
  userId: string,
  userType: 'user' | 'admin'
): Promise<void> => {
  const client = await pool.connect();
  try {
    // Get all token hashes for the user
    const selectQuery = `
      SELECT token_hash FROM user_sessions
      WHERE ${userType === 'user' ? 'user_id' : 'admin_id'} = $1
    `;

    const result = await client.query(selectQuery, [userId]);

    // Delete from database
    const deleteQuery = `
      DELETE FROM user_sessions
      WHERE ${userType === 'user' ? 'user_id' : 'admin_id'} = $1
    `;

    await client.query(deleteQuery, [userId]);

    // Delete from Redis
    for (const row of result.rows) {
      const redisKey = `session:${row.token_hash}`;
      await redisUtils.delete(redisKey);
    }

    logger.info('All user sessions deleted', { userId, userType });
  } finally {
    client.release();
  }
};

/**
 * Clean up expired sessions (run periodically)
 */
export const cleanupExpiredSessions = async (): Promise<number> => {
  try {
    const query = `DELETE FROM user_sessions WHERE expires_at < NOW()`;
    const result = await pool.query(query);
    const deletedCount = result.rowCount || 0;

    if (deletedCount > 0) {
      logger.info(`Cleaned up ${deletedCount} expired sessions`);
    }

    return deletedCount;
  } catch (error) {
    logger.error('Error cleaning up expired sessions', { error });
    return 0;
  }
};

