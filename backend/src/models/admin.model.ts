import pool from '../config/database';
import { hashPassword } from '../utils/password';
import logger from '../utils/logger';

export interface AdminUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'content_manager' | 'viewer';
  isActive: boolean;
  mfaEnabled: boolean;
  mfaSecret?: string;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAdminData {
  email: string;
  password: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'content_manager' | 'viewer';
}

export interface UpdateAdminData {
  fullName?: string;
  role?: 'super_admin' | 'admin' | 'content_manager' | 'viewer';
  isActive?: boolean;
  mfaEnabled?: boolean;
  mfaSecret?: string;
}

/**
 * Create new admin user
 */
export const createAdmin = async (data: CreateAdminData): Promise<AdminUser> => {
  const client = await pool.connect();
  try {
    const passwordHash = await hashPassword(data.password);

    const query = `
      INSERT INTO admin_users (email, password_hash, full_name, role)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;

    const values = [data.email, passwordHash, data.fullName, data.role];
    const result = await client.query(query, values);

    logger.info('Admin user created', { adminId: result.rows[0].id, email: data.email });
    return mapDatabaseAdminToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Find admin by email
 */
export const findAdminByEmail = async (email: string): Promise<AdminUser | null> => {
  const query = `SELECT * FROM admin_users WHERE email = $1 LIMIT 1`;
  const result = await pool.query(query, [email.toLowerCase()]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseAdminToModel(result.rows[0]);
};

/**
 * Find admin by ID
 */
export const findAdminById = async (id: string): Promise<AdminUser | null> => {
  const query = `SELECT * FROM admin_users WHERE id = $1 LIMIT 1`;
  const result = await pool.query(query, [id]);

  if (result.rows.length === 0) {
    return null;
  }

  return mapDatabaseAdminToModel(result.rows[0]);
};

/**
 * Update admin user
 */
export const updateAdmin = async (
  id: string,
  data: UpdateAdminData
): Promise<AdminUser | null> => {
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
      return await findAdminById(id);
    }

    const query = `
      UPDATE admin_users
      SET ${fields.join(', ')}, updated_at = NOW()
      WHERE id = $${paramCount}
      RETURNING *
    `;

    values.push(id);
    const result = await client.query(query, values);

    if (result.rows.length === 0) {
      return null;
    }

    logger.info('Admin user updated', { adminId: id });
    return mapDatabaseAdminToModel(result.rows[0]);
  } finally {
    client.release();
  }
};

/**
 * Update admin last login
 */
export const updateAdminLastLogin = async (id: string): Promise<void> => {
  const query = `UPDATE admin_users SET last_login = NOW() WHERE id = $1`;
  await pool.query(query, [id]);
};

/**
 * Delete admin user
 */
export const deleteAdmin = async (id: string): Promise<boolean> => {
  const query = `DELETE FROM admin_users WHERE id = $1`;
  const result = await pool.query(query, [id]);
  const deleted = (result.rowCount || 0) > 0;

  if (deleted) {
    logger.info('Admin user deleted', { adminId: id });
  }

  return deleted;
};

/**
 * Get all admin users
 */
export const getAllAdmins = async (): Promise<AdminUser[]> => {
  const query = `SELECT * FROM admin_users ORDER BY created_at DESC`;
  const result = await pool.query(query);
  return result.rows.map(mapDatabaseAdminToModel);
};

/**
 * Map database row to AdminUser model
 */
function mapDatabaseAdminToModel(row: Record<string, unknown>): AdminUser {
  return {
    id: row.id as string,
    email: row.email as string,
    passwordHash: row.password_hash as string,
    fullName: row.full_name as string,
    role: (row.role as 'super_admin' | 'admin' | 'content_manager' | 'viewer') || 'viewer',
    isActive: row.is_active as boolean,
    mfaEnabled: row.mfa_enabled as boolean,
    mfaSecret: row.mfa_secret as string | undefined,
    lastLogin: row.last_login as Date | undefined,
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
  };
}

