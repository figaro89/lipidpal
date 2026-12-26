import Anthropic from '@anthropic-ai/sdk';
import pg from 'pg';
import { createAgent, localNow } from './agent.ts';
import { createAuth, DEFAULT_OWNER_ID, supabaseAccountDeleter } from './auth.ts';
import { openDb } from './db.ts';
import { createDecide } from './proposals.ts';
import { evidenceDue } from './schedule.ts';
import { createWeb } from './web.ts';
import { createNewsFeed } from './news.ts';

function env(name: string, fallback?: string): string {
  const value = process.env[name] || fallback; // an empty line in .env means "use the default"
  if (value === undefined || value === '') throw new Error(`Set ${name} in .env`);
  return value;
}

const timeZone = env('TIME_ZONE', 'Europe/Rome');
const monthlyLimitUsd = Number(env('MONTHLY_LIMIT_USD', '20'));
// Models and per-user limits now come from the plan (src/tiers.ts). Old settings would silently do nothing, so say it.
for (const old of ['MODEL', 'EFFORT', 'USER_MONTHLY_LIMIT_USD'])
  if (process.env[old]) console.warn(`${old} in .env is no longer used: models and limits per plan are in src/tiers.ts (see .env.example).`);
const supabaseUrl = process.env.SUPABASE_URL || undefined;
const ownerToken = process.env.WEB_TOKEN || undefined;
const ownerUserId = env('OWNER_USER_ID', DEFAULT_OWNER_ID);
if (!supabaseUrl && !ownerToken) throw new Error('Set SUPABASE_URL (sign-in for everyone), WEB_TOKEN (personal install), or both.');
const evidenceWeekday = Number(env('EVIDENCE_WEEKDAY', '0')); // 0 = Sunday
const evidenceTime = env('EVIDENCE_TIME', '09:00');
if (!process.env.ANTHROPIC_API_KEY) console.warn('ANTHROPIC_API_KEY is not set: the coach will answer with an error until you add it.');

const pool = new pg.Pool({ connectionString: env('DATABASE_URL'), max: Number(env('DATABASE_POOL', '10')) });
pool.on('error', (e) => console.error('postgres pool', e));
const db = await openDb(pool);
await db.ensureUser(ownerUserId);
// Until payments exist, the owner is the only Premium user (app with the owner token or Supabase account).
await db.setPlan(ownerUserId, 'premium');
const auth = createAuth({ supabaseUrl, ownerToken, ownerUserId });
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
if (supabaseUrl && !serviceRoleKey) console.warn('SUPABASE_SERVICE_ROLE_KEY is not set: deleting an account will remove the data but not the sign-in.');
const agent = createAgent({
  db,
  client: new Anthropic(),
  monthlyLimitUsd,
  timeZone,
});
const decide = createDecide(db, agent);
const news = createNewsFeed();
void news().catch((e) => console.error('news warm-up failed', e)); // fill the cache so the app opens fast
const web = createWeb({
  db,
  auth,
  ownerToken,
  timeZone,
  ownerUserId,
  monthlyLimitUsd,
  decide,
  agent,
  news,
  deleteAccount: supabaseUrl && serviceRoleKey ? supabaseAccountDeleter(supabaseUrl, serviceRoleKey) : undefined,
});
console.log(`Sign-in: ${[auth.signUpEnabled && 'Supabase users', auth.ownerEnabled && 'owner token'].filter(Boolean).join(' + ')}`);

async function tick() {
  const now = localNow(timeZone);
  const weekday = new Date(new Date().toLocaleString('en-US', { timeZone })).getDay();
  const lastRun = await db.getAppSetting('evidence_last_run');
  if (process.env.ANTHROPIC_API_KEY && evidenceDue({ weekday: evidenceWeekday, nowWeekday: weekday, time: evidenceTime, nowTime: now.time, today: now.date, lastRun })) {
    await db.setAppSetting('evidence_last_run', now.date);
    const since = lastRun ?? localNow(timeZone, new Date(Date.now() - 180 * 86_400_000)).date;
    // Studies go to everyone's news feed; proposals and the summary go to the owner, who approves them in the app (Plan screen).
    await agent.evidenceReview(since, ownerUserId);
  }
}

const timer = setInterval(() => void tick().catch((e) => console.error('scheduler', e)), 30_000);
const port = Number(env('PORT', '4320'));
web.listen(port, env('HOST', '127.0.0.1'), () => console.log(`Web on http://${env('HOST', '127.0.0.1')}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, async () => {
    clearInterval(timer);
    web.close();
    await pool.end();
    process.exit(0);
  });
