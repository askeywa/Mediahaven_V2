import pool from '../config/database';
import { hashPassword } from '../utils/password';
import logger from '../utils/logger';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  profilePicUrl?: string;
  subscriptionPlan: 'free' | 'paid';
  subscriptionStartDate?: Date;
  subscriptionEndDate?: Date;
  isActive: boolean;
  biometricEnabled: boolean;
  biometricPublicKey?: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserData {
  email: string;
  password: string;
  fullName: string;
}

export interface UpdateUserData {
  fullName?: string;
  email?: string;
  profilePicUrl?: string;
  profilePicturePath?: string;
  subscriptionPlan?: 'free' | 'paid';
  subscriptionStartDate?: Date;
  subscriptionEndDate?: Date;
  isActive?: boolean;
  biometricEnabled?: boolean;
  biometricPublicKey?: string;
  mfaEnabled?: boolean;
  mfaSecret?: string;
}

/**
 * Create new user
 */
export const createUser = async (data: CreateUserData): Promise<User> => {
  const client = await pool.connect();
  try {
    const passwordHash = await hashPassword(data.password);

    const query = `
      INSERT INTO users (email, password_hash, full_name)
      VALUES ($1, $2, $3)
      RETURNING *
    `;

    const values = [data.email, passwordHash, data.fullName];
    const result = await client.query(query, values);

    logger.info('User created', { userId: result.rows[0].id, email: data.email });
    return mapDatabaseUserToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Find user by email
 */
export const findUserByEmail = async (email: string): Promise<User | null> => {
  const query = `SELECT * FROM users WHERE email = $1 LIMIT 1`;
  const result = await pool.query(query, [email.toLowerCase()]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseUserToModel(result.rows[0]);
};

/**
 * Find user by ID
 */
export const findUserById = async (id: string): Promise<User | null> => {
  const query = `SELECT * FROM users WHERE id = $1 LIMIT 1`;
  const result = await pool.query(query, [id]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseUserToModel(result.rows[0]);
};

/**
 * Update user
 */
export const updateUser = async (id: string, data: UpdateUserData): Promise<User | null> => {
  const client = await pool.connect();
  try {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramCount = 1;

    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined) {
        const snakeCase = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
        fields.push(`${snakeCase} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return await findUserById(id);
    }

    const query = `
      UPDATE users
      SET ${fields.join(', ')}, updated_at = NOW()
      WHERE id = $${paramCount}
      RETURNING *
    `;

    values.push(id);
    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      return null;
    }

    logger.info('User updated', { userId: id });
    return mapDatabaseUserToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Update user last login
 */
export const updateUserLastLogin = async (id: string): Promise<void> => {
  const query = `UPDATE users SET last_login = NOW() WHERE id = $1`;
  await pool.query(query, [id]);
};

/**
 * Delete user
 */
export const deleteUser = async (id: string): Promise<boolean> => {
  const query = `DELETE FROM users WHERE id = $1`;
  const result = await pool.query(query, [id]);
  const deleted = (result.rowCount || 0) > 0;

  if (deleted) {
    logger.info('User deleted', { userId: id });
  }

  return deleted;
};

/**
 * Get all users with pagination, filtering, and sorting
 */
export const getAllUsers = async (
  page: number = 1,
  limit: number = 20,
  filters?: {
    subscriptionPlan?: 'free' | 'paid';
    isActive?: boolean;
    search?: string;
  },
  sortBy: string = 'created_at',
  sortOrder: 'ASC' | 'DESC' = 'DESC'
): Promise<{ users: User[]; total: number; page: number; totalPages: number }> => {
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramCount = 1;

  // Security: Whitelist allowed sort columns to prevent SQL injection
  const allowedSortColumns: Record<string, string> = {
    email: 'email',
    full_name: 'full_name',
    created_at: 'created_at',
    last_login: 'last_login',
    subscription_plan: 'subscription_plan',
    is_active: 'is_active',
  };

  // Validate and sanitize sortBy
  const sanitizedSortBy = allowedSortColumns[sortBy] || 'created_at';
  const sanitizedSortOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  if (filters?.subscriptionPlan) {
    // Security: Validate subscription plan value
    if (filters.subscriptionPlan !== 'free' && filters.subscriptionPlan !== 'paid') {
      throw new Error('Invalid subscription plan filter');
    }
    conditions.push(`subscription_plan = $${paramCount}`);
    values.push(filters.subscriptionPlan);
    paramCount++;
  }

  if (filters?.isActive !== undefined) {
    conditions.push(`is_active = $${paramCount}`);
    values.push(filters.isActive);
    paramCount++;
  }

  if (filters?.search) {
    // Security: Sanitize search input (already parameterized, but validate length)
    const searchTerm = String(filters.search).trim();
    if (searchTerm.length > 255) {
      throw new Error('Search term too long');
    }
    conditions.push(`(email ILIKE $${paramCount} OR full_name ILIKE $${paramCount})`);
    values.push(`%${searchTerm}%`);
    paramCount++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Get total count
  const countQuery = `SELECT COUNT(*) FROM users ${whereClause}`;
  const countResult = await pool.query(countQuery, values);
  const total = parseInt(countResult.rows[0].count);

  // Get paginated users with sorting
  // Security: Use sanitized column name (not user input directly)
  const query = `
    SELECT * FROM users ${whereClause}
    ORDER BY ${sanitizedSortBy} ${sanitizedSortOrder}
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  values.push(limit, offset);
  const result = await pool.query(query, values);

  return {
    users: result.rows.map(mapDatabaseUserToModel),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
};

/**
 * Map database row to User model
 */
function mapDatabaseUserToModel(row: Record<string, unknown>): User {
  return {
    id: row.id as string,
    email: row.email as string,
    passwordHash: row.password_hash as string,
    fullName: row.full_name as string,
    profilePicUrl: row.profile_pic_url as string | undefined,
    subscriptionPlan: row.subscription_plan as 'free' | 'paid',
    subscriptionStartDate: row.subscription_start_date as Date | undefined,
    subscriptionEndDate: row.subscription_end_date as Date | undefined,
    isActive: row.is_active as boolean,
    biometricEnabled: row.biometric_enabled as boolean,
    biometricPublicKey: row.biometric_public_key as string | undefined,
    mfaEnabled: row.mfa_enabled as boolean,
    mfaSecret: row.mfa_secret as string | undefined,
    lastLogin: row.last_login as Date | undefined,
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
  };
}

