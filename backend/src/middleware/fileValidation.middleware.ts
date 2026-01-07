import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import logger from '../utils/logger';
import path from 'path';

// Import file-type for better file validation (ESM module, use dynamic import)
let fileTypeFromFile: any = null;

// Initialize file-type dynamically (ESM module)
(async () => {
  try {
    const fileTypeModule = await import('file-type');
    fileTypeFromFile = fileTypeModule.fileTypeFromFile;
  } catch (error) {
    // file-type not available, will use magic number validation
  }
})();

// Allowed MIME types with their magic numbers
const ALLOWED_FILE_TYPES: Record<string, string[]> = {
  'image/jpeg': ['ff d8 ff'],
  'image/png': ['89 50 4e 47'],
  'image/webp': ['52 49 46 46'],
  'image/avif': ['00 00 00', '66 74 79 70', '61 76 69 66'], // AVIF files start with ftyp box containing 'avif'
  'video/mp4': ['00 00 00', '66 74 79 70'],
  'video/quicktime': ['00 00 00', '66 74 79 70', '71 74 20 20'],
};

/**
 * Validate file content (not just MIME type) using magic numbers
 */
export async function validateFileContent(
  filePath: string
): Promise<{ valid: boolean; detectedType?: string; error?: string }> {
  try {
    const buffer = Buffer.alloc(4096);
    const fd = await fs.open(filePath, 'r');
    await fd.read(buffer, 0, 4096, 0);
    await fd.close();

    // Use file-type library for accurate file type detection
    if (fileTypeFromFile) {
      try {
        const type = await fileTypeFromFile(filePath);
        if (type && ALLOWED_FILE_TYPES[type.mime]) {
          return { valid: true, detectedType: type.mime };
        }
        if (type) {
          return {
            valid: false,
            error: `File type ${type.mime} is not allowed`,
          };
        }
      } catch (error) {
        // Fall through to basic magic number validation if file-type fails
        logger.debug('file-type detection failed, using magic number validation', { error });
      }
    }

    // Basic magic number validation as fallback
    const hex = buffer.toString('hex', 0, 16).toLowerCase();
    for (const [mimeType, magicNumbers] of Object.entries(ALLOWED_FILE_TYPES)) {
      for (const magic of magicNumbers) {
        const magicHex = magic.replace(/\s/g, '');
        if (hex.startsWith(magicHex)) {
          return { valid: true, detectedType: mimeType };
        }
      }
    }

    return { valid: false, error: 'Unable to detect file type or file type not allowed' };
  } catch (error: any) {
    logger.error('File validation error:', error);
    return { valid: false, error: error.message };
  }
}

/**
 * Generate file checksum for duplicate detection
 */
export async function generateFileChecksum(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    
    stream.on('data', (chunk: string | Buffer) => {
      if (Buffer.isBuffer(chunk)) {
        hash.update(chunk);
      } else {
        hash.update(Buffer.from(chunk));
      }
    });
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

// Cache to track if we've already logged the checksum column warning
let checksumColumnWarningLogged = false;

/**
 * Check for duplicate files by checksum
 */
export async function checkDuplicate(
  checksum: string,
  pool: any
): Promise<{ isDuplicate: boolean; existingMedia?: any }> {
  // Check if file_checksum column exists, if not, skip duplicate check
  try {
    const result = await pool.query(
      'SELECT * FROM media_content WHERE file_checksum = $1 LIMIT 1',
      [checksum]
    );
    
    if (result.rows.length > 0) {
      return { isDuplicate: true, existingMedia: result.rows[0] };
    }
    
    return { isDuplicate: false };
  } catch (error: any) {
    // If column doesn't exist, assume no duplicates
    if (error.code === '42703') {
      // Only log the warning once to avoid spam
      if (!checksumColumnWarningLogged) {
        logger.debug(
          'file_checksum column does not exist, skipping duplicate check. ' +
          'To enable duplicate detection, run migration to add file_checksum and checksum_algorithm columns.'
        );
        checksumColumnWarningLogged = true;
      }
      return { isDuplicate: false };
    }
    throw error;
  }
}

/**
 * Generate secure filename
 */
export function generateSecureFilename(originalFilename: string): string {
  const ext = path.extname(originalFilename).toLowerCase();
  const randomName = crypto.randomBytes(16).toString('hex');
  const timestamp = Date.now();
  return `${timestamp}-${randomName}${ext}`;
}

/**
 * Middleware to validate uploaded files
 */
export async function validateUploadedFiles(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const files = req.files as Express.Multer.File[];
    
    if (!files || files.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No files uploaded',
      });
      return;
    }

    // Validate each file
    const validationResults = await Promise.all(
      files.map(async (file) => {
        const result = await validateFileContent(file.path);
        return { file, ...result };
      })
    );

    const invalidFiles = validationResults.filter((r) => !r.valid);

    if (invalidFiles.length > 0) {
      // Clean up invalid files
      await Promise.all(
        files.map((file) => fs.unlink(file.path).catch(() => {}))
      );

      const errorDetails = invalidFiles.map((f) => ({
        filename: f.file.originalname,
        detectedType: f.detectedType || f.file.mimetype,
        error: f.error || 'File type validation failed',
        size: `${(f.file.size / 1024).toFixed(2)} KB`,
      }));

      const validFiles = validationResults.filter((r) => r.valid);
      
      res.status(400).json({
        success: false,
        error: `${invalidFiles.length} invalid file(s) detected`,
        message: `Cannot upload: ${invalidFiles.map(f => f.file.originalname).join(', ')}`,
        details: errorDetails,
        summary: {
          total: files.length,
          valid: validFiles.length,
          invalid: invalidFiles.length,
        },
        help: 'Please ensure all files are valid images (JPEG, PNG, WebP, AVIF) or videos (MP4, MOV, etc.)',
      });
      return;
    }

    next();
  } catch (error: any) {
    logger.error('File validation middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'File validation failed',
    });
  }
}

