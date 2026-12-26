// One-off: copies a personal SQLite database (the first version of this app) into Postgres as the owner's data.
// Usage: node src/import-sqlite.ts /data/diet.db   (DATABASE_URL and optionally OWNER_USER_ID from the environment)
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { DEFAULT_OWNER_ID } from './auth.ts';
import { openDb } from './db.ts';

const path = process.argv[2];
if (!path) throw new Error('Usage: node src/import-sqlite.ts <path to diet.db>');
const owner = process.env.OWNER_USER_ID || DEFAULT_OWNER_ID;
// The source usually sits on a read-only mount in WAL mode, which SQLite cannot open there: work on a private copy.
const work = mkdtempSync(join(tmpdir(), 'import-'));
for (const suffix of ['', '-wal', '-shm']) if (existsSync(path + suffix)) copyFileSync(path + suffix, join(work, `diet.db${suffix}`));
const lite = new DatabaseSync(join(work, 'diet.db'));
const tables = new Set((lite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name));
if (!tables.has('messages')) throw new Error(`${path} does not look like a diet-assistant database (tables: ${[...tables].join(', ') || 'none'})`);
// Tables added in later versions may be missing from an old file; any other error stops the import.
const rows = (table: string) => (tables.has(table) ? (lite.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all() as Record<string, any>[]) : []);
// SQLite stored UTC as 'YYYY-MM-DD HH:MM:SS'.
const utc = (s: unknown) => (typeof s === 'string' ? `${s.replace(' ', 'T')}Z` : null);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = await openDb(pool);
await db.ensureUser(owner);
const client = await pool.connect();
try {
  const existing = await client.query<{ n: number }>('SELECT (SELECT count(*) FROM messages WHERE user_id = $1) + (SELECT count(*) FROM meals WHERE user_id = $1) AS n', [owner]);
  if (Number(existing.rows[0]?.n) > 0 && !process.argv.includes('--force')) throw new Error('The owner already has data in Postgres. Re-run with --force to import anyway.');
  await client.query('BEGIN');
  const q = (text: string, params: unknown[]) => client.query(text, params);
  const counts: Record<string, number> = {};
  const done = (t: string) => (counts[t] = (counts[t] ?? 0) + 1);

  for (const r of rows('messages')) done('messages'), await q('INSERT INTO messages (user_id, role, text, created_at) VALUES ($1, $2, $3, $4)', [owner, r.role, r.text, utc(r.created_at)]);
  for (const r of rows('meals'))
    done('meals'),
      await q('INSERT INTO meals (user_id, eaten_at, meal, items, notes, fiber_g, sat_fat_g, sterols_g, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
        owner, r.eaten_at, r.meal, r.items, r.notes, r.fiber_g ?? null, r.sat_fat_g ?? null, r.sterols_g ?? null, utc(r.created_at),
      ]);
  for (const r of rows('labs'))
    done('labs'),
      await q('INSERT INTO labs (user_id, taken_on, ldl, hdl, total, triglycerides, unit, note, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
        owner, r.taken_on, r.ldl, r.hdl, r.total, r.triglycerides, r.unit, r.note, utc(r.created_at),
      ]);
  for (const r of rows('memory')) done('memory'), await q('INSERT INTO memory (user_id, fact, quote, created_at) VALUES ($1, $2, $3, $4)', [owner, r.fact, r.quote, utc(r.created_at)]);
  for (const r of rows('plans')) done('plans'), await q('INSERT INTO plans (user_id, title, content, created_at) VALUES ($1, $2, $3, $4)', [owner, r.title, r.content, utc(r.created_at)]);
  for (const r of rows('proposals'))
    done('proposals'),
      await q('INSERT INTO proposals (user_id, summary, rationale, sources, status, created_at, decided_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [
        owner, r.summary, r.rationale, r.sources, r.status, utc(r.created_at), utc(r.decided_at),
      ]);
  for (const r of rows('shopping'))
    done('shopping'), await q('INSERT INTO shopping (user_id, list_id, aisle, item, quantity, checked) VALUES ($1, $2, $3, $4, $5, $6)', [owner, r.list_id, r.aisle, r.item, r.quantity, r.checked === 1]);
  for (const r of rows('quiz_answers'))
    done('quiz_answers'), await q('INSERT INTO quiz_answers (user_id, question_id, correct, answered_on) VALUES ($1, $2, $3, $4)', [owner, r.question_id, r.correct === 1, r.answered_on]);
  for (const r of rows('usage'))
    done('usage'), await q('INSERT INTO usage (user_id, at, kind, model, cost_usd, detail) VALUES ($1, $2, $3, $4, $5, $6)', [owner, utc(r.at), r.kind, r.model, r.cost_usd, r.detail]);
  for (const r of rows('evidence'))
    done('evidence'),
      await q(
        `INSERT INTO evidence (url, title, published, study_type, population, ldl_effect, funding, verdict, note, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (url) DO NOTHING`,
        [r.url, r.title, r.published, r.study_type, r.population, r.ldl_effect, r.funding, r.verdict, r.note, utc(r.created_at)],
      );
  for (const r of rows('settings')) {
    if (r.key === 'checkin_times') done('settings'), await q('INSERT INTO user_settings (user_id, key, value) VALUES ($1, $2, $3) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value', [owner, r.key, r.value]);
    if (r.key === 'evidence_last_run') done('settings'), await q('INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [r.key, r.value]);
  }
  await client.query('COMMIT');
  console.log(`Imported into user ${owner}:`, counts);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
