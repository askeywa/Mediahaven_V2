import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import path from 'path';
import fs from 'fs';

import config from './config/environment';
import logger from './utils/logger';
import { testConnection } from './config/database';
import { testRedisConnection } from './config/redis';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.middleware';

// Import routes
import welcomeRoutes from './routes/welcome.routes';
import healthRoutes from './routes/health.routes';
import authRoutes from './routes/auth.routes';
import mediaRoutes from './routes/media.routes';
import categoryRoutes from './routes/category.routes';
import tagRoutes from './routes/tag.routes';
import favoriteRoutes from './routes/favorite.routes';
import adminRoutes from './routes/admin.routes';
import watchHistoryRoutes from './routes/watch-history.routes';
import reactionRoutes from './routes/reaction.routes';
import commentRoutes from './routes/comment.routes';
import collectionRoutes from './routes/collection.routes';
import userRoutes from './routes/user.routes';
import folderRoutes from './routes/folder.routes';
import userFolderRoutes from './routes/user-folder.routes';
import mediaBulkRoutes from './routes/media-bulk.routes';
import analyticsRoutes from './routes/analytics.routes';
import shareLinkRoutes from './routes/share-link.routes';
import searchRoutes from './routes/search.routes';

// Import media services
import { initializeMediaServices } from './controllers/media.controller';

// Create Express app
const app: Application = express();

// Ensure required directories exist
const ensureDirectories = () => {
  const directories = [
    config.upload.uploadPath,
    path.join(config.upload.uploadPath, 'originals'),
    path.join(config.upload.uploadPath, 'thumbnails'),
    path.join(config.upload.uploadPath, 'processed'),
    path.join(config.upload.uploadPath, 'hls'),
    config.logging.filePath,
  ];

  directories.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      logger.info(`📁 Created directory: ${dir}`);
    }
  });
};

// Initialize directories
ensureDirectories();

// Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for development
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }, // Allow cross-origin resources
}));

// Optimized CORS configuration - pre-compile regex patterns for performance
const developmentOrigins = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+)/;

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    // In development, allow all localhost and local network origins (pre-compiled regex)
    if (config.nodeEnv === 'development' && developmentOrigins.test(origin)) {
      return callback(null, true);
    }

    // Check configured origins
    if (config.cors.origin === '*') {
      return callback(null, true);
    }

    if (typeof config.cors.origin === 'string' && config.cors.origin.includes(origin)) {
      return callback(null, true);
    }

    callback(new Error('Not allowed by CORS'));
  },
  credentials: config.cors.credentials,
  exposedHeaders: ['Content-Type', 'Content-Length'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};

app.use(cors(corsOptions));

app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Set timeout for all requests (especially important for large file uploads)
app.use((req, res, next) => {
  // Set a longer timeout for bulk upload requests
  if (req.path.includes('bulk-upload')) {
    req.setTimeout(600000); // 10 minutes for bulk uploads
    res.setTimeout(600000);
  } else {
    req.setTimeout(300000); // 5 minutes for other requests
    res.setTimeout(300000);
  }
  next();
});

// HTTP request logger
app.use(morgan('combined', {
  stream: {
    write: (message: string) => logger.info(message.trim()),
  },
}));

// Serve static files from uploads directory with explicit CORS headers
// DEBUG: Log the upload path being used
logger.info('Static file serving configured', {
  uploadPath: config.upload.uploadPath,
  resolvedPath: path.resolve(config.upload.uploadPath),
});

app.use('/uploads', (req, res, next) => {
  const origin = req.headers.origin;
  
  // Set CORS headers explicitly for static files
  if (origin) {
    // In development, allow all localhost and local network origins
    if (config.nodeEnv === 'development' && (
      origin.includes('localhost') || 
      origin.includes('127.0.0.1') ||
      origin.match(/^https?:\/\/192\.168\.\d+\.\d+/) || // 192.168.x.x
      origin.match(/^https?:\/\/10\.\d+\.\d+\.\d+/) || // 10.x.x.x
      origin.match(/^https?:\/\/172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+/) // 172.16-31.x.x
    )) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (config.cors.origin === '*') {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (typeof config.cors.origin === 'string' && config.cors.origin.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  } else if (config.cors.origin === '*') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  
  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  
  next();
}, express.static(config.upload.uploadPath, {
  setHeaders: (res, filePath) => {
    // Set cache headers for image/video files
    if (filePath.match(/\.(jpg|jpeg|png|gif|webp|mp4|mov|avi|mkv)$/i)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000');
    }
  },
}));

// DEBUG: Add error handler for 404s on /uploads route
app.use('/uploads', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'File not found',
    requestedPath: req.url,
    uploadPath: config.upload.uploadPath,
  });
});

// Routes
app.use('/', welcomeRoutes);
app.use(`/api/${config.apiVersion}/health`, healthRoutes);
app.use(`/api/${config.apiVersion}/auth`, authRoutes);
app.use(`/api/${config.apiVersion}/media`, mediaRoutes);
app.use(`/api/${config.apiVersion}/categories`, categoryRoutes);
app.use(`/api/${config.apiVersion}/tags`, tagRoutes);
app.use(`/api/${config.apiVersion}/favorites`, favoriteRoutes);
app.use(`/api/${config.apiVersion}/watch-history`, watchHistoryRoutes);
app.use(`/api/${config.apiVersion}/reactions`, reactionRoutes);
app.use(`/api/${config.apiVersion}/comments`, commentRoutes);
app.use(`/api/${config.apiVersion}/collections`, collectionRoutes);
app.use(`/api/${config.apiVersion}/user`, userRoutes);
app.use(`/api/${config.apiVersion}/folders`, userFolderRoutes);
app.use(`/api/${config.apiVersion}/admin`, adminRoutes);
app.use(`/api/${config.apiVersion}/admin/folders`, folderRoutes);
app.use(`/api/${config.apiVersion}/admin/media`, mediaBulkRoutes);
app.use(`/api/${config.apiVersion}/admin/analytics`, analyticsRoutes);
app.use(`/api/${config.apiVersion}/admin/search`, searchRoutes);
app.use(`/api/${config.apiVersion}`, shareLinkRoutes);

// Handle favicon requests (browsers automatically request this)
app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // Test database connection
    logger.info('🔍 Testing database connection...');
    const dbConnected = await testConnection();
    if (!dbConnected) {
      logger.warn('⚠️ Database connection failed - server will start but database features may not work');
    }

    // Test Redis connection
    logger.info('🔍 Testing Redis connection...');
    const redisConnected = await testRedisConnection();
    if (!redisConnected) {
      logger.warn('⚠️ Redis connection failed - session management may be limited');
    }

    // Initialize media services
    logger.info('🎬 Initializing media services...');
    await initializeMediaServices();

    const PORT = config.port;

    app.listen(PORT, () => {
      logger.info('═══════════════════════════════════════════════════════');
      logger.info('🚀 Media Haven Backend Server Started Successfully!');
      logger.info('═══════════════════════════════════════════════════════');
      logger.info(`📍 Environment: ${config.nodeEnv}`);
      logger.info(`🌐 Server URL: http://localhost:${PORT}`);
      logger.info(`🔗 Domain: ${config.domain.protocol}://${config.domain.name}`);
      logger.info(`📡 API Version: ${config.apiVersion}`);
      logger.info(`📁 Upload Path: ${config.upload.uploadPath}`);
      logger.info(`📝 Logs Path: ${config.logging.filePath}`);
      logger.info('═══════════════════════════════════════════════════════');
      logger.info('Services Status:');
      logger.info(`  ${dbConnected ? '✅' : '❌'} PostgreSQL Database`);
      logger.info(`  ${redisConnected ? '✅' : '❌'} Redis Cache`);
      logger.info('═══════════════════════════════════════════════════════');
      logger.info('Available Endpoints:');
      logger.info(`  GET   /                                  - Welcome Page`);
      logger.info(`  GET   /api/${config.apiVersion}/health               - Health Check`);
      logger.info('  Authentication:');
      logger.info(`  POST  /api/${config.apiVersion}/auth/register        - User Registration`);
      logger.info(`  POST  /api/${config.apiVersion}/auth/login           - User Login`);
      logger.info(`  POST  /api/${config.apiVersion}/auth/admin/login     - Admin Login`);
      logger.info('  Media Management:');
      logger.info(`  GET   /api/${config.apiVersion}/media                - List Media`);
      logger.info(`  POST  /api/${config.apiVersion}/media/upload/image   - Upload Image (Admin)`);
      logger.info(`  POST  /api/${config.apiVersion}/media/upload/video   - Upload Video (Admin)`);
      logger.info(`  GET   /api/${config.apiVersion}/categories           - List Categories`);
      logger.info(`  GET   /api/${config.apiVersion}/tags                 - List Tags`);
      logger.info('  User Features:');
      logger.info(`  GET   /api/${config.apiVersion}/favorites            - Get Favorites`);
      logger.info(`  POST  /api/${config.apiVersion}/favorites            - Add Favorite`);
      logger.info(`  GET   /api/${config.apiVersion}/watch-history         - Get Watch History`);
      logger.info(`  POST  /api/${config.apiVersion}/reactions/:id/like    - Like Media`);
      logger.info(`  GET   /api/${config.apiVersion}/comments/:mediaId    - Get Comments`);
      logger.info(`  GET   /api/${config.apiVersion}/collections           - Get Collections`);
      logger.info(`  GET   /api/${config.apiVersion}/user/profile          - Get Profile`);
      logger.info('═══════════════════════════════════════════════════════');
    });
  } catch (error) {
    logger.error('❌ Failed to start server', { error });
    process.exit(1);
  }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: Error) => {
  logger.error('Unhandled Rejection', { reason });
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception', { error });
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

// Start the server
startServer();

export default app;

