import { Request, Response } from 'express';
import * as categoryModel from '../models/category.model';
import logger from '../utils/logger';

// Create category (admin only)
export async function createCategory(req: Request, res: Response): Promise<void> {
  try {
    const { name, description, displayOrder } = req.body;

    if (!name) {
      res.status(400).json({
        success: false,
        error: 'Category name is required',
      });
      return;
    }

    const category = await categoryModel.createCategory({
      name,
      description,
      displayOrder,
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: { category },
    });
  } catch (error) {
    logger.error('Failed to create category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create category',
    });
  }
}

// Get all categories
export async function getAllCategories(_req: Request, res: Response): Promise<void> {
  try {
    const categories = await categoryModel.findAllCategories();

    res.json({
      success: true,
      data: { categories },
    });
  } catch (error) {
    logger.error('Failed to get all categories:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve categories',
    });
  }
}

// Get category by ID
export async function getCategoryById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const category = await categoryModel.findCategoryById(id);

    if (!category) {
      res.status(404).json({
        success: false,
        error: 'Category not found',
      });
      return;
    }

    res.json({
      success: true,
      data: { category },
    });
  } catch (error) {
    logger.error('Failed to get category by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve category',
    });
  }
}

// Update category (admin only)
export async function updateCategory(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { name, description, displayOrder } = req.body;

    const category = await categoryModel.updateCategory(id, {
      name,
      description,
      displayOrder,
    });

    if (!category) {
      res.status(404).json({
        success: false,
        error: 'Category not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: { category },
    });
  } catch (error) {
    logger.error('Failed to update category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update category',
    });
  }
}

// Delete category (admin only)
export async function deleteCategory(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const deleted = await categoryModel.deleteCategory(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Category not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Category deleted successfully',
    });
  } catch (error) {
    logger.error('Failed to delete category:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete category',
    });
  }
}

