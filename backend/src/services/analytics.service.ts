import pool from '../config/database';
import logger from '../utils/logger';
import { cacheService } from './cache.service';

export interface AnalyticsPeriod {
  start: Date;
  end: Date;
}

export interface FolderAnalytics {
  totalViews: number;
  uniqueVisitors: number;
  totalDownloads: number;
  avgTimeSpent: number;
  viewsByDay: Array<{ date: string; views: number }>;
  topMedia: Array<{ id: string; title: string; views: number; thumbnailUrl?: string }>;
  userTierBreakdown: Array<{ tier: string; views: number }>;
  trafficSources?: Array<{ source: string; visits: number }>;
}

export class AnalyticsService {
  /**
   * Record view event
   */
  async recordViewEvent(
    resourceType: 'folder' | 'media',
    resourceId: string,
    userId: string | null,
    userTier: string | null,
    eventType: 'view' | 'download' | 'share' = 'view',
    metadata?: {
      sessionId?: string;
      ipAddress?: string;
      userAgent?: string;
      timeSpent?: number;
    }
  ): Promise<void> {
    try {
      await pool.query(
        `
        INSERT INTO view_events (
          resource_type, resource_id, user_id, user_tier,
          event_type, session_id, ip_address, user_agent, time_spent
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
        [
          resourceType,
          resourceId,
          userId,
          userTier,
          eventType,
          metadata?.sessionId || null,
          metadata?.ipAddress || null,
          metadata?.userAgent || null,
          metadata?.timeSpent || null,
        ]
      );

      // Invalidate analytics cache
      await cacheService.invalidateAnalytics(`${resourceType}:${resourceId}`);
    } catch (error) {
      logger.error('Error recording view event:', error);
      // Don't throw - analytics shouldn't break the main flow
    }
  }

  /**
   * Get folder analytics
   */
  async getFolderAnalytics(
    folderId: string,
    period: '7d' | '30d' | '90d' | 'custom' = '30d',
    customStart?: Date,
    customEnd?: Date
  ): Promise<FolderAnalytics> {
    // Try cache first
    const cacheKey = `analytics:folder:${folderId}:${period}`;
    const cached = await cacheService.getAnalytics(cacheKey);
    if (cached) {
      return cached;
    }

    // Calculate date range
    const endDate = customEnd || new Date();
    let startDate: Date;

    switch (period) {
      case '7d':
        startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case 'custom':
        startDate = customStart || new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get aggregated stats
    const statsResult = await pool.query(
      `
      SELECT 
        COUNT(*) as total_views,
        COUNT(DISTINCT user_id) as unique_visitors,
        COUNT(*) FILTER (WHERE event_type = 'download') as total_downloads,
        AVG(time_spent) as avg_time_spent
      FROM view_events
      WHERE resource_type = 'folder'
        AND resource_id = $1
        AND created_at >= $2
        AND created_at <= $3
    `,
      [folderId, startDate, endDate]
    );

    const stats = statsResult.rows[0];

    // Get views by day
    const viewsByDayResult = await pool.query(
      `
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as views
      FROM view_events
      WHERE resource_type = 'folder'
        AND resource_id = $1
        AND created_at >= $2
        AND created_at <= $3
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `,
      [folderId, startDate, endDate]
    );

    // Get top media in folder
    const topMediaResult = await pool.query(
      `
      SELECT 
        m.id,
        m.title,
        m.thumbnail_path,
        COUNT(ve.id) as views
      FROM media_content m
      INNER JOIN folder_media fm ON m.id = fm.media_id
      LEFT JOIN view_events ve ON ve.resource_type = 'media' AND ve.resource_id = m.id
        AND ve.created_at >= $2 AND ve.created_at <= $3
      WHERE fm.folder_id = $1
      GROUP BY m.id, m.title, m.thumbnail_path
      ORDER BY views DESC
      LIMIT 10
    `,
      [folderId, startDate, endDate]
    );

    // Get user tier breakdown
    const tierBreakdownResult = await pool.query(
      `
      SELECT 
        COALESCE(user_tier, 'anonymous') as tier,
        COUNT(*) as views
      FROM view_events
      WHERE resource_type = 'folder'
        AND resource_id = $1
        AND created_at >= $2
        AND created_at <= $3
      GROUP BY user_tier
      ORDER BY views DESC
    `,
      [folderId, startDate, endDate]
    );

    const analytics: FolderAnalytics = {
      totalViews: parseInt(stats.total_views) || 0,
      uniqueVisitors: parseInt(stats.unique_visitors) || 0,
      totalDownloads: parseInt(stats.total_downloads) || 0,
      avgTimeSpent: Math.round(parseFloat(stats.avg_time_spent) || 0),
      viewsByDay: viewsByDayResult.rows.map((row) => ({
        date: row.date.toISOString().split('T')[0],
        views: parseInt(row.views),
      })),
      topMedia: topMediaResult.rows.map((row) => ({
        id: row.id,
        title: row.title,
        views: parseInt(row.views),
        thumbnailUrl: row.thumbnail_path || undefined,
      })),
      userTierBreakdown: tierBreakdownResult.rows.map((row) => ({
        tier: row.tier,
        views: parseInt(row.views),
      })),
    };

    // Cache for 30 minutes
    await cacheService.setAnalytics(cacheKey, analytics);

    return analytics;
  }

  /**
   * Get media analytics
   */
  async getMediaAnalytics(
    mediaId: string,
    period: '7d' | '30d' | '90d' | 'custom' = '30d',
    customStart?: Date,
    customEnd?: Date
  ): Promise<any> {
    const cacheKey = `analytics:media:${mediaId}:${period}`;
    const cached = await cacheService.getAnalytics(cacheKey);
    if (cached) {
      return cached;
    }

    const endDate = customEnd || new Date();
    let startDate: Date;

    switch (period) {
      case '7d':
        startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case 'custom':
        startDate = customStart || new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const statsResult = await pool.query(
      `
      SELECT 
        COUNT(*) FILTER (WHERE event_type = 'view') as total_views,
        COUNT(DISTINCT user_id) FILTER (WHERE event_type = 'view') as unique_viewers,
        COUNT(*) FILTER (WHERE event_type = 'download') as total_downloads,
        AVG(time_spent) FILTER (WHERE event_type = 'view') as avg_time_spent
      FROM view_events
      WHERE resource_type = 'media'
        AND resource_id = $1
        AND created_at >= $2
        AND created_at <= $3
    `,
      [mediaId, startDate, endDate]
    );

    const stats = statsResult.rows[0];

    const analytics = {
      totalViews: parseInt(stats.total_views) || 0,
      uniqueViewers: parseInt(stats.unique_viewers) || 0,
      totalDownloads: parseInt(stats.total_downloads) || 0,
      avgTimeSpent: Math.round(parseFloat(stats.avg_time_spent) || 0),
    };

    await cacheService.setAnalytics(cacheKey, analytics);

    return analytics;
  }

  /**
   * Get overview analytics (dashboard)
   */
  async getOverviewAnalytics(period: '7d' | '30d' | '90d' = '30d'): Promise<any> {
    const cacheKey = `analytics:overview:${period}`;
    const cached = await cacheService.getAnalytics(cacheKey);
    if (cached) {
      return cached;
    }

    const endDate = new Date();
    let startDate: Date;

    switch (period) {
      case '7d':
        startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get overall stats
    const overallStats = await pool.query(
      `
      SELECT 
        COUNT(*) FILTER (WHERE resource_type = 'folder' AND event_type = 'view') as folder_views,
        COUNT(*) FILTER (WHERE resource_type = 'media' AND event_type = 'view') as media_views,
        COUNT(DISTINCT user_id) FILTER (WHERE event_type = 'view') as unique_users,
        COUNT(*) FILTER (WHERE event_type = 'download') as total_downloads
      FROM view_events
      WHERE created_at >= $1 AND created_at <= $2
    `,
      [startDate, endDate]
    );

    // Get trending content
    const trending = await pool.query(
      `
      SELECT 
        resource_type,
        resource_id,
        COUNT(*) as views
      FROM view_events
      WHERE created_at >= $1 AND created_at <= $2
        AND event_type = 'view'
      GROUP BY resource_type, resource_id
      ORDER BY views DESC
      LIMIT 10
    `,
      [startDate, endDate]
    );

    const analytics = {
      period: {
        start: startDate,
        end: endDate,
      },
      overall: {
        folderViews: parseInt(overallStats.rows[0].folder_views) || 0,
        mediaViews: parseInt(overallStats.rows[0].media_views) || 0,
        uniqueUsers: parseInt(overallStats.rows[0].unique_users) || 0,
        totalDownloads: parseInt(overallStats.rows[0].total_downloads) || 0,
      },
      trending: trending.rows.map((row) => ({
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        views: parseInt(row.views),
      })),
    };

    await cacheService.setAnalytics(cacheKey, analytics);

    return analytics;
  }
}

export const analyticsService = new AnalyticsService();

