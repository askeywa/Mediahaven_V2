const fs = require('fs');
const path = require('path');
const pool = require('./dist/config/database').default;

async function runMigration() {
  const client = await pool.connect();

  try {
    console.log('🚀 Running folder tables migration...');

    // Read the migration file
    const migrationPath = path.join(__dirname, 'database', 'migrations', 'create_folders_tables.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    // Execute the migration
    await client.query(sql);

    console.log('✅ Migration completed successfully!');
    console.log('📋 Created tables: user_folders, media_folders');
    console.log('🔧 Added functions: update_folder_updated_at, validate_folder_depth');
    console.log('⚡ Added triggers: update_user_folders_updated_at, validate_user_folders_depth');

  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    client.release();
  }
}

runMigration()
  .then(() => {
    console.log('🎉 Database migration completed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Migration failed:', error);
    process.exit(1);
  });