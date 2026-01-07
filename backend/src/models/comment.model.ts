import pool from '../config/database';
import logger from '../utils/logger';

export interface Comment {
  id: string;
  userId: string;
  mediaId: string;
  parentId?: string;
  content: string;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCommentParams {
  userId: string;
  mediaId: string;
  content: string;
  parentId?: string;
}

export interface UpdateCommentParams {
  content: string;
}

export async function createComment(
  params: CreateCommentParams
): Promise<Comment> {
  try {
    const result = await pool.query(
      `INSERT INTO comments (user_id, media_id, content, parent_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [params.userId, params.mediaId, params.content, params.parentId || null]
    );

    logger.info(`✅ Comment created: ${result.rows[0].id}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to create comment:', error);
    throw error;
  }
}

export async function getCommentsByMedia(
  mediaId: string,
  limit: number = 50,
  offset: number = 0
): Promise<{ comments: Comment[]; total: number }> {
  try {
    // Get total count (only top-level comments)
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM comments
       WHERE media_id = $1 AND parent_id IS NULL AND is_deleted = false`,
      [mediaId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get top-level comments
    const result = await pool.query(
      `SELECT * FROM comments
       WHERE media_id = $1 AND parent_id IS NULL AND is_deleted = false
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [mediaId, limit, offset]
    );

    // Get replies for each comment
    const commentsWithReplies = await Promise.all(
      result.rows.map(async (comment) => {
        const replies = await pool.query(
          `SELECT * FROM comments
           WHERE parent_id = $1 AND is_deleted = false
           ORDER BY created_at ASC`,
          [comment.id]
        );
        return {
          ...comment,
          replies: replies.rows,
        };
      })
    );

    return {
      comments: commentsWithReplies as unknown as Comment[],
      total,
    };
  } catch (error) {
    logger.error('Failed to get comments:', error);
    throw error;
  }
}

export async function getCommentById(id: string): Promise<Comment | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM comments WHERE id = $1',
      [id]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to get comment by ID:', error);
    throw error;
  }
}

export async function updateComment(
  id: string,
  userId: string,
  params: UpdateCommentParams
): Promise<Comment | null> {
  try {
    // Verify ownership
    const existing = await pool.query(
      'SELECT * FROM comments WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    if (existing.rows.length === 0) {
      return null;
    }

    const result = await pool.query(
      `UPDATE comments
       SET content = $1, is_edited = true, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [params.content, id, userId]
    );

    logger.info(`✅ Comment updated: ${id}`);
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to update comment:', error);
    throw error;
  }
}

export async function deleteComment(
  id: string,
  userId: string
): Promise<boolean> {
  try {
    // Verify ownership
    const existing = await pool.query(
      'SELECT * FROM comments WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    if (existing.rows.length === 0) {
      return false;
    }

    // Soft delete
    await pool.query(
      `UPDATE comments
       SET is_deleted = true, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [id]
    );

    logger.info(`✅ Comment deleted: ${id}`);
    return true;
  } catch (error) {
    logger.error('Failed to delete comment:', error);
    throw error;
  }
}

