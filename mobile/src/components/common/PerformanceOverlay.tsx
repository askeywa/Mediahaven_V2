/**
 * Performance Overlay Component
 * Shows performance metrics on screen (for Expo Go)
 * Small floating window that doesn't block interaction
 */

import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Dimensions } from 'react-native';
import { performanceMonitor } from '../../utils/performanceMonitor';
import { colors, spacing, typography } from '../../utils/theme';

interface PerformanceOverlayProps {
  visible?: boolean;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const WINDOW_WIDTH = Math.min(320, SCREEN_WIDTH * 0.85); // 85% of screen or 320px max
const WINDOW_HEIGHT = Math.min(400, SCREEN_HEIGHT * 0.6); // 60% of screen or 400px max

const PerformanceOverlay: React.FC<PerformanceOverlayProps> = ({ visible: initialVisible = false }) => {
  const [isExpanded, setIsExpanded] = useState(initialVisible);
  const [metrics, setMetrics] = useState<any>(null);

  // Update metrics every second when expanded
  useEffect(() => {
    if (!isExpanded) return;

    const interval = setInterval(() => {
      const summary = performanceMonitor.getSummary();
      const last4Loads = performanceMonitor.getLastNImageLoadTimes(4);
      const last4Swipes = performanceMonitor.getLastNSwipeTimes(4);
      
      setMetrics({
        summary,
        last4Loads,
        last4Swipes,
      });
    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, [isExpanded]);

  const toggleExpanded = () => {
    setIsExpanded(!isExpanded);
  };

  const resetMetrics = () => {
    performanceMonitor.reset();
    setMetrics(null);
  };

  if (!isExpanded) {
    // Floating button to expand overlay
    return (
      <TouchableOpacity
        style={styles.floatingButton}
        onPress={toggleExpanded}
        activeOpacity={0.7}
      >
        <Text style={styles.buttonText}>📊</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.floatingWindow} pointerEvents="box-none">
      <View style={styles.windowContainer}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>📊 Metrics</Text>
          <View style={styles.headerButtons}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={resetMetrics}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.iconButtonText}>🔄</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={toggleExpanded}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.iconButtonText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Content */}
        <ScrollView 
          style={styles.content}
          showsVerticalScrollIndicator={true}
          nestedScrollEnabled={true}
        >
          {/* Summary Section */}
          {metrics?.summary && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>📈 Summary</Text>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Images Loaded:</Text>
                <Text style={styles.statValue}>{metrics.summary.totalImagesLoaded}</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Avg Load:</Text>
                <Text style={styles.statValue}>{metrics.summary.averageImageLoadTime.toFixed(0)}ms</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Avg Swipe:</Text>
                <Text style={styles.statValue}>{metrics.summary.averageSwipeTime.toFixed(0)}ms</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>API Calls:</Text>
                <Text style={styles.statValue}>{metrics.summary.totalApiCalls}</Text>
              </View>
            </View>
          )}

          {/* Frame Rate (FPS) Section */}
          {metrics?.summary && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>🎬 Frame Rate</Text>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Current FPS:</Text>
                <Text style={[
                  styles.statValue,
                  metrics.summary.currentFPS < 50 ? styles.warningValue : styles.successValue
                ]}>
                  {metrics.summary.currentFPS.toFixed(0)}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Avg FPS:</Text>
                <Text style={[
                  styles.statValue,
                  metrics.summary.averageFPS < 50 ? styles.warningValue : styles.successValue
                ]}>
                  {metrics.summary.averageFPS.toFixed(0)}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Dropped Frames:</Text>
                <Text style={[
                  styles.statValue,
                  metrics.summary.droppedFramePercentage > 10 ? styles.errorValue : styles.successValue
                ]}>
                  {metrics.summary.droppedFrames} ({metrics.summary.droppedFramePercentage.toFixed(1)}%)
                </Text>
              </View>
            </View>
          )}

          {/* Scroll Performance Section */}
          {metrics?.summary && metrics.summary.averageScrollRenderTime > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>📜 Scroll Performance</Text>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Avg Render Time:</Text>
                <Text style={[
                  styles.statValue,
                  metrics.summary.averageScrollRenderTime > 16 ? styles.warningValue : styles.successValue
                ]}>
                  {metrics.summary.averageScrollRenderTime.toFixed(1)}ms
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>Avg Velocity:</Text>
                <Text style={styles.statValue}>
                  {metrics.summary.averageScrollVelocity.toFixed(0)} px/s
                </Text>
              </View>
            </View>
          )}

          {/* Last 4 Image Load Times with Names */}
          {metrics?.last4Loads && metrics.last4Loads.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>📸 Last 4 Loads</Text>
              {metrics.last4Loads.map((load: any, index: number) => (
                <View key={index} style={styles.loadRow}>
                  <Text style={styles.loadIndex}>#{index + 1}</Text>
                  <View style={styles.loadDetails}>
                    <Text style={styles.loadTitle} numberOfLines={1}>
                      {load.title || load.mediaId.substring(0, 12) || 'Untitled'}
                    </Text>
                    <Text style={styles.loadTime}>{load.loadTime.toFixed(0)}ms</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Last 4 Swipe Times with Names and Parameters */}
          {metrics?.last4Swipes && metrics.last4Swipes.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>⏱️ Last 4 Swipes</Text>
              <Text style={styles.sectionSubtitle}>Time between images</Text>
              {metrics.last4Swipes.map((swipe: any, index: number) => (
                <View key={index} style={styles.swipeRow}>
                  <Text style={styles.swipeIndex}>#{index + 1}</Text>
                  <View style={styles.swipeDetails}>
                    <View style={styles.swipeInfo}>
                      <Text style={styles.swipeTitle} numberOfLines={1}>
                        {(swipe.fromTitle || swipe.fromImageId.substring(0, 10)) || 'Unknown'} → {' '}
                        {(swipe.toTitle || swipe.toImageId.substring(0, 10)) || 'Unknown'}
                      </Text>
                      {swipe.scrollVelocity !== undefined && (
                        <View style={styles.swipeParams}>
                          <Text style={styles.swipeParam}>
                            ⚡ {swipe.scrollVelocity.toFixed(0)} px/s
                          </Text>
                          {swipe.scrollDirection && swipe.scrollDirection !== 'idle' && (
                            <Text style={styles.swipeParam}>
                              {swipe.scrollDirection === 'down' ? '⬇️' : '⬆️'}
                            </Text>
                          )}
                        </View>
                      )}
                    </View>
                    <Text style={styles.swipeTime}>{swipe.timeMs.toFixed(0)}ms</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {(!metrics || (!metrics.last4Loads?.length && !metrics.last4Swipes?.length)) && (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                📱 Scroll to see metrics
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingButton: {
    position: 'absolute',
    bottom: 100,
    right: 20,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 9999,
  },
  buttonText: {
    fontSize: 24,
  },
  floatingWindow: {
    position: 'absolute',
    bottom: 100,
    right: 20,
    width: WINDOW_WIDTH,
    maxHeight: WINDOW_HEIGHT,
    zIndex: 9998,
  },
  windowContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.sm,
    backgroundColor: colors.primary,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  iconButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  content: {
    maxHeight: WINDOW_HEIGHT - 50, // Account for header
    padding: spacing.sm,
  },
  section: {
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: spacing.xs,
    color: colors.text,
  },
  sectionSubtitle: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  statValue: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.text,
  },
  loadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  loadIndex: {
    width: 24,
    fontSize: 10,
    fontWeight: 'bold',
    color: colors.primary,
  },
  loadDetails: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  loadTitle: {
    flex: 1,
    fontSize: 10,
    color: colors.text,
  },
  loadTime: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.primary,
  },
  swipeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  swipeIndex: {
    width: 24,
    fontSize: 10,
    fontWeight: 'bold',
    color: colors.primary,
  },
  swipeDetails: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  swipeInfo: {
    flex: 1,
  },
  swipeTitle: {
    fontSize: 10,
    color: colors.text,
    marginBottom: 2,
  },
  swipeParams: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
  },
  swipeParam: {
    fontSize: 9,
    color: colors.textSecondary,
  },
  swipeTime: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.primary,
    marginTop: 2,
  },
  emptyState: {
    padding: spacing.md,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  successValue: {
    color: '#22c55e', // green
  },
  warningValue: {
    color: '#f59e0b', // orange
  },
  errorValue: {
    color: '#ef4444', // red
  },
});

export default PerformanceOverlay;
