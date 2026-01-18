import pool from '../config/database';
import logger from '../utils/logger';

export interface UserGroup {
  id: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  memberCount?: number;
}

export interface CreateUserGroupData {
  name: string;
  description?: string;
}

export interface UpdateUserGroupData {
  name?: string;
  description?: string;
}

/**
 * Create new user group
 */
export const createUserGroup = async (
  data: CreateUserGroupData,
  adminId: string
): Promise<UserGroup> => {
  const client = await pool.connect();
  try {
    const query = `
      INSERT INTO user_groups (name, description, created_by)
      VALUES ($1, $2, $3)
      RETURNING *
    `;

    const values = [data.name, data.description || null, adminId];
    const result = await client.query(query, values);

    logger.info('User group created', {
      groupId: result.rows[0].id,
      name: data.name,
      adminId,
    });

    return mapDatabaseGroupToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Get all user groups
 */
export const getAllUserGroups = async (): Promise<UserGroup[]> => {
  const query = `
    SELECT 
      g.*,
      COALESCE((
        SELECT COUNT(*)::int
        FROM user_group_members gm
        WHERE gm.group_id = g.id
      ), 0) as member_count
    FROM user_groups g
    ORDER BY g.name ASC
  `;

  const result = await pool.query(query);
  return result.rows.map(mapDatabaseGroupToModel);
};

/**
 * Get user group by ID
 */
export const getUserGroupById = async (id: string): Promise<UserGroup | null> => {
  const query = `
    SELECT 
      g.*,
      COALESCE((
        SELECT COUNT(*)::int
        FROM user_group_members gm
        WHERE gm.group_id = g.id
      ), 0) as member_count
    FROM user_groups g
    WHERE g.id = $1
    LIMIT 1
  `;

  const result = await pool.query(query, [id]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseGroupToModel(result.rows[0]);
};

/**
 * Get user group by name
 */
export const getUserGroupByName = async (name: string): Promise<UserGroup | null> => {
  const query = `
    SELECT 
      g.*,
      COALESCE((
        SELECT COUNT(*)::int
        FROM user_group_members gm
        WHERE gm.group_id = g.id
      ), 0) as member_count
    FROM user_groups g
    WHERE g.name = $1
    LIMIT 1
  `;

  const result = await pool.query(query, [name]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseGroupToModel(result.rows[0]);
};

/**
 * Update user group
 */
export const updateUserGroup = async (
  id: string,
  data: UpdateUserGroupData
): Promise<UserGroup | null> => {
  const client = await pool.connect();
  try {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramCount = 1;

    if (data.name !== undefined) {
      fields.push(`name = $${paramCount}`);
      values.push(data.name);
      paramCount++;
    }

    if (data.description !== undefined) {
      fields.push(`description = $${paramCount}`);
      values.push(data.description);
      paramCount++;
    }

    if (fields.length === 0) {
      return await getUserGroupById(id);
    }

    const query = `
      UPDATE user_groups
      SET ${fields.join(', ')}, updated_at = NOW()
      WHERE id = $${paramCount}
      RETURNING *
    `;

    values.push(id);
    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      return null;
    }

    logger.info('User group updated', { groupId: id });
    return mapDatabaseGroupToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Delete user group
 */
export const deleteUserGroup = async (id: string): Promise<boolean> => {
  const query = `DELETE FROM user_groups WHERE id = $1`;
  const result = await pool.query(query, [id]);
  const deleted = (result.rowCount || 0) > 0;

  if (deleted) {
    logger.info('User group deleted', { groupId: id });
  }

  return deleted;
};

/**
 * Add users to group
 */
export const addUsersToGroup = async (
  groupId: string,
  userIds: string[],
  adminId: string
): Promise<number> => {
  if (userIds.length === 0) {
    return 0;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let addedCount = 0;

    for (const userId of userIds) {
      try {
        const insertQuery = `
          INSERT INTO user_group_members (group_id, user_id, added_by)
          VALUES ($1, $2, $3)
          ON CONFLICT (group_id, user_id) DO NOTHING
          RETURNING id
        `;

        const result = await client.query(insertQuery, [groupId, userId, adminId]);
        if (result.rows.length > 0) {
          addedCount++;
        }
      } catch (error) {
        // Log but continue with other users
        logger.warn('Failed to add user to group', {
          groupId,
          userId,
          error,
        });
      }
    }

    await client.query('COMMIT');

    logger.info('Users added to group', {
      groupId,
      addedCount,
      totalRequested: userIds.length,
    });

    return addedCount;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Remove users from group
 */
export const removeUsersFromGroup = async (
  groupId: string,
  userIds: string[]
): Promise<number> => {
  if (userIds.length === 0) {
    return 0;
  }

  const query = `
    DELETE FROM user_group_members
    WHERE group_id = $1 AND user_id = ANY($2::uuid[])
  `;

  const result = await pool.query(query, [groupId, userIds]);
  const removedCount = result.rowCount || 0;

  if (removedCount > 0) {
    logger.info('Users removed from group', {
      groupId,
      removedCount,
    });
  }

  return removedCount;
};

/**
 * Get all users in a group
 */
export const getGroupMembers = async (groupId: string): Promise<string[]> => {
  const query = `
    SELECT user_id
    FROM user_group_members
    WHERE group_id = $1
    ORDER BY added_at ASC
  `;

  const result = await pool.query(query, [groupId]);
  return result.rows.map(row => row.user_id);
};

/**
 * Get all groups a user belongs to
 */
export const getUserGroups = async (userId: string): Promise<string[]> => {
  const query = `
    SELECT group_id
    FROM user_group_members
    WHERE user_id = $1
  `;

  const result = await pool.query(query, [userId]);
  return result.rows.map(row => row.group_id);
};

/**
 * Map database row to UserGroup model
 */
function mapDatabaseGroupToModel(row: Record<string, unknown>): UserGroup {
  return {
    id: row.id as string,
    name: row.name as string,
    description: row.description as string | undefined,
    createdBy: row.created_by as string,
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
    memberCount: row.member_count as number | undefined,
  };
}
