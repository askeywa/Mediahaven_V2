import { Request, Response } from 'express';
import * as tagModel from '../models/tag.model';
import logger from '../utils/logger';

// Create tag (admin only)
export async function createTag(req: Request, res: Response): Promise<void> {
  try {
    const { name } = req.body;

    if (!name) {
      res.status(400).json({
        success: false,
        error: 'Tag name is required',
      });
      return;
    }

    const tag = await tagModel.createTag({ name });

    res.status(201).json({
      success: true,
      message: 'Tag created successfully',
      data: { tag },
    });
  } catch (error) {
    logger.error('Failed to create tag:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create tag',
    });
  }
}

// Get all tags
export async function getAllTags(_req: Request, res: Response): Promise<void> {
  try {
    const tags = await tagModel.findAllTags();

    res.json({
      success: true,
      data: { tags },
    });
  } catch (error) {
    logger.error('Failed to get all tags:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve tags',
    });
  }
}

// Get tag by ID
export async function getTagById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const tag = await tagModel.findTagById(id);

    if (!tag) {
      res.status(404).json({
        success: false,
        error: 'Tag not found',
      });
      return;
    }

    res.json({
      success: true,
      data: { tag },
    });
  } catch (error) {
    logger.error('Failed to get tag by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve tag',
    });
  }
}

// Update tag (admin only)
export async function updateTag(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { name } = req.body;

    if (!name) {
      res.status(400).json({
        success: false,
        error: 'Tag name is required',
      });
      return;
    }

    const tag = await tagModel.updateTag(id, { name });

    if (!tag) {
      res.status(404).json({
        success: false,
        error: 'Tag not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Tag updated successfully',
      data: { tag },
    });
  } catch (error) {
    logger.error('Failed to update tag:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update tag',
    });
  }
}

// Delete tag (admin only)
export async function deleteTag(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const deleted = await tagModel.deleteTag(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Tag not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Tag deleted successfully',
    });
  } catch (error) {
    logger.error('Failed to delete tag:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete tag',
    });
  }
}

