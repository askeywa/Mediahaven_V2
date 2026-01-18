const pool = require('./dist/config/database').default;

async function checkDatabaseStatus() {
  const client = await pool.connect();

  try {
    console.log('🔍 Checking database status...\n');

    // Check existing tables
    const tablesQuery = `
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename;
    `;

    const { rows: tables } = await client.query(tablesQuery);
    console.log('📋 Existing tables:');
    tables.forEach(table => {
      console.log(`   ✅ ${table.tablename}`);
    });
    console.log('');

    // Required tables for Media Haven
    const requiredTables = [
      'users',
      'media_content',
      'categories',
      'media_categories',
      'tags',
      'media_tags',
      'user_reactions',
      'user_favorites',
      'watch_history',
      'comments',
      'collections',
      'collection_media',
      'user_folders',
      'media_folders'
    ];

    console.log('🔍 Checking for missing tables...\n');

    const missingTables = requiredTables.filter(required =>
      !tables.some(existing => existing.tablename === required)
    );

    if (missingTables.length === 0) {
      console.log('✅ All required tables exist!');
      console.log('🎉 Database is ready to use.');
      return;
    }

    console.log('❌ Missing tables:', missingTables.join(', '));
    console.log('\n🔧 Creating missing tables...\n');

    // Create missing tables one by one
    for (const table of missingTables) {
      try {
        switch (table) {
          case 'users':
            await client.query(`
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
            `);
            console.log('✅ Created users table');
            break;

          case 'media_content':
            await client.query(`
              CREATE TABLE IF NOT EXISTS media_content (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                type VARCHAR(50) NOT NULL CHECK (type IN ('image', 'video')),
                title VARCHAR(500) NOT NULL,
                description TEXT,
                original_filename VARCHAR(500),
                full_res_path TEXT NOT NULL,
                thumbnail_path TEXT,
                low_quality_path TEXT,
                hls_playlist_path TEXT,
                duration INTEGER,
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
            `);
            console.log('✅ Created media_content table');
            break;

          case 'categories':
            await client.query(`
              CREATE TABLE IF NOT EXISTS categories (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                name VARCHAR(100) UNIQUE NOT NULL,
                description TEXT,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
              );
            `);
            console.log('✅ Created categories table');
            break;

          case 'media_categories':
            await client.query(`
              CREATE TABLE IF NOT EXISTS media_categories (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT unique_media_category UNIQUE (media_id, category_id)
              );
            `);
            console.log('✅ Created media_categories table');
            break;

          case 'tags':
            await client.query(`
              CREATE TABLE IF NOT EXISTS tags (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                name VARCHAR(100) UNIQUE NOT NULL,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
              );
            `);
            console.log('✅ Created tags table');
            break;

          case 'media_tags':
            await client.query(`
              CREATE TABLE IF NOT EXISTS media_tags (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT unique_media_tag UNIQUE (media_id, tag_id)
              );
            `);
            console.log('✅ Created media_tags table');
            break;

          case 'user_reactions':
            await client.query(`
              CREATE TABLE IF NOT EXISTS user_reactions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                reaction_type VARCHAR(50) NOT NULL CHECK (reaction_type IN ('like', 'dislike')),
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT unique_user_media_reaction UNIQUE (user_id, media_id)
              );
            `);
            console.log('✅ Created user_reactions table');
            break;

          case 'user_favorites':
            await client.query(`
              CREATE TABLE IF NOT EXISTS user_favorites (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT unique_user_favorite UNIQUE (user_id, media_id)
              );
            `);
            console.log('✅ Created user_favorites table');
            break;

          case 'watch_history':
            await client.query(`
              CREATE TABLE IF NOT EXISTS watch_history (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                watched_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                watch_duration INTEGER,
                is_completed BOOLEAN NOT NULL DEFAULT false,
                CONSTRAINT unique_user_media_watch UNIQUE (user_id, media_id)
              );
            `);
            console.log('✅ Created watch_history table');
            break;

          case 'comments':
            await client.query(`
              CREATE TABLE IF NOT EXISTS comments (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                content TEXT NOT NULL,
                parent_comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
              );
            `);
            console.log('✅ Created comments table');
            break;

          case 'collections':
            await client.query(`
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
            `);
            console.log('✅ Created collections table');
            break;

          case 'collection_media':
            await client.query(`
              CREATE TABLE IF NOT EXISTS collection_media (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                collection_id UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
                media_id UUID NOT NULL REFERENCES media_content(id) ON DELETE CASCADE,
                added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT unique_collection_media UNIQUE (collection_id, media_id)
              );
            `);
            console.log('✅ Created collection_media table');
            break;
        }
      } catch (error) {
        console.warn(`⚠️ Failed to create ${table}:`, error.message);
      }
    }

    // Check if we need default data
    console.log('\n📝 Checking for default data...\n');

    // Check categories
    const { rows: categoryCount } = await client.query('SELECT COUNT(*) as count FROM categories');
    if (parseInt(categoryCount[0].count) === 0) {
      console.log('📝 Adding default categories...');
      await client.query(`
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
      `);
      console.log('✅ Default categories added');
    } else {
      console.log(`✅ Categories already exist (${categoryCount[0].count} found)`);
    }

    // Check tags
    const { rows: tagCount } = await client.query('SELECT COUNT(*) as count FROM tags');
    if (parseInt(tagCount[0].count) === 0) {
      console.log('📝 Adding default tags...');
      await client.query(`
        INSERT INTO tags (name) VALUES
          ('landscape'), ('portrait'), ('macro'), ('HDR'), ('black_and_white'),
          ('vintage'), ('modern'), ('abstract'), ('minimal'), ('colorful'),
          ('sunset'), ('sunrise'), ('night'), ('urban'), ('rural'),
          ('water'), ('sky'), ('mountain'), ('forest'), ('beach')
        ON CONFLICT (name) DO NOTHING;
      `);
      console.log('✅ Default tags added');
    } else {
      console.log(`✅ Tags already exist (${tagCount[0].count} found)`);
    }

    console.log('\n🎉 Database setup completed successfully!');

  } catch (error) {
    console.error('❌ Database check failed:', error);
    throw error;
  } finally {
    client.release();
  }
}

checkDatabaseStatus()
  .then(() => {
    console.log('\n🚀 Your Media Haven database is ready!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Database setup failed:', error);
    process.exit(1);
  });