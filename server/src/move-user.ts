// One-off: moves every personal row from one user to another, e.g. the owner's data of a personal install
// onto the Supabase account the owner now signs in with. Then set OWNER_USER_ID to the new id.
// Usage: node src/move-user.ts <from-user-id> <to-user-id>
import pg from 'pg';
import { openDb, UUID } from './db.ts';

const [from, to] = process.argv.slice(2);
if (!from || !to || !UUID.test(from) || !UUID.test(to) || from === to) throw new Error('Usage: node src/move-user.ts <from-user-id> <to-user-id>');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = await openDb(pool);
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const exists = await client.query('SELECT id FROM users WHERE id = ANY($1::uuid[])', [[from, to]]);
  if (exists.rowCount !== 2) throw new Error('Both users must exist. Sign in once with the new account first.');
  // Rows keyed by user alone keep the target's version.
  await client.query('DELETE FROM profiles WHERE user_id = $1', [from]);
  await client.query('DELETE FROM user_settings WHERE user_id = $1 AND key IN (SELECT key FROM user_settings WHERE user_id = $2)', [from, to]);
  await client.query('DELETE FROM daily_quota WHERE user_id = $1 AND day IN (SELECT day FROM daily_quota WHERE user_id = $2)', [from, to]);
  const moved: Record<string, number> = {};
  for (const table of db.userTables) {
    if (table === 'profiles') continue;
    moved[table] = (await client.query(`UPDATE ${table} SET user_id = $2 WHERE user_id = $1`, [from, to])).rowCount ?? 0;
  }
  await client.query('DELETE FROM users WHERE id = $1', [from]);
  await client.query('COMMIT');
  console.log(`Moved ${from} → ${to}:`, moved);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
