import pool from '../config/database';
import logger from '../utils/logger';

export interface Collection {
  id: string;
  userId: string;
  name: string;
  description?: string;
  isPrivate: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionItem {
  id: string;
  collectionId: string;
  mediaId: string;
  addedAt: Date;
}

export interface CreateCollectionParams {
  userId: string;
  name: string;
  description?: string;
  isPrivate?: boolean;
}

export interface UpdateCollectionParams {
  name?: string;
  description?: string;
  isPrivate?: boolean;
}

export async function createCollection(
  params: CreateCollectionParams
): Promise<Collection> {
  try {
    const result = await pool.query(
      `INSERT INTO user_collections (user_id, name, description, is_private)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        params.userId,
        params.name,
        params.description || null,
        params.isPrivate !== undefined ? params.isPrivate : true,
      ]
    );

    logger.info(`✅ Collection created: ${result.rows[0].id}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to create collection:', error);
    throw error;
  }
}

export async function getUserCollections(
  userId: string
): Promise<Collection[]> {
  try {
    const result = await pool.query(
      `SELECT * FROM user_collections
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );
    return result.rows;
  } catch (error) {
    logger.error('Failed to get user collections:', error);
    throw error;
  }
}

export async function getCollectionById(
  id: string,
  userId: string
): Promise<Collection | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM user_collections WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to get collection by ID:', error);
    throw error;
  }
}

export async function updateCollection(
  id: string,
  userId: string,
  params: UpdateCollectionParams
): Promise<Collection | null> {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramCount = 1;

  if (params.name !== undefined) {
    updates.push(`name = $${paramCount++}`);
    values.push(params.name);
  }

  if (params.description !== undefined) {
    updates.push(`description = $${paramCount++}`);
    values.push(params.description);
  }

  if (params.isPrivate !== undefined) {
    updates.push(`is_private = $${paramCount++}`);
    values.push(params.isPrivate);
  }

  if (updates.length === 0) {
    return getCollectionById(id, userId);
  }

  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id, userId);

  try {
    const result = await pool.query(
      `UPDATE user_collections SET ${updates.join(', ')}
       WHERE id = $${paramCount++} AND user_id = $${paramCount++}
       RETURNING *`,
      values
    );

    logger.info(`✅ Collection updated: ${id}`);
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to update collection:', error);
    throw error;
  }
}

export async function deleteCollection(
  id: string,
  userId: string
): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM user_collections WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    logger.info(`✅ Collection deleted: ${id}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to delete collection:', error);
    throw error;
  }
}

export async function addItemToCollection(
  collectionId: string,
  mediaId: string,
  userId: string
): Promise<CollectionItem> {
  try {
    // Verify collection ownership
    const collection = await getCollectionById(collectionId, userId);
    if (!collection) {
      throw new Error('Collection not found or access denied');
    }

    const result = await pool.query(
      `INSERT INTO collection_items (collection_id, media_id)
       VALUES ($1, $2)
       ON CONFLICT (collection_id, media_id) DO NOTHING
       RETURNING *`,
      [collectionId, mediaId]
    );

    if (result.rows.length === 0) {
      // Already exists
      const existing = await pool.query(
        'SELECT * FROM collection_items WHERE collection_id = $1 AND media_id = $2',
        [collectionId, mediaId]
      );
      return existing.rows[0];
    }

    logger.info(`✅ Item added to collection: ${collectionId} -> ${mediaId}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to add item to collection:', error);
    throw error;
  }
}

export async function removeItemFromCollection(
  collectionId: string,
  mediaId: string,
  userId: string
): Promise<boolean> {
  try {
    // Verify collection ownership
    const collection = await getCollectionById(collectionId, userId);
    if (!collection) {
      return false;
    }

    const result = await pool.query(
      `DELETE FROM collection_items
       WHERE collection_id = $1 AND media_id = $2`,
      [collectionId, mediaId]
    );

    logger.info(`✅ Item removed from collection: ${collectionId} -> ${mediaId}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to remove item from collection:', error);
    throw error;
  }
}

export async function getCollectionItems(
  collectionId: string,
  userId: string,
  limit: number = 50,
  offset: number = 0
): Promise<{ items: CollectionItem[]; total: number }> {
  try {
    // Verify collection ownership
    const collection = await getCollectionById(collectionId, userId);
    if (!collection) {
      throw new Error('Collection not found or access denied');
    }

    // Get total count
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM collection_items WHERE collection_id = $1',
      [collectionId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get items with pagination
    const result = await pool.query(
      `SELECT * FROM collection_items
       WHERE collection_id = $1
       ORDER BY added_at DESC
       LIMIT $2 OFFSET $3`,
      [collectionId, limit, offset]
    );

    return {
      items: result.rows,
      total,
    };
  } catch (error) {
    logger.error('Failed to get collection items:', error);
    throw error;
  }
}

