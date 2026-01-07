import { Router, Request, Response } from 'express';
import { testConnection } from '../config/database';
import config from '../config/environment';

const router = Router();

/**
 * @route   GET /api/v1/health
 * @desc    Health check endpoint
 * @access  Public
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const dbConnected = await testConnection();
    
    const healthStatus = {
      success: true,
      message: 'Media Haven API is running',
      timestamp: new Date().toISOString(),
      environment: config.nodeEnv,
      version: config.apiVersion,
      services: {
        api: 'healthy',
        database: dbConnected ? 'connected' : 'disconnected',
      },
      uptime: process.uptime(),
      memoryUsage: {
        rss: `${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`,
        heapTotal: `${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`,
        heapUsed: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
      },
    };

    res.status(200).json(healthStatus);
  } catch (error) {
    res.status(503).json({
      success: false,
      message: 'Service unavailable',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * @route   GET /api/v1/health/ping
 * @desc    Simple ping endpoint
 * @access  Public
 */
router.get('/ping', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'pong',
    timestamp: new Date().toISOString(),
  });
});

export default router;

