/**
 * Script: Fix Schema and Make All Folders Public
 * Purpose: 
 *   1. Update schema to support 'tier' in target_type and VARCHAR for target_id
 *   2. Grant "free" tier access to all folders
 * 
 * Usage: node backend/scripts/fix-schema-and-make-public.js
 */

const pool = require('../dist/config/database').default || require('../dist/config/database');

async function fixSchemaAndMakePublic() {
  const client = await pool.connect();
  
  try {
    console.log('🔧 Step 1: Updating schema to support tier permissions...');
    
    await client.query('BEGIN');
    
    // 1. Drop the old target_type constraint
    console.log('   Dropping old target_type constraint...');
    try {
      await client.query(`
        ALTER TABLE folder_access_permissions 
        DROP CONSTRAINT IF EXISTS folder_access_permissions_target_type_check
      `);
    } catch (e) {
      console.log(`   Note: ${e.message}`);
    }
    
    // 2. Add new constraint that includes 'tier'
    console.log('   Adding new target_type constraint with tier support...');
    await client.query(`
      ALTER TABLE folder_access_permissions 
      ADD CONSTRAINT folder_access_permissions_target_type_check 
      CHECK (target_type IN ('user', 'group', 'tier'))
    `);
    
    // 3. Change target_id from UUID to VARCHAR to support 'free' and 'premium'
    console.log('   Changing target_id from UUID to VARCHAR...');
    try {
      // First, drop any existing constraints that reference target_id
      const constraints = await client.query(`
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'folder_access_permissions'::regclass 
        AND conname LIKE '%target_id%'
      `);
      
      for (const row of constraints.rows) {
        if (row.conname !== 'folder_access_permissions_target_id_not_null') {
          await client.query(`ALTER TABLE folder_access_permissions DROP CONSTRAINT IF EXISTS ${row.conname}`);
        }
      }
      
      // Change the column type
      await client.query(`
        ALTER TABLE folder_access_permissions 
        ALTER COLUMN target_id TYPE VARCHAR(50) USING target_id::text
      `);
      
      console.log('   ✅ Schema updated successfully');
    } catch (e) {
      console.log(`   ⚠️  Schema update warning: ${e.message}`);
      console.log('   Continuing with permissions...');
    }
    
    await client.query('COMMIT');
    
    console.log('\n🔧 Step 2: Adding free tier permissions to all folders...');
    
    // Get folder count
    const folderCountResult = await client.query(
      'SELECT COUNT(*) FROM folders WHERE is_deleted = false'
    );
    const folderCount = parseInt(folderCountResult.rows[0].count);
    console.log(`   Found ${folderCount} active folders`);
    
    // Get existing free tier permissions count
    const existingPermsResult = await client.query(
      `SELECT COUNT(*) FROM folder_access_permissions 
       WHERE access_type = 'allow' AND target_type = 'tier' AND target_id = 'free'`
    );
    const existingPermsCount = parseInt(existingPermsResult.rows[0].count);
    console.log(`   Found ${existingPermsCount} folders with free tier permission`);
    
    await client.query('BEGIN');
    
    // Get an admin user ID for granted_by (required field)
    let adminId = '00000000-0000-0000-0000-000000000000';
    try {
      const adminResult = await client.query('SELECT id FROM admin_users LIMIT 1');
      if (adminResult.rows.length > 0) {
        adminId = adminResult.rows[0].id;
      }
    } catch (e) {
      console.log(`   ⚠️  Could not find admin user, using default UUID: ${e.message}`);
    }
    
    // Add "free" tier permission to all folders that don't have it
    const insertResult = await client.query(`
      INSERT INTO folder_access_permissions (folder_id, access_type, target_type, target_id, granted_by, granted_at)
      SELECT 
        f.id as folder_id,
        'allow' as access_type,
        'tier' as target_type,
        'free' as target_id,
        $1::uuid as granted_by,
        NOW() as granted_at
      FROM folders f
      WHERE f.is_deleted = false
        AND NOT EXISTS (
          SELECT 1 FROM folder_access_permissions fap
          WHERE fap.folder_id = f.id 
            AND fap.access_type = 'allow'
            AND fap.target_type = 'tier'
            AND fap.target_id = 'free'
        )
    `, [adminId]);
    
    await client.query('COMMIT');
    
    const addedCount = insertResult.rowCount || 0;
    console.log(`✅ Success! Added free tier permission to ${addedCount} folders`);
    console.log(`   Total folders with free tier access: ${existingPermsCount + addedCount}/${folderCount}`);
    
    // Verify
    const verifyResult = await client.query(
      `SELECT COUNT(*) FROM folder_access_permissions 
       WHERE access_type = 'allow' AND target_type = 'tier' AND target_id = 'free'`
    );
    const finalCount = parseInt(verifyResult.rows[0].count);
    console.log(`   Verified: ${finalCount} folders now have free tier access`);
    
    if (finalCount === folderCount) {
      console.log('\n🎉 All folders are now public!');
    } else {
      console.log(`\n⚠️  Warning: ${folderCount - finalCount} folders still don't have free tier access`);
    }
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    throw error;
  } finally {
    client.release();
    await pool.end();
    process.exit(0);
  }
}

fixSchemaAndMakePublic().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
