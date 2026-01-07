import pool from '../config/database';
import logger from '../utils/logger';

export interface Tag {
  id: string;
  name: string;
  createdAt: Date;
}

export interface CreateTagParams {
  name: string;
}

export async function createTag(params: CreateTagParams): Promise<Tag> {
  const { name } = params;

  try {
    const result = await pool.query(
      `INSERT INTO tags (name) VALUES ($1) RETURNING *`,
      [name]
    );

    logger.info(`✅ Tag created: ${result.rows[0].id}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to create tag:', error);
    throw error;
  }
}

export async function findAllTags(): Promise<Tag[]> {
  try {
    const result = await pool.query(
      'SELECT * FROM tags ORDER BY name ASC'
    );
    return result.rows;
  } catch (error) {
    logger.error('Failed to find all tags:', error);
    throw error;
  }
}

export async function findTagById(id: string): Promise<Tag | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM tags WHERE id = $1',
      [id]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to find tag by ID:', error);
    throw error;
  }
}

export async function updateTag(
  id: string,
  params: CreateTagParams
): Promise<Tag | null> {
  const { name } = params;

  try {
    const result = await pool.query(
      `UPDATE tags SET name = $1 WHERE id = $2 RETURNING *`,
      [name, id]
    );

    logger.info(`✅ Tag updated: ${id}`);
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to update tag:', error);
    throw error;
  }
}

export async function deleteTag(id: string): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM tags WHERE id = $1',
      [id]
    );
    logger.info(`✅ Tag deleted: ${id}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to delete tag:', error);
    throw error;
  }
}

export async function getTagsForMedia(mediaId: string): Promise<Tag[]> {
  try {
    const result = await pool.query(
      `SELECT t.* FROM tags t
       INNER JOIN media_tags mt ON t.id = mt.tag_id
       WHERE mt.media_id = $1
       ORDER BY t.name ASC`,
      [mediaId]
    );
    return result.rows;
  } catch (error) {
    logger.error('Failed to get tags for media:', error);
    throw error;
  }
}

export async function findOrCreateTag(name: string): Promise<Tag> {
  try {
    // Try to find existing tag
    const existingTag = await pool.query(
      'SELECT * FROM tags WHERE LOWER(name) = LOWER($1)',
      [name]
    );

    if (existingTag.rows.length > 0) {
      return existingTag.rows[0];
    }

    // Create new tag
    return createTag({ name });
  } catch (error) {
    logger.error('Failed to find or create tag:', error);
    throw error;
  }
}

