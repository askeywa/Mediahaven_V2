import pool from '../config/database';
import logger from '../utils/logger';

export interface Category {
  id: string;
  name: string;
  description?: string;
  displayOrder: number;
  createdAt: Date;
}

export interface CreateCategoryParams {
  name: string;
  description?: string;
  displayOrder?: number;
}

export async function createCategory(params: CreateCategoryParams): Promise<Category> {
  const { name, description, displayOrder = 0 } = params;

  try {
    const result = await pool.query(
      `INSERT INTO categories (name, description, display_order)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, description, displayOrder]
    );

    logger.info(`✅ Category created: ${result.rows[0].id}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to create category:', error);
    throw error;
  }
}

export async function findAllCategories(): Promise<Category[]> {
  try {
    const result = await pool.query(
      'SELECT * FROM categories ORDER BY display_order ASC, name ASC'
    );
    return result.rows;
  } catch (error) {
    logger.error('Failed to find all categories:', error);
    throw error;
  }
}

export async function findCategoryById(id: string): Promise<Category | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM categories WHERE id = $1',
      [id]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to find category by ID:', error);
    throw error;
  }
}

export async function updateCategory(
  id: string,
  params: Partial<CreateCategoryParams>
): Promise<Category | null> {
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

  if (params.displayOrder !== undefined) {
    updates.push(`display_order = $${paramCount++}`);
    values.push(params.displayOrder);
  }

  if (updates.length === 0) {
    return findCategoryById(id);
  }

  values.push(id);

  try {
    const result = await pool.query(
      `UPDATE categories SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      values
    );

    logger.info(`✅ Category updated: ${id}`);
    return result.rows[0] || null;
  } catch (error) {
    logger.error('Failed to update category:', error);
    throw error;
  }
}

export async function deleteCategory(id: string): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM categories WHERE id = $1',
      [id]
    );
    logger.info(`✅ Category deleted: ${id}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to delete category:', error);
    throw error;
  }
}

export async function getCategoriesForMedia(mediaId: string): Promise<Category[]> {
  try {
    const result = await pool.query(
      `SELECT c.* FROM categories c
       INNER JOIN media_categories mc ON c.id = mc.category_id
       WHERE mc.media_id = $1
       ORDER BY c.display_order ASC, c.name ASC`,
      [mediaId]
    );
    return result.rows;
  } catch (error) {
    logger.error('Failed to get categories for media:', error);
    throw error;
  }
}

