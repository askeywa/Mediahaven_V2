import sharp from 'sharp';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import config from '../config/environment';

interface ProcessImageResult {
  fullResPath: string; // Full resolution image (original format preserved, or JPEG 100% quality if conversion needed)
  thumbnailPath: string;
  lowQualityPath: string; // Low quality image (40% JPEG quality, same dimensions as original)
  width: number;
  height: number;
  fileSize: number;
}

interface ImageMetadata {
  width: number;
  height: number;
  format: string;
  size: number;
}

export class ImageService {
  private fullResDir: string;
  private thumbnailDir: string;
  private lowQualityDir: string;

  constructor() {
    this.fullResDir = path.join(config.upload.uploadPath, 'images', 'full');
    this.thumbnailDir = path.join(config.upload.uploadPath, 'images', 'thumbnails');
    this.lowQualityDir = path.join(config.upload.uploadPath, 'images', 'low');
  }

  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.fullResDir, { recursive: true });
      await fs.mkdir(this.thumbnailDir, { recursive: true });
      await fs.mkdir(this.lowQualityDir, { recursive: true });
      logger.info('📁 Image directories initialized');
    } catch (error) {
      logger.error('Failed to initialize image directories:', error);
      throw error;
    }
  }

  async processImage(
    inputBuffer: Buffer,
    originalFilename: string
  ): Promise<ProcessImageResult> {
    const uniqueId = uuidv4();
    const ext = path.extname(originalFilename).toLowerCase();
    
    // Normalize extension: use .jpg for JPEG files, preserve others
    const normalizedExt = ext === '.jpeg' ? '.jpg' : ext;
    const baseName = `${uniqueId}${normalizedExt}`;
    
    // For thumbnails and quality versions, always use .jpg since we convert to JPEG
    const jpgBaseName = `${uniqueId}.jpg`;

    try {
      // Get original metadata
      const metadata = await this.getImageMetadata(inputBuffer);

      // Save full resolution - preserve original format but ensure Sharp can handle it
      const fullResPath = path.join(this.fullResDir, baseName);
      const sharpInstance = sharp(inputBuffer);
      
      // For formats that Sharp might have issues with, convert to a safe format
      // AVIF and WebP can be saved directly, but ensure we handle errors
      try {
        await sharpInstance
          .withMetadata()
          .toFile(fullResPath);
      } catch (formatError) {
        // If saving in original format fails, convert to JPEG
        logger.warn(`Failed to save original format ${ext}, converting to JPEG:`, formatError);
        await sharp(inputBuffer)
          .withMetadata()
          .jpeg({ quality: 100 })
          .toFile(fullResPath);
      }

      // 1. Generate thumbnail (120x120, cover fit) - For grid view
      // Always save as .jpg since we're converting to JPEG
      const thumbnailPath = path.join(
        this.thumbnailDir,
        `thumb_${jpgBaseName}`
      );
      await sharp(inputBuffer)
        .resize(120, 120, {
          fit: 'cover',
          position: 'center',
        })
        .jpeg({ quality: 80 }) // Slightly lower quality for smaller file size
        .toFile(thumbnailPath);

      // 2. Generate low quality image (40% JPEG quality, same dimensions as original) - For detail view
      // Always save as .jpg since we're converting to JPEG
      const lowQualityPath = path.join(this.lowQualityDir, `low_${jpgBaseName}`);
      await sharp(inputBuffer)
        // No resize - keep original dimensions exactly
        .jpeg({ quality: 40 }) // 40% JPEG quality for smaller file size, faster load
        .toFile(lowQualityPath);

      // Get file size
      const stats = await fs.stat(fullResPath);

      logger.info(`✅ Image processed successfully: ${baseName} (${metadata.format})`);

      return {
        fullResPath: path.relative(config.upload.uploadPath, fullResPath),
        thumbnailPath: path.relative(config.upload.uploadPath, thumbnailPath),
        lowQualityPath: path.relative(config.upload.uploadPath, lowQualityPath), // 40% JPEG quality, same dimensions
        width: metadata.width,
        height: metadata.height,
        fileSize: stats.size,
      };
    } catch (error: any) {
      logger.error('Image processing failed:', error);
      logger.error('Error details:', {
        filename: originalFilename,
        format: error.format,
        message: error.message,
        stack: error.stack,
      });
      throw new Error(`Failed to process image: ${error.message || 'Unknown error'}`);
    }
  }

  async getImageMetadata(inputBuffer: Buffer): Promise<ImageMetadata> {
    try {
      const metadata = await sharp(inputBuffer).metadata();
      return {
        width: metadata.width || 0,
        height: metadata.height || 0,
        format: metadata.format || 'unknown',
        size: inputBuffer.length,
      };
    } catch (error) {
      logger.error('Failed to extract image metadata:', error);
      throw error;
    }
  }

  async deleteImage(relativePath: string): Promise<void> {
    try {
      const fullPath = path.join(config.upload.uploadPath, relativePath);
      await fs.unlink(fullPath);
      logger.info(`🗑️ Deleted image: ${relativePath}`);
    } catch (error) {
      logger.error(`Failed to delete image: ${relativePath}`, error);
      throw error;
    }
  }

  async optimizeProfilePicture(
    inputBuffer: Buffer,
    userId: string
  ): Promise<string> {
    const profileDir = path.join(config.upload.uploadPath, 'profiles');
    await fs.mkdir(profileDir, { recursive: true });

    const filename = `${userId}.jpg`;
    const outputPath = path.join(profileDir, filename);

    try {
      await sharp(inputBuffer)
        .resize(400, 400, {
          fit: 'cover',
          position: 'center',
        })
        .jpeg({ quality: 90 })
        .toFile(outputPath);

      return path.relative(config.upload.uploadPath, outputPath);
    } catch (error) {
      logger.error('Profile picture optimization failed:', error);
      throw new Error('Failed to optimize profile picture');
    }
  }

  /**
   * Generate 120x120 thumbnail from existing image (for migration)
   * Used to downscale existing 300x300 thumbnails or generate from original
   */
  async generateOptimizedThumbnail(
    sourcePath: string,
    outputFilename: string
  ): Promise<string> {
    try {
      const fullSourcePath = path.join(config.upload.uploadPath, sourcePath);
      
      // Check if source file exists
      await fs.access(fullSourcePath);

      const thumbnailPath = path.join(
        this.thumbnailDir,
        `thumb_${outputFilename}`
      );

      // Generate 120x120 thumbnail from source
      await sharp(fullSourcePath)
        .resize(120, 120, {
          fit: 'cover',
          position: 'center',
        })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);

      logger.info(`✅ Generated optimized thumbnail: ${outputFilename}`);

      return path.relative(config.upload.uploadPath, thumbnailPath);
    } catch (error) {
      logger.error(`Failed to generate optimized thumbnail for ${sourcePath}:`, error);
      throw new Error('Failed to generate optimized thumbnail');
    }
  }

  /**
   * Check if optimized 120x120 thumbnail exists, generate if missing
   * This method handles on-demand thumbnail generation for existing media
   */
  async ensureOptimizedThumbnail(
    originalPath: string,
    existingThumbnailPath?: string
  ): Promise<string> {
    try {
      // Extract filename from original path
      const originalFilename = path.basename(originalPath);
      const optimizedThumbnailPath = path.join(
        this.thumbnailDir,
        `thumb_${originalFilename}`
      );

      // Check if optimized thumbnail already exists
      try {
        await fs.access(optimizedThumbnailPath);
        // Thumbnail exists, return relative path
        return path.relative(config.upload.uploadPath, optimizedThumbnailPath);
      } catch {
        // Thumbnail doesn't exist, generate it
        // Prefer existing thumbnail if available, otherwise use original
        const sourcePath = existingThumbnailPath || originalPath;
        return await this.generateOptimizedThumbnail(sourcePath, originalFilename);
      }
    } catch (error) {
      logger.error('Failed to ensure optimized thumbnail:', error);
      throw error;
    }
  }
}

export default new ImageService();

