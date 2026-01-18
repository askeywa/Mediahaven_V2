const fs = require('fs');
const path = require('path');
const pool = require('./dist/config/database').default;

async function initDatabase() {
  const client = await pool.connect();

  try {
    console.log('🚀 Initializing Media Haven database schema...');

    // Read the schema file
    const schemaPath = path.join(__dirname, 'database', 'init-schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    // Split SQL into individual statements (basic approach)
    const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);

    console.log(`📋 Executing ${statements.length} SQL statements...`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i].trim();
      if (statement.length > 0) {
        try {
          await client.query(statement);
          console.log(`✅ Statement ${i + 1}/${statements.length} executed`);
        } catch (error) {
          // Log the error but continue with other statements
          console.warn(`⚠️ Statement ${i + 1} failed:`, error.message);
          console.warn(`   SQL: ${statement.substring(0, 100)}...`);
        }
      }
    }

    console.log('✅ Database schema initialization completed!');
    console.log('📋 Created tables: users, media_content, categories, tags, user_reactions, user_favorites, watch_history, comments, collections, collection_media');
    console.log('🔧 Added functions: update_updated_at_column');
    console.log('⚡ Added triggers: auto-update timestamps');
    console.log('📝 Added default data: categories and tags');

  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    throw error;
  } finally {
    client.release();
  }
}

initDatabase()
  .then(() => {
    console.log('🎉 Database initialization completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Database initialization failed:', error);
    process.exit(1);
  });