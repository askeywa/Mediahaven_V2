import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config();

interface EnvironmentConfig {
  nodeEnv: string;
  port: number;
  apiVersion: string;
  database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    ssl: boolean;
  };
  redis: {
    host: string;
    port: number;
    password: string;
  };
  jwt: {
    secret: string;
    accessExpiry: string;
    refreshExpiry: string;
  };
  session: {
    timeout: string;
    warning: string;
  };
  upload: {
    maxFileSize: string;
    uploadPath: string;
    allowedImageTypes: string[];
    allowedVideoTypes: string[];
  };
  cors: {
    origin: string;
    credentials: boolean;
  };
  rateLimit: {
    window: string;
    maxRequests: number;
    loginMax: number;
    registerMax: number;
  };
  email: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    password: string;
    from: string;
  };
  security: {
    bcryptRounds: number;
    passwordResetExpiry: string;
  };
  logging: {
    level: string;
    filePath: string;
  };
  domain: {
    name: string;
    protocol: string;
  };
}

const config: EnvironmentConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  apiVersion: process.env.API_VERSION || 'v1',
  
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'mediahaven_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true',
  },
  
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || '',
  },
  
  jwt: {
    secret: process.env.JWT_SECRET || 'change_this_secret_key',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '30m',  // Default: 30 minutes (was 15m)
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d', // Default: 7 days
  },
  
  session: {
    timeout: process.env.SESSION_TIMEOUT || '30m',  // Default: 30 minutes (was 5m)
    warning: process.env.SESSION_WARNING || '1m',   // Default: 1 minute warning (was 30s)
  },
  
  upload: {
    maxFileSize: process.env.MAX_FILE_SIZE || '100MB',
    // FIX: Try multiple possible paths for uploads folder
    // 1. Check if UPLOAD_PATH env var is set (absolute path)
    // 2. Try root uploads folder (../uploads from backend/)
    // 3. Try backend/uploads folder (./uploads from backend/)
    uploadPath: process.env.UPLOAD_PATH || (() => {
      const fs = require('fs');
      const cwd = process.cwd();
      const possiblePaths = [
        path.resolve(cwd, '../uploads'), // Root uploads folder
        path.resolve(cwd, 'uploads'), // Backend uploads folder
      ];
      
      // Return first path that exists, or default to root uploads
      for (const possiblePath of possiblePaths) {
        try {
          if (fs.existsSync(possiblePath)) {
            console.log(`✅ Using uploads path: ${possiblePath}`);
            return possiblePath;
          }
        } catch (e) {
          // Continue to next path
        }
      }
      
      // Default to root uploads folder
      const defaultPath = path.resolve(cwd, '../uploads');
      console.log(`⚠️ Using default uploads path: ${defaultPath}`);
      return defaultPath;
    })(),
    allowedImageTypes: (process.env.ALLOWED_IMAGE_TYPES || 'image/jpeg,image/png,image/jpg,image/webp,image/avif').split(','),
    allowedVideoTypes: (process.env.ALLOWED_VIDEO_TYPES || 'video/mp4,video/mpeg,video/quicktime').split(','),
  },
  
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    credentials: process.env.CORS_CREDENTIALS === 'true',
  },
  
  rateLimit: {
    window: process.env.RATE_LIMIT_WINDOW || '15m',
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
    loginMax: parseInt(process.env.RATE_LIMIT_LOGIN_MAX || '10', 10),
    registerMax: parseInt(process.env.RATE_LIMIT_REGISTER_MAX || '5', 10),
  },
  
  email: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'Media Haven <noreply@mediahaven.in>',
  },
  
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || '12', 10),
    passwordResetExpiry: process.env.PASSWORD_RESET_EXPIRY || '1h',
  },
  
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    filePath: process.env.LOG_FILE_PATH || path.join(__dirname, '../../logs'),
  },
  
  domain: {
    name: process.env.DOMAIN || 'mediahaven.in',
    protocol: process.env.PROTOCOL || 'https',
  },
};

export default config;

