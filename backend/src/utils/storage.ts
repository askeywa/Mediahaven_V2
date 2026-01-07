import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import config from '../config/environment';

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadPath = path.join(config.upload.uploadPath, 'temp');
    cb(null, uploadPath);
  },
  filename: (_req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

// File filter for images
const imageFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedTypes = config.upload.allowedImageTypes;
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `File "${file.originalname}" has invalid type "${file.mimetype}". Allowed image types: ${allowedTypes.join(', ')}`
      )
    );
  }
};

// File filter for videos
const videoFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedTypes = config.upload.allowedVideoTypes;
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExtensions = ['.mp4', '.mov', '.avi', '.mpeg', '.mpg', '.m4v'];
  
  // Check both MIME type and file extension for better compatibility
  if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `Invalid file type. Allowed extensions: ${allowedExtensions.join(', ')}`
      )
    );
  }
};

// File filter for both images and videos
const mediaFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedTypes = [
    ...config.upload.allowedImageTypes,
    ...config.upload.allowedVideoTypes,
  ];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const fileExt = path.extname(file.originalname).toLowerCase();
    const allowedImageTypes = config.upload.allowedImageTypes;
    const allowedVideoTypes = config.upload.allowedVideoTypes;
    
    cb(
      new Error(
        `File "${file.originalname}" (type: ${file.mimetype}, extension: ${fileExt}) is not allowed. ` +
        `Allowed image types: ${allowedImageTypes.join(', ')}. ` +
        `Allowed video types: ${allowedVideoTypes.join(', ')}`
      )
    );
  }
};

// Parse max file size
const parseFileSize = (size: string): number => {
  const units: { [key: string]: number } = {
    B: 1,
    KB: 1024,
    MB: 1024 * 1024,
    GB: 1024 * 1024 * 1024,
  };

  const match = size.match(/^(\d+)(B|KB|MB|GB)$/i);
  if (!match) {
    throw new Error('Invalid file size format');
  }

  const value = parseInt(match[1]);
  const unit = match[2].toUpperCase();

  return value * units[unit];
};

const maxFileSize = parseFileSize(config.upload.maxFileSize);

// Multer configurations
export const uploadImage = multer({
  storage,
  fileFilter: imageFilter,
  limits: {
    fileSize: maxFileSize,
  },
});

export const uploadVideo = multer({
  storage,
  fileFilter: videoFilter,
  limits: {
    fileSize: maxFileSize,
  },
});

export const uploadMedia = multer({
  storage,
  fileFilter: mediaFilter,
  limits: {
    fileSize: maxFileSize,
  },
});

export const uploadProfilePicture = multer({
  storage,
  fileFilter: imageFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB for profile pictures
  },
});

