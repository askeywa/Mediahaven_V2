/**
 * PHASE 3: Image Loading Priority System
 * 
 * Manages image loading based on scroll velocity and item visibility
 * Implements priority queue for efficient image loading
 */

export type LoadingPriority = 'high' | 'medium' | 'low' | 'paused';

export interface ImageLoadTask {
  id: string;
  url: string;
  priority: LoadingPriority;
  onLoad?: () => void;
  onError?: () => void;
}

/**
 * Priority-based image loading queue
 * Manages loading tasks based on priority and scroll state
 */
export class ImageLoadingQueue {
  private highPriorityQueue: ImageLoadTask[] = [];
  private mediumPriorityQueue: ImageLoadTask[] = [];
  private lowPriorityQueue: ImageLoadTask[] = [];
  private pausedTasks: Map<string, ImageLoadTask> = new Map();
  private activeLoads: Set<string> = new Set();
  private maxConcurrentLoads: number = 6; // Limit concurrent image loads

  /**
   * Add image load task to queue
   */
  enqueue(task: ImageLoadTask): void {
    // Remove from paused if exists
    this.pausedTasks.delete(task.id);

    // Remove from any existing queue
    this.removeFromQueues(task.id);

    // Add to appropriate queue based on priority
    switch (task.priority) {
      case 'high':
        this.highPriorityQueue.push(task);
        break;
      case 'medium':
        this.mediumPriorityQueue.push(task);
        break;
      case 'low':
        this.lowPriorityQueue.push(task);
        break;
      case 'paused':
        this.pausedTasks.set(task.id, task);
        return; // Don't process paused tasks
    }

    // Process queue
    this.processQueue();
  }

  /**
   * Update priority of existing task
   */
  updatePriority(id: string, newPriority: LoadingPriority): void {
    // Find task in queues
    let task: ImageLoadTask | undefined;

    // Search in high priority
    task = this.highPriorityQueue.find((t) => t.id === id);
    if (task) {
      this.highPriorityQueue = this.highPriorityQueue.filter((t) => t.id !== id);
      task.priority = newPriority;
      this.enqueue(task);
      return;
    }

    // Search in medium priority
    task = this.mediumPriorityQueue.find((t) => t.id === id);
    if (task) {
      this.mediumPriorityQueue = this.mediumPriorityQueue.filter((t) => t.id !== id);
      task.priority = newPriority;
      this.enqueue(task);
      return;
    }

    // Search in low priority
    task = this.lowPriorityQueue.find((t) => t.id === id);
    if (task) {
      this.lowPriorityQueue = this.lowPriorityQueue.filter((t) => t.id !== id);
      task.priority = newPriority;
      this.enqueue(task);
      return;
    }

    // Search in paused
    task = this.pausedTasks.get(id);
    if (task) {
      this.pausedTasks.delete(id);
      task.priority = newPriority;
      this.enqueue(task);
    }
  }

  /**
   * Remove task from queue
   */
  remove(id: string): void {
    this.removeFromQueues(id);
    this.pausedTasks.delete(id);
    this.activeLoads.delete(id);
  }

  /**
   * Pause all low priority tasks (during fast scrolling)
   */
  pauseLowPriority(): void {
    // Move low priority tasks to paused
    this.lowPriorityQueue.forEach((task) => {
      task.priority = 'paused';
      this.pausedTasks.set(task.id, task);
    });
    this.lowPriorityQueue = [];
  }

  /**
   * Resume paused tasks (when scrolling slows)
   */
  resumePaused(): void {
    const tasks = Array.from(this.pausedTasks.values());
    this.pausedTasks.clear();

    tasks.forEach((task) => {
      // Restore to low priority
      task.priority = 'low';
      this.enqueue(task);
    });
  }

  /**
   * Process queue and start loading images
   */
  private processQueue(): void {
    while (
      this.activeLoads.size < this.maxConcurrentLoads &&
      (this.highPriorityQueue.length > 0 ||
        this.mediumPriorityQueue.length > 0 ||
        this.lowPriorityQueue.length > 0)
    ) {
      let task: ImageLoadTask | undefined;

      // Get task from highest priority queue
      if (this.highPriorityQueue.length > 0) {
        task = this.highPriorityQueue.shift();
      } else if (this.mediumPriorityQueue.length > 0) {
        task = this.mediumPriorityQueue.shift();
      } else if (this.lowPriorityQueue.length > 0) {
        task = this.lowPriorityQueue.shift();
      }

      if (task) {
        this.startLoading(task);
      }
    }
  }

  /**
   * Start loading an image
   * Note: In React Native, actual loading is handled by Image component
   * This method just tracks the task and calls callbacks
   */
  private startLoading(task: ImageLoadTask): void {
    this.activeLoads.add(task.id);
    
    // In React Native, we don't preload here
    // The MediaCard component will handle actual loading
    // This queue is used for priority management only
    
    // Simulate load completion for queue management
    // Actual loading happens in MediaCard based on priority
    setTimeout(() => {
      this.activeLoads.delete(task.id);
      this.processQueue(); // Process next item
    }, 0);
  }

  /**
   * Remove task from all queues
   */
  private removeFromQueues(id: string): void {
    this.highPriorityQueue = this.highPriorityQueue.filter((t) => t.id !== id);
    this.mediumPriorityQueue = this.mediumPriorityQueue.filter((t) => t.id !== id);
    this.lowPriorityQueue = this.lowPriorityQueue.filter((t) => t.id !== id);
  }

  /**
   * Clear all queues
   */
  clear(): void {
    this.highPriorityQueue = [];
    this.mediumPriorityQueue = [];
    this.lowPriorityQueue = [];
    this.pausedTasks.clear();
    this.activeLoads.clear();
  }

  /**
   * Get queue statistics
   */
  getStats() {
    return {
      highPriority: this.highPriorityQueue.length,
      mediumPriority: this.mediumPriorityQueue.length,
      lowPriority: this.lowPriorityQueue.length,
      paused: this.pausedTasks.size,
      active: this.activeLoads.size,
    };
  }
}

// Global image loading queue instance
export const imageLoadingQueue = new ImageLoadingQueue();

/**
 * Determine loading priority based on scroll state and item position
 */
export function determineLoadingPriority(
  isFastScrolling: boolean,
  isVisible: boolean,
  isInNextZone: boolean
): LoadingPriority {
  // During fast scrolling, pause everything except visible items
  if (isFastScrolling) {
    return isVisible ? 'high' : 'paused';
  }

  // Normal scrolling: prioritize visible items
  if (isVisible) {
    return 'high';
  }

  // Next zone items get medium priority
  if (isInNextZone) {
    return 'medium';
  }

  // Everything else is low priority
  return 'low';
}

