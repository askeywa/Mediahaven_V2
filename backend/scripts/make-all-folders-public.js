/**
 * Script: Make All Folders Public
 * Purpose: Grant "free" tier access to all folders so any user can view media
 * 
 * Usage: node backend/scripts/make-all-folders-public.js
 */

const pool = require('../dist/config/database').default || require('../dist/config/database');

async function makeAllFoldersPublic() {
  const client = await pool.connect();
  
  try {
    console.log('🔧 Starting: Make all folders public...');
    console.log('📊 Checking current folder count...');
    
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
    
    // Add "free" tier permission to all folders that don't have it
    const insertResult = await client.query(`
      INSERT INTO folder_access_permissions (folder_id, access_type, target_type, target_id, granted_by, created_at, updated_at)
      SELECT 
        f.id as folder_id,
        'allow' as access_type,
        'tier' as target_type,
        'free' as target_id,
        '00000000-0000-0000-0000-000000000000'::uuid as granted_by,
        NOW() as created_at,
        NOW() as updated_at
      FROM folders f
      WHERE f.is_deleted = false
        AND NOT EXISTS (
          SELECT 1 FROM folder_access_permissions fap
          WHERE fap.folder_id = f.id 
            AND fap.access_type = 'allow'
            AND fap.target_type = 'tier'
            AND fap.target_id = 'free'
        )
    `);
    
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
      console.log('🎉 All folders are now public!');
    } else {
      console.log(`⚠️  Warning: ${folderCount - finalCount} folders still don't have free tier access`);
    }
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
    process.exit(0);
  }
}

makeAllFoldersPublic().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
