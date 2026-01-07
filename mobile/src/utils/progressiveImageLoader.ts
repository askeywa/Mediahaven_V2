/**
 * Progressive Image Loader
 * 
 * Loads images with timeout-based quality fallback:
 * 1. Try original (high quality) - timeout: 3 seconds
 * 2. If timeout, try medium quality - timeout: 2 seconds  
 * 3. If timeout, fallback to thumbnail
 */

export type ImageQuality = 'original' | 'medium' | 'thumbnail';

export interface ProgressiveImageState {
  currentQuality: ImageQuality;
  imageUrl: string;
  isLoading: boolean;
  error: boolean;
}

export interface ProgressiveImageOptions {
  originalUrl: string;
  mediumUrl?: string;
  thumbnailUrl?: string;
  originalTimeout?: number; // milliseconds, default 3000
  mediumTimeout?: number; // milliseconds, default 2000
  onQualityChange?: (quality: ImageQuality, url: string) => void;
}

/**
 * Progressive image loader with timeout-based quality fallback
 */
export class ProgressiveImageLoader {
  private originalTimeout: number;
  private mediumTimeout: number;
  private originalTimer: NodeJS.Timeout | null = null;
  private mediumTimer: NodeJS.Timeout | null = null;
  private currentQuality: ImageQuality = 'original';
  private onQualityChange?: (quality: ImageQuality, url: string) => void;
  private thumbnailUrl?: string;

  constructor(options: ProgressiveImageOptions) {
    this.originalTimeout = options.originalTimeout || 3000;
    this.mediumTimeout = options.mediumTimeout || 2000;
    this.onQualityChange = options.onQualityChange;
    this.thumbnailUrl = options.thumbnailUrl;
  }

  /**
   * Start progressive loading
   * PHASE 4: Returns thumbnail first for instant feedback, then upgrades to preview → original
   */
  startLoading(
    originalUrl: string,
    mediumUrl?: string,
    thumbnailUrl?: string
  ): {
    initialUrl: string;
    onLoadStart: () => void;
    onLoadEnd: () => void;
    onError: () => void;
  } {
    // Clear any existing timers
    this.clearTimers();

    // PHASE 4: Start with thumbnail for instant visual feedback
    // Then upgrade: thumbnail → preview (medium) → original
    this.currentQuality = thumbnailUrl ? 'thumbnail' : (mediumUrl ? 'medium' : 'original');
    let loaded = false;
    
    // If starting with thumbnail, immediately start loading preview in background
    if (thumbnailUrl && mediumUrl) {
      // Start loading preview after thumbnail is shown
      setTimeout(() => {
        if (this.currentQuality === 'thumbnail' && mediumUrl) {
          const url = this.switchToMedium(mediumUrl, thumbnailUrl);
          if (url && this.onQualityChange) {
            this.onQualityChange('medium', url);
          }
        }
      }, 100); // Small delay to let thumbnail render first
    }

    // Set timeout for original
    this.originalTimer = setTimeout(() => {
      if (!loaded) {
        if (mediumUrl) {
          const url = this.switchToMedium(mediumUrl, thumbnailUrl);
          if (url && this.onQualityChange) {
            this.onQualityChange('medium', url);
          }
        } else if (thumbnailUrl) {
          const url = this.switchToThumbnail(thumbnailUrl);
          if (url && this.onQualityChange) {
            this.onQualityChange('thumbnail', url);
          }
        }
      }
    }, this.originalTimeout);

    // PHASE 4: Return thumbnail first for instant display, then upgrade
    const initialUrl = thumbnailUrl || mediumUrl || originalUrl;
    
    return {
      initialUrl,
      onLoadStart: () => {
        // Loading started
      },
      onLoadEnd: () => {
        loaded = true;
        this.clearTimers();
        // Successfully loaded current quality
        // PHASE 4: Auto-upgrade to next quality after current loads
        if (this.currentQuality === 'thumbnail' && mediumUrl) {
          // Upgrade to preview (medium) after thumbnail loads
          setTimeout(() => {
            const url = this.switchToMedium(mediumUrl, thumbnailUrl);
            if (url && this.onQualityChange) {
              this.onQualityChange('medium', url);
            }
          }, 100);
        } else if (this.currentQuality === 'medium' && originalUrl) {
          // Upgrade to original after preview loads
          setTimeout(() => {
            this.currentQuality = 'original';
            if (this.onQualityChange) {
              this.onQualityChange('original', originalUrl);
            }
          }, 100);
        }
      },
      onError: () => {
        // Current quality failed, try next quality
        if (this.currentQuality === 'thumbnail' && mediumUrl) {
          const url = this.switchToMedium(mediumUrl, thumbnailUrl);
          if (url && this.onQualityChange) {
            this.onQualityChange('medium', url);
          }
        } else if (this.currentQuality === 'medium' && originalUrl) {
          this.currentQuality = 'original';
          if (this.onQualityChange) {
            this.onQualityChange('original', originalUrl);
          }
        } else if (this.currentQuality === 'original' && mediumUrl) {
          const url = this.switchToMedium(mediumUrl, thumbnailUrl);
          if (url && this.onQualityChange) {
            this.onQualityChange('medium', url);
          }
        }
      },
    };
  }

  switchToMedium(mediumUrl: string, thumbnailUrl?: string): string | null {
    if (this.currentQuality === 'medium' || this.currentQuality === 'thumbnail') {
      return null; // Already switched
    }

    this.currentQuality = 'medium';
    this.clearTimers();
    const thumbUrl = thumbnailUrl || this.thumbnailUrl;

    // Set timeout for medium - if it also takes too long, switch to thumbnail
    this.mediumTimer = setTimeout(() => {
      // Medium timeout - switch to thumbnail
      if (thumbUrl) {
        const url = this.switchToThumbnail(thumbUrl);
        if (url && this.onQualityChange) {
          this.onQualityChange('thumbnail', url);
        }
      }
    }, this.mediumTimeout);

    return mediumUrl;
  }

  switchToThumbnail(thumbnailUrl: string): string | null {
    if (this.currentQuality === 'thumbnail') {
      return null; // Already on thumbnail
    }

    this.currentQuality = 'thumbnail';
    this.clearTimers();

    return thumbnailUrl;
  }

  private clearTimers() {
    if (this.originalTimer) {
      clearTimeout(this.originalTimer);
      this.originalTimer = null;
    }
    if (this.mediumTimer) {
      clearTimeout(this.mediumTimer);
      this.mediumTimer = null;
    }
  }

  getCurrentQuality(): ImageQuality {
    return this.currentQuality;
  }

  cleanup() {
    this.clearTimers();
  }
}

/**
 * Get medium quality image URL
 */
export const getMediumImageUrl = (mediumPath: string | undefined, baseUrl: string): string | undefined => {
  if (!mediumPath) return undefined;
  const cleanPath = mediumPath.startsWith('/') ? mediumPath.slice(1) : mediumPath;
  return `${baseUrl}/uploads/${cleanPath}`;
};

