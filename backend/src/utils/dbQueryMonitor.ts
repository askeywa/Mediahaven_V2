/**
 * Database Query Monitor
 * Tracks database query counts and execution times
 */

import logger from './logger';

interface QueryEvent {
  query: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  params?: unknown[];
}

class DatabaseQueryMonitor {
  private queries: QueryEvent[] = [];
  private queryCount: number = 0;
  private isEnabled: boolean = process.env.NODE_ENV !== 'production' || process.env.ENABLE_DB_MONITORING === 'true';

  /**
   * Track query start
   */
  trackQueryStart(query: string, params?: unknown[]): number {
    if (!this.isEnabled) return 0;

    const startTime = Date.now();
    const index = this.queries.length;

    this.queries.push({
      query: query.substring(0, 200), // Truncate for logging
      startTime,
      params: params ? params.slice(0, 3) : undefined, // Only log first 3 params
    });

    this.queryCount++;

    if (__DEV__) {
      logger.debug(`🔍 DB Query Start (#${this.queryCount})`, {
        query: query.substring(0, 100),
        paramCount: params?.length || 0,
      });
    }

    return index;
  }

  /**
   * Track query completion
   */
  trackQueryEnd(index: number): number | null {
    if (!this.isEnabled || index >= this.queries.length) return null;

    const event = this.queries[index];
    const endTime = Date.now();
    event.endTime = endTime;
    event.duration = endTime - event.startTime;

    if (__DEV__) {
      logger.debug(`✅ DB Query Complete (#${index + 1})`, {
        duration: `${event.duration}ms`,
        query: event.query.substring(0, 100),
      });
    }

    return event.duration;
  }

  /**
   * Get current session statistics
   */
  getStats(): {
    totalQueries: number;
    completedQueries: number;
    averageDuration: number;
    slowQueries: Array<{ query: string; duration: number }>;
  } {
    const completed = this.queries.filter((q) => q.duration !== undefined);
    const avgDuration =
      completed.length > 0
        ? completed.reduce((sum, q) => sum + (q.duration || 0), 0) /
          completed.length
        : 0;

    // Find slow queries (>100ms)
    const slowQueries = completed
      .filter((q) => (q.duration || 0) > 100)
      .map((q) => ({
        query: q.query,
        duration: q.duration || 0,
      }))
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);

    return {
      totalQueries: this.queryCount,
      completedQueries: completed.length,
      averageDuration: avgDuration,
      slowQueries,
    };
  }

  /**
   * Get queries for a specific request
   */
  getRequestQueries(): QueryEvent[] {
    return [...this.queries];
  }

  /**
   * Reset monitoring (call after each API request)
   */
  reset(): void {
    const stats = this.getStats();

    if (__DEV__ && this.queryCount > 0) {
      logger.debug('📊 DB Query Summary', {
        total: this.queryCount,
        completed: stats.completedQueries,
        avgDuration: `${stats.averageDuration.toFixed(0)}ms`,
        slowQueries: stats.slowQueries.length,
      });
    }

    this.queries = [];
    this.queryCount = 0;
  }

  /**
   * Enable/disable monitoring
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }
}

// Export singleton instance
export const dbQueryMonitor = new DatabaseQueryMonitor();
