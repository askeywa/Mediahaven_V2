const pool = require('../dist/config/database').default || require('../dist/config/database');

async function checkSchema() {
  try {
    const r = await pool.query(`
      SELECT column_name, data_type, character_maximum_length 
      FROM information_schema.columns 
      WHERE table_name = 'folder_access_permissions' 
      ORDER BY ordinal_position
    `);
    console.log('Columns:', JSON.stringify(r.rows, null, 2));
    
    const r2 = await pool.query(`
      SELECT conname, pg_get_constraintdef(oid) 
      FROM pg_constraint 
      WHERE conrelid = 'folder_access_permissions'::regclass
    `);
    console.log('\nConstraints:', JSON.stringify(r2.rows, null, 2));
    
    await pool.end();
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}

checkSchema();
