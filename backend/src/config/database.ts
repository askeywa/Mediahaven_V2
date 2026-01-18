import { Pool } from 'pg';
import config from './environment';
import logger from '../utils/logger';

// PostgreSQL connection pool with optimized settings
const pool = new Pool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.name,
  user: config.database.user,
  password: config.database.password,
  ssl: config.database.ssl ? { rejectUnauthorized: false } : false,

  // Connection limits (reduced for stability)
  max: 10, // Reduced from 20 to prevent connection exhaustion
  min: 2, // Minimum connections to maintain

  // Timeouts (prevent hanging connections)
  idleTimeoutMillis: 30000, // Close idle connections after 30s
  connectionTimeoutMillis: 10000, // Fail fast if connection takes >10s

  // Connection validation
  allowExitOnIdle: true, // Allow pool to close when idle
});

// Test database connection
export const testConnection = async (): Promise<boolean> => {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    logger.info('✅ Database connection successful', {
      timestamp: result.rows[0].now,
    });
    return true;
  } catch (error) {
    logger.error('❌ Database connection failed', { error });
    return false;
  }
};

// Handle pool errors
pool.on('error', (err: Error) => {
  logger.error('Unexpected database pool error', { error: err });
});

export default pool;

