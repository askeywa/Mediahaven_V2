import { exec } from 'child_process';
import { promisify } from 'util';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import config from '../config/environment';

const execAsync = promisify(exec);

interface ProcessVideoResult {
  originalPath: string;
  thumbnailPath: string;
  hlsPlaylistPath: string;
  duration: number;
  width: number;
  height: number;
  fileSize: number;
}

interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  codec: string;
  bitrate: number;
}

export class VideoService {
  private uploadDir: string;
  private thumbnailDir: string;
  private hlsDir: string;
  private ffmpegAvailable: boolean = false;

  constructor() {
    this.uploadDir = path.join(config.upload.uploadPath, 'videos', 'original');
    this.thumbnailDir = path.join(config.upload.uploadPath, 'videos', 'thumbnails');
    this.hlsDir = path.join(config.upload.uploadPath, 'videos', 'hls');
  }

  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.uploadDir, { recursive: true });
      await fs.mkdir(this.thumbnailDir, { recursive: true });
      await fs.mkdir(this.hlsDir, { recursive: true });
      
      // Check if FFmpeg is available
      this.ffmpegAvailable = await this.checkFFmpeg();
      
      if (this.ffmpegAvailable) {
        logger.info('📁 Video directories initialized | ✅ FFmpeg detected');
      } else {
        logger.warn('📁 Video directories initialized | ⚠️ FFmpeg not found - video processing disabled');
      }
    } catch (error) {
      logger.error('Failed to initialize video directories:', error);
      throw error;
    }
  }

  async checkFFmpeg(): Promise<boolean> {
    try {
      await execAsync('ffmpeg -version');
      return true;
    } catch {
      return false;
    }
  }

  async processVideo(
    inputPath: string,
    originalFilename: string
  ): Promise<ProcessVideoResult> {
    if (!this.ffmpegAvailable) {
      throw new Error('FFmpeg is not installed. Video processing is unavailable.');
    }

    const uniqueId = uuidv4();
    const ext = path.extname(originalFilename).toLowerCase();
    const baseName = `${uniqueId}${ext}`;

    try {
      // Get video metadata
      const metadata = await this.getVideoMetadata(inputPath);

      // Save original to permanent location
      const originalPath = path.join(this.uploadDir, baseName);
      await fs.copyFile(inputPath, originalPath);

      // Generate thumbnail at 2-second mark
      const thumbnailPath = path.join(
        this.thumbnailDir,
        `${uniqueId}.jpg`
      );
      await this.generateThumbnail(originalPath, thumbnailPath, 2);

      // Generate HLS playlist
      const hlsOutputDir = path.join(this.hlsDir, uniqueId);
      await fs.mkdir(hlsOutputDir, { recursive: true });
      
      const hlsPlaylistPath = await this.generateHLS(
        originalPath,
        hlsOutputDir,
        metadata
      );

      // Get file size
      const stats = await fs.stat(originalPath);

      logger.info(`✅ Video processed successfully: ${baseName}`);

      return {
        originalPath: path.relative(config.upload.uploadPath, originalPath),
        thumbnailPath: path.relative(config.upload.uploadPath, thumbnailPath),
        hlsPlaylistPath: path.relative(config.upload.uploadPath, hlsPlaylistPath),
        duration: metadata.duration,
        width: metadata.width,
        height: metadata.height,
        fileSize: stats.size,
      };
    } catch (error) {
      logger.error('Video processing failed:', error);
      throw new Error('Failed to process video');
    }
  }

  async getVideoMetadata(inputPath: string): Promise<VideoMetadata> {
    if (!this.ffmpegAvailable) {
      throw new Error('FFmpeg is not installed');
    }

    try {
      const { stdout } = await execAsync(
        `ffprobe -v quiet -print_format json -show_format -show_streams "${inputPath}"`
      );

      const data = JSON.parse(stdout);
      const videoStream = data.streams.find(
        (s: { codec_type: string }) => s.codec_type === 'video'
      );

      return {
        duration: Math.floor(parseFloat(data.format.duration) || 0),
        width: videoStream?.width || 0,
        height: videoStream?.height || 0,
        codec: videoStream?.codec_name || 'unknown',
        bitrate: parseInt(data.format.bit_rate) || 0,
      };
    } catch (error) {
      logger.error('Failed to extract video metadata:', error);
      throw error;
    }
  }

  async generateThumbnail(
    inputPath: string,
    outputPath: string,
    timeSeconds: number = 2
  ): Promise<void> {
    if (!this.ffmpegAvailable) {
      throw new Error('FFmpeg is not installed');
    }

    try {
      await execAsync(
        `ffmpeg -i "${inputPath}" -ss ${timeSeconds} -vframes 1 -vf scale=640:-1 "${outputPath}"`
      );
      logger.info(`✅ Thumbnail generated: ${path.basename(outputPath)}`);
    } catch (error) {
      logger.error('Thumbnail generation failed:', error);
      throw error;
    }
  }

  async generateHLS(
    inputPath: string,
    outputDir: string,
    metadata: VideoMetadata
  ): Promise<string> {
    if (!this.ffmpegAvailable) {
      throw new Error('FFmpeg is not installed');
    }

    const playlistPath = path.join(outputDir, 'playlist.m3u8');

    try {
      // Determine quality variants based on source resolution
      const variants = this.determineQualityVariants(metadata.height);

      // Generate HLS with multiple quality variants
      const variantFlags = variants
        .map((v, i) => {
          return `-map 0:v -map 0:a -s:v:${i} ${v.resolution} -b:v:${i} ${v.bitrate} -maxrate:v:${i} ${v.maxrate} -bufsize:v:${i} ${v.bufsize}`;
        })
        .join(' ');

      const variantStreamMap = variants
        .map((v, i) => `v:${i},a:${i},name:${v.name}`)
        .join(' ');

      await execAsync(
        `ffmpeg -i "${inputPath}" ` +
        `-c:v libx264 -c:a aac ` +
        `-hls_time 6 -hls_list_size 0 ` +
        `-hls_segment_filename "${outputDir}/segment_%v_%03d.ts" ` +
        `${variantFlags} ` +
        `-var_stream_map "${variantStreamMap}" ` +
        `-master_pl_name playlist.m3u8 ` +
        `-f hls "${outputDir}/stream_%v.m3u8"`
      );

      logger.info(`✅ HLS playlist generated: ${path.basename(outputDir)}`);
      return playlistPath;
    } catch (error) {
      logger.error('HLS generation failed:', error);
      throw error;
    }
  }

  private determineQualityVariants(sourceHeight: number): Array<{
    name: string;
    resolution: string;
    bitrate: string;
    maxrate: string;
    bufsize: string;
  }> {
    const variants = [
      {
        name: '360p',
        resolution: '640x360',
        bitrate: '800k',
        maxrate: '856k',
        bufsize: '1200k',
        minSourceHeight: 360,
      },
      {
        name: '480p',
        resolution: '854x480',
        bitrate: '1400k',
        maxrate: '1498k',
        bufsize: '2100k',
        minSourceHeight: 480,
      },
      {
        name: '720p',
        resolution: '1280x720',
        bitrate: '2800k',
        maxrate: '2996k',
        bufsize: '4200k',
        minSourceHeight: 720,
      },
      {
        name: '1080p',
        resolution: '1920x1080',
        bitrate: '5000k',
        maxrate: '5350k',
        bufsize: '7500k',
        minSourceHeight: 1080,
      },
    ];

    return variants.filter((v) => sourceHeight >= v.minSourceHeight);
  }

  async deleteVideo(relativePath: string): Promise<void> {
    try {
      const fullPath = path.join(config.upload.uploadPath, relativePath);
      await fs.unlink(fullPath);
      logger.info(`🗑️ Deleted video: ${relativePath}`);
    } catch (error) {
      logger.error(`Failed to delete video: ${relativePath}`, error);
      throw error;
    }
  }

  async deleteHLSDirectory(relativePath: string): Promise<void> {
    try {
      const fullPath = path.join(config.upload.uploadPath, path.dirname(relativePath));
      await fs.rm(fullPath, { recursive: true, force: true });
      logger.info(`🗑️ Deleted HLS directory: ${relativePath}`);
    } catch (error) {
      logger.error(`Failed to delete HLS directory: ${relativePath}`, error);
      throw error;
    }
  }
}

export default new VideoService();

