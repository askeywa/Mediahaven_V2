/**
 * Performance Monitoring Utility
 * Tracks image load times, API calls, and database query counts
 */

interface ImageLoadEvent {
  mediaId: string;
  title?: string; // Image title/name
  thumbnailUrl: string;
  startTime: number;
  endTime?: number;
  loadTime?: number;
}

interface ApiCallEvent {
  endpoint: string;
  method: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  requestId: string;
}

interface SwipeEvent {
  fromImageId: string;
  toImageId: string;
  fromTitle?: string;
  toTitle?: string;
  timeMs: number;
  scrollVelocity?: number; // pixels per second
  scrollDirection?: 'up' | 'down' | 'idle';
  timestamp: number;
}

interface FrameMetric {
  frameTime: number; // ms per frame
  fps: number; // frames per second
  timestamp: number;
  isDropped: boolean; // true if frame time > 16.67ms (60fps threshold)
}

interface ScrollPerformanceMetric {
  scrollVelocity: number; // pixels per second
  renderTime: number; // ms to render during scroll
  timestamp: number;
  frameDrops: number; // number of dropped frames during this scroll event
}

interface PerformanceMetrics {
  imageLoads: ImageLoadEvent[];
  apiCalls: ApiCallEvent[];
  swipeTimes: SwipeEvent[];
  scrollMetrics: Array<{
    velocity: number;
    direction: 'up' | 'down' | 'idle';
    timestamp: number;
  }>;
  frameMetrics: FrameMetric[];
  scrollPerformance: ScrollPerformanceMetric[];
  lastSwipeTime: number | null;
  lastImageId: string | null;
  lastFrameTime: number | null;
  frameTrackingActive: boolean;
}

class PerformanceMonitor {
  private metrics: PerformanceMetrics = {
    imageLoads: [],
    apiCalls: [],
    swipeTimes: [],
    scrollMetrics: [],
    frameMetrics: [],
    scrollPerformance: [],
    lastSwipeTime: null,
    lastImageId: null,
    lastFrameTime: null,
    frameTrackingActive: false,
  };

  private isEnabled: boolean = __DEV__;
  private frameTrackingInterval: number | null = null;
  private readonly TARGET_FPS = 60;
  private readonly TARGET_FRAME_TIME = 1000 / this.TARGET_FPS; // 16.67ms for 60fps

  /**
   * Track image load start
   */
  trackImageLoadStart(mediaId: string, thumbnailUrl: string, title?: string): void {
    if (!this.isEnabled) return;

    const event: ImageLoadEvent = {
      mediaId,
      title,
      thumbnailUrl,
      startTime: performance.now(),
    };

    this.metrics.imageLoads.push(event);

    if (__DEV__) {
      console.log(`📸 Image Load Start: ${mediaId}`, {
        timestamp: event.startTime,
        url: thumbnailUrl.substring(0, 50) + '...',
      });
    }
  }

  /**
   * Track image load completion (with optional title update)
   */
  trackImageLoadEnd(mediaId: string, title?: string): number | null {
    if (!this.isEnabled) return null;

    const event = this.metrics.imageLoads.find(
      (e) => e.mediaId === mediaId && !e.endTime
    );

    if (!event) return null;

    event.endTime = performance.now();
    event.loadTime = event.endTime - event.startTime;
    
    // Update title if provided
    if (title) {
      event.title = title;
    }

    // Track swipe time if this is the next image after another
    if (this.metrics.lastImageId && this.metrics.lastSwipeTime) {
      const swipeTime = event.endTime - this.metrics.lastSwipeTime;
      
      // Get titles for both images
      const fromImage = this.metrics.imageLoads.find(e => e.mediaId === this.metrics.lastImageId);
      const toImage = event;
      
      // Get latest scroll metrics
      const latestScroll = this.metrics.scrollMetrics[this.metrics.scrollMetrics.length - 1];
      
      this.metrics.swipeTimes.push({
        fromImageId: this.metrics.lastImageId,
        toImageId: mediaId,
        fromTitle: fromImage?.title,
        toTitle: toImage.title,
        timeMs: swipeTime,
        scrollVelocity: latestScroll?.velocity,
        scrollDirection: latestScroll?.direction,
        timestamp: event.endTime,
      });

      if (__DEV__) {
        console.log(`⏱️ Swipe Time: ${swipeTime.toFixed(0)}ms`, {
          from: this.metrics.lastImageId,
          to: mediaId,
          velocity: latestScroll?.velocity?.toFixed(0) || 'N/A',
        });
      }
    }

    // Update last loaded image
    this.metrics.lastSwipeTime = event.endTime;
    this.metrics.lastImageId = mediaId;

    if (__DEV__) {
      console.log(`✅ Image Load Complete: ${mediaId}`, {
        loadTime: `${event.loadTime.toFixed(0)}ms`,
      });
    }

    return event.loadTime;
  }

  /**
   * Track API call start
   */
  trackApiCallStart(endpoint: string, method: string = 'GET'): string {
    if (!this.isEnabled) return '';

    const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const event: ApiCallEvent = {
      endpoint,
      method,
      startTime: performance.now(),
      requestId,
    };

    this.metrics.apiCalls.push(event);

    if (__DEV__) {
      console.log(`🌐 API Call Start: ${method} ${endpoint}`, {
        requestId,
        timestamp: event.startTime,
      });
    }

    return requestId;
  }

  /**
   * Start tracking frame rate (FPS)
   */
  startFrameTracking(): void {
    if (!this.isEnabled || this.metrics.frameTrackingActive) return;

    this.metrics.frameTrackingActive = true;
    this.metrics.lastFrameTime = performance.now();

    const trackFrame = () => {
      if (!this.metrics.frameTrackingActive) return;

      const now = performance.now();
      const frameTime = this.metrics.lastFrameTime
        ? now - this.metrics.lastFrameTime
        : this.TARGET_FRAME_TIME;

      const fps = frameTime > 0 ? 1000 / frameTime : this.TARGET_FPS;
      const isDropped = frameTime > this.TARGET_FRAME_TIME * 1.5; // >25ms = dropped frame

      this.metrics.frameMetrics.push({
        frameTime,
        fps,
        timestamp: now,
        isDropped,
      });

      // Keep only last 120 frames (2 seconds at 60fps) to prevent memory issues
      if (this.metrics.frameMetrics.length > 120) {
        this.metrics.frameMetrics.shift();
      }

      this.metrics.lastFrameTime = now;

      // Schedule next frame
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(trackFrame);
      } else {
        // Fallback for platforms without requestAnimationFrame
        setTimeout(trackFrame, 16); // ~60fps
      }
    };

    // Start tracking on next frame
    if (typeof requestAnimationFrame !== 'undefined') {
      this.frameTrackingInterval = requestAnimationFrame(trackFrame) as any;
    } else {
      this.frameTrackingInterval = setTimeout(trackFrame, 16) as any;
    }
  }

  /**
   * Stop tracking frame rate
   */
  stopFrameTracking(): void {
    this.metrics.frameTrackingActive = false;
    if (this.frameTrackingInterval !== null) {
      if (typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this.frameTrackingInterval);
      } else {
        clearTimeout(this.frameTrackingInterval);
      }
      this.frameTrackingInterval = null;
    }
  }

  /**
   * Track scroll performance (velocity + render time + frame drops)
   */
  trackScrollPerformance(velocity: number, renderStartTime: number): void {
    if (!this.isEnabled) return;

    const renderEndTime = performance.now();
    const renderTime = renderEndTime - renderStartTime;

    // Count frame drops during this scroll (frames with time > 25ms)
    const recentFrames = this.metrics.frameMetrics.slice(-30); // Last 30 frames (~0.5s)
    const frameDrops = recentFrames.filter(f => f.isDropped).length;

    this.metrics.scrollPerformance.push({
      scrollVelocity: velocity,
      renderTime,
      timestamp: renderEndTime,
      frameDrops,
    });

    // Keep only last 50 scroll performance metrics
    if (this.metrics.scrollPerformance.length > 50) {
      this.metrics.scrollPerformance.shift();
    }
  }

  /**
   * Track scroll metrics (velocity, direction)
   */
  trackScrollMetrics(velocity: number, direction: 'up' | 'down' | 'idle'): void {
    if (!this.isEnabled) return;

    this.metrics.scrollMetrics.push({
      velocity,
      direction,
      timestamp: performance.now(),
    });

    // Keep only last 100 scroll metrics to prevent memory issues
    if (this.metrics.scrollMetrics.length > 100) {
      this.metrics.scrollMetrics.shift();
    }
  }

  /**
   * Track API call completion
   */
  trackApiCallEnd(requestId: string): number | null {
    if (!this.isEnabled) return null;

    const event = this.metrics.apiCalls.find(
      (e) => e.requestId === requestId && !e.endTime
    );

    if (!event) return null;

    event.endTime = performance.now();
    event.duration = event.endTime - event.startTime;

    if (__DEV__) {
      console.log(`✅ API Call Complete: ${event.method} ${event.endpoint}`, {
        duration: `${event.duration.toFixed(0)}ms`,
        requestId,
      });
    }

    return event.duration;
  }

  /**
   * Get performance summary
   */
  getSummary(): {
    totalImagesLoaded: number;
    averageImageLoadTime: number;
    totalApiCalls: number;
    averageApiCallTime: number;
    totalSwipeTimes: number;
    averageSwipeTime: number;
    databaseQueries: number; // Estimated from API calls
    currentFPS: number;
    averageFPS: number;
    droppedFrames: number;
    droppedFramePercentage: number;
    averageScrollRenderTime: number;
    averageScrollVelocity: number;
  } {
    const loadedImages = this.metrics.imageLoads.filter((e) => e.loadTime);
    const completedApiCalls = this.metrics.apiCalls.filter((e) => e.duration);
    const swipeTimes = this.metrics.swipeTimes;

    const avgImageLoadTime =
      loadedImages.length > 0
        ? loadedImages.reduce((sum, e) => sum + (e.loadTime || 0), 0) /
          loadedImages.length
        : 0;

    const avgApiCallTime =
      completedApiCalls.length > 0
        ? completedApiCalls.reduce((sum, e) => sum + (e.duration || 0), 0) /
          completedApiCalls.length
        : 0;

    const avgSwipeTime =
      swipeTimes.length > 0
        ? swipeTimes.reduce((sum, s) => sum + s.timeMs, 0) / swipeTimes.length
        : 0;

    // Estimate database queries: Each API call to /media typically triggers 1-3 DB queries
    // (media query + access filtering + like status query)
    const estimatedDbQueries = completedApiCalls.length * 2.5; // Average estimate

    // Calculate FPS metrics
    const recentFrames = this.metrics.frameMetrics.slice(-60); // Last 60 frames (~1 second at 60fps)
    const currentFPS = recentFrames.length > 0
      ? recentFrames[recentFrames.length - 1]?.fps || this.TARGET_FPS
      : this.TARGET_FPS;
    const averageFPS = recentFrames.length > 0
      ? recentFrames.reduce((sum, f) => sum + f.fps, 0) / recentFrames.length
      : this.TARGET_FPS;
    const droppedFrames = recentFrames.filter(f => f.isDropped).length;
    const droppedFramePercentage = recentFrames.length > 0
      ? (droppedFrames / recentFrames.length) * 100
      : 0;

    // Calculate scroll performance metrics
    const recentScrollPerf = this.metrics.scrollPerformance.slice(-10); // Last 10 scroll events
    const averageScrollRenderTime = recentScrollPerf.length > 0
      ? recentScrollPerf.reduce((sum, s) => sum + s.renderTime, 0) / recentScrollPerf.length
      : 0;
    const averageScrollVelocity = recentScrollPerf.length > 0
      ? recentScrollPerf.reduce((sum, s) => sum + Math.abs(s.scrollVelocity), 0) / recentScrollPerf.length
      : 0;

    return {
      totalImagesLoaded: loadedImages.length,
      averageImageLoadTime: avgImageLoadTime,
      totalApiCalls: completedApiCalls.length,
      averageApiCallTime: avgApiCallTime,
      totalSwipeTimes: swipeTimes.length,
      averageSwipeTime: avgSwipeTime,
      databaseQueries: Math.round(estimatedDbQueries),
      currentFPS,
      averageFPS,
      droppedFrames,
      droppedFramePercentage,
      averageScrollRenderTime,
      averageScrollVelocity,
    };
  }

  /**
   * Get detailed metrics
   */
  getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  /**
   * Reset all metrics
   */
  reset(): void {
    this.stopFrameTracking(); // Stop frame tracking if active
    
    this.metrics = {
      imageLoads: [],
      apiCalls: [],
      swipeTimes: [],
      scrollMetrics: [],
      frameMetrics: [],
      scrollPerformance: [],
      lastSwipeTime: null,
      lastImageId: null,
      lastFrameTime: null,
      frameTrackingActive: false,
    };

    if (__DEV__) {
      console.log('🔄 Performance metrics reset');
    }
  }

  /**
   * Get last N image load times during scroll
   */
  getLastNImageLoadTimes(count: number = 4): Array<{
    mediaId: string;
    title?: string;
    loadTime: number;
    timestamp: number;
  }> {
    const loadedImages = this.metrics.imageLoads
      .filter((e) => e.loadTime && e.endTime)
      .sort((a, b) => (b.endTime || 0) - (a.endTime || 0)) // Sort by most recent
      .slice(0, count)
      .map((e) => ({
        mediaId: e.mediaId,
        title: e.title,
        loadTime: e.loadTime || 0,
        timestamp: e.endTime || 0,
      }));

    return loadedImages.reverse(); // Return in chronological order (oldest to newest)
  }

  /**
   * Get last N swipe times with full details
   */
  getLastNSwipeTimes(count: number = 4): SwipeEvent[] {
    return this.metrics.swipeTimes.slice(-count);
  }

  /**
   * Print summary to console
   */
  printSummary(): void {
    const summary = this.getSummary();

    console.log('\n📊 PERFORMANCE SUMMARY');
    console.log('═'.repeat(50));
    console.log(`Total Images Loaded: ${summary.totalImagesLoaded}`);
    console.log(
      `Avg Image Load Time: ${summary.averageImageLoadTime.toFixed(0)}ms`
    );
    console.log(`Total API Calls: ${summary.totalApiCalls}`);
    console.log(`Avg API Call Time: ${summary.averageApiCallTime.toFixed(0)}ms`);
    console.log(`Total Swipe Times: ${summary.totalSwipeTimes}`);
    console.log(`Avg Swipe Time: ${summary.averageSwipeTime.toFixed(0)}ms`);
    console.log(`Estimated DB Queries: ${summary.databaseQueries}`);
    console.log('═'.repeat(50));

    // Show recent swipe times
    if (this.metrics.swipeTimes.length > 0) {
      console.log('\nRecent Swipe Times:');
      this.metrics.swipeTimes
        .slice(-10)
        .forEach((swipe, index) => {
          console.log(
            `${index + 1}. ${swipe.timeMs.toFixed(0)}ms (${swipe.fromImageId.substring(0, 8)} → ${swipe.toImageId.substring(0, 8)})`
          );
        });
    }
  }

  /**
   * Enable/disable monitoring
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }
}

// Export singleton instance
export const performanceMonitor = new PerformanceMonitor();

// Make it globally available in dev mode
if (__DEV__ && typeof global !== 'undefined') {
  (global as any).performanceMonitor = performanceMonitor;
}
