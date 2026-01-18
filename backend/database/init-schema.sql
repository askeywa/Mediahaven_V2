-- Media Haven Database Schema
-- This file contains the complete database schema for the Media Haven application
-- Run this script once when setting up the database for the first time

-- ============================================================================
-- Table: users
-- ============================================================================
-- Stores user account information
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  profile_pic_url TEXT,
  subscription_plan VARCHAR(50) NOT NULL DEFAULT 'free' CHECK (subscription_plan IN ('free', 'paid')),
  subscription_start_date TIMESTAMP WITH TIME ZONE,
  subscription_end_date TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  biometric_enabled BOOLEAN NOT NULL DEFAULT false,
  biometric_public_key TEXT,
  mfa_enabled BOOLEAN NOT NULL DEFAULT false,
  mfa_secret TEXT,
  last_login TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for users table
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);

-- ============================================================================
-- Table: media_content
-- ============================================================================
-- Stores media files (images and videos)
CREATE TABLE IF NOT EXISTS media_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50) NOT NULL CHECK (type IN ('image', 'video')),
  title VARCHAR(500) NOT NULL,
  description TEXT,
  original_filename VARCHAR(500),
  full_res_path TEXT NOT NULL, -- Full resolution path
  thumbnail_path TEXT, -- Thumbnail path
  low_quality_path TEXT, -- Low quality preview path
  hls_playlist_path TEXT, -- HLS playlist path for videos
  duration INTEGER, -- Duration in seconds (for videos)
  file_size BIGINT NOT NULL,
  width INTEGER,
  height INTEGER,
  mime_type VARCHAR(100) NOT NULL,
  processing_status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  processing_error TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  dislike_count INTEGER NOT NULL DEFAULT 0,
  is_premium BOOLEAN NOT NULL DEFAULT false,
  upload_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for media_content table
CREATE INDEX IF NOT EXISTS idx_media_content_type ON media_content(type);
CREATE INDEX IF NOT EXISTS idx_media_content_processing_status ON media_content(processing_status);
CREATE INDEX IF NOT EXISTS idx_media_content_upload_date ON media_content(upload_date DESC);
CREATE INDEX IF NOT EXISTS idx_media_content_is_premium ON media_content(is_premium);

-- ============================================================================
-- Table: categories
-- ============================================================================
-- Media categories
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- Table: media_categories
-- ============================================================================
-- Junction table for media-category relationships
CREATE TABLE IF NOT EXISTS media_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_media_category UNIQUE (media_id, category_id)
);

-- Indexes for media_categories table
CREATE INDEX IF NOT EXISTS idx_media_categories_media_id ON media_categories(media_id);
CREATE INDEX IF NOT EXISTS idx_media_categories_category_id ON media_categories(category_id);

-- ============================================================================
-- Table: tags
-- ============================================================================
-- Media tags
CREATE TABLE IF NOT EXISTS tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- Table: media_tags
-- ============================================================================
-- Junction table for media-tag relationships
CREATE TABLE IF NOT EXISTS media_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_media_tag UNIQUE (media_id, tag_id)
);

-- Indexes for media_tags table
CREATE INDEX IF NOT EXISTS idx_media_tags_media_id ON media_tags(media_id);
CREATE INDEX IF NOT EXISTS idx_media_tags_tag_id ON media_tags(tag_id);

-- ============================================================================
-- Table: user_reactions
-- ============================================================================
-- User reactions to media (likes/dislikes)
CREATE TABLE IF NOT EXISTS user_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  reaction_type VARCHAR(50) NOT NULL CHECK (reaction_type IN ('like', 'dislike')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_user_media_reaction UNIQUE (user_id, media_id)
);

-- Indexes for user_reactions table
CREATE INDEX IF NOT EXISTS idx_user_reactions_user_id ON user_reactions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_reactions_media_id ON user_reactions(media_id);
CREATE INDEX IF NOT EXISTS idx_user_reactions_reaction_type ON user_reactions(reaction_type);

-- ============================================================================
-- Table: user_favorites
-- ============================================================================
-- User's favorite media
CREATE TABLE IF NOT EXISTS user_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_user_favorite UNIQUE (user_id, media_id)
);

-- Indexes for user_favorites table
CREATE INDEX IF NOT EXISTS idx_user_favorites_user_id ON user_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_user_favorites_media_id ON user_favorites(media_id);

-- ============================================================================
-- Table: watch_history
-- ============================================================================
-- User's watch history for videos
CREATE TABLE IF NOT EXISTS watch_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  watched_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  watch_duration INTEGER, -- Duration watched in seconds
  is_completed BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT unique_user_media_watch UNIQUE (user_id, media_id)
);

-- Indexes for watch_history table
CREATE INDEX IF NOT EXISTS idx_watch_history_user_id ON watch_history(user_id);
CREATE INDEX IF NOT EXISTS idx_watch_history_media_id ON watch_history(media_id);
CREATE INDEX IF NOT EXISTS idx_watch_history_watched_at ON watch_history(watched_at DESC);

-- ============================================================================
-- Table: comments
-- ============================================================================
-- Comments on media
CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  parent_comment_id UUID REFERENCES comments(id) ON DELETE CASCADE, -- For nested comments
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for comments table
CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_media_id ON comments(media_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent_id ON comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments(created_at DESC);

-- ============================================================================
-- Table: collections
-- ============================================================================
-- User-created media collections
CREATE TABLE IF NOT EXISTS collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_user_collection_name UNIQUE (user_id, name)
);

-- Indexes for collections table
CREATE INDEX IF NOT EXISTS idx_collections_user_id ON collections(user_id);
CREATE INDEX IF NOT EXISTS idx_collections_is_public ON collections(is_public);

-- ============================================================================
-- Table: collection_media
-- ============================================================================
-- Junction table for collection-media relationships
CREATE TABLE IF NOT EXISTS collection_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_collection_media UNIQUE (collection_id, media_id)
);

-- Indexes for collection_media table
CREATE INDEX IF NOT EXISTS idx_collection_media_collection_id ON collection_media(collection_id);
CREATE INDEX IF NOT EXISTS idx_collection_media_media_id ON collection_media(media_id);

-- ============================================================================
-- Folder Management Tables (already created by migration)
-- ============================================================================
-- These tables are created by the create_folders_tables.sql migration
-- - user_folders: User-created folders for organizing media
-- - media_folders: Junction table linking media to folders

-- ============================================================================
-- Functions and Triggers
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to relevant tables
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_media_content_updated_at BEFORE UPDATE ON media_content FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_collections_updated_at BEFORE UPDATE ON collections FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_reactions_updated_at BEFORE UPDATE ON user_reactions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Insert Default Data
-- ============================================================================

-- Insert default categories
INSERT INTO categories (name, description) VALUES
  ('Nature', 'Beautiful natural landscapes and wildlife'),
  ('Technology', 'Tech-related images and gadgets'),
  ('Art', 'Creative artwork and illustrations'),
  ('Sports', 'Action shots and sporting events'),
  ('Food', 'Delicious food photography'),
  ('Travel', 'Travel destinations and experiences'),
  ('Fashion', 'Fashion and lifestyle'),
  ('Architecture', 'Buildings and architectural designs'),
  ('Music', 'Music-related content'),
  ('Animals', 'Pets and wildlife')
ON CONFLICT (name) DO NOTHING;

-- Insert default tags
INSERT INTO tags (name) VALUES
  ('landscape'), ('portrait'), ('macro'), ('HDR'), ('black_and_white'),
  ('vintage'), ('modern'), ('abstract'), ('minimal'), ('colorful'),
  ('sunset'), ('sunrise'), ('night'), ('urban'), ('rural'),
  ('water'), ('sky'), ('mountain'), ('forest'), ('beach')
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- Comments
-- ============================================================================
COMMENT ON TABLE users IS 'User accounts and authentication information';
COMMENT ON TABLE media_content IS 'All media files (images and videos) in the system';
COMMENT ON TABLE categories IS 'Media categories for organization';
COMMENT ON TABLE media_categories IS 'Links media to categories (many-to-many)';
COMMENT ON TABLE tags IS 'Media tags for search and organization';
COMMENT ON TABLE media_tags IS 'Links media to tags (many-to-many)';
COMMENT ON TABLE user_reactions IS 'User likes/dislikes on media';
COMMENT ON TABLE user_favorites IS 'User favorite media items';
COMMENT ON TABLE watch_history IS 'Video watch history and progress';
COMMENT ON TABLE comments IS 'Comments on media (supports nested replies)';
COMMENT ON TABLE collections IS 'User-created media collections';
COMMENT ON TABLE collection_media IS 'Links collections to media items';
COMMENT ON TABLE user_folders IS 'User-created folders for organizing media (max 5 nesting levels)';
COMMENT ON TABLE media_folders IS 'Junction table linking media to folders (supports move and copy)';

-- ============================================================================
-- Database Setup Complete
-- ============================================================================
-- The Media Haven database schema is now ready for use.
-- Run this script once when setting up the database for the first time.