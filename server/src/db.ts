// Postgres storage. Every personal row carries user_id; the only way to reach personal data is db.user(id),
// so a query can never forget its user filter.

import { asPlan, type Plan } from './tiers.ts';

/** The one thing the storage needs from a driver: pg's Pool and PGlite both fit. */
export interface Queryable {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Several statements at once. pg runs them through query(); PGlite needs exec(). */
  exec?(text: string): Promise<unknown>;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Personal tables, in the order export lists them. All of them cascade from users, except usage: deleting a user
// keeps their costs, anonymized, so the month's total stays right (see deleteUser).
const USER_TABLES = ['profiles', 'messages', 'meals', 'labs', 'memory', 'plans', 'proposals', 'shopping', 'quiz_answers', 'user_settings', 'daily_quota', 'usage'] as const;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
-- free or premium; decided on the server only (src/tiers.ts).
ALTER TABLE users ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'premium'));
CREATE TABLE IF NOT EXISTS profiles (user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, email text, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS messages (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, role text NOT NULL CHECK (role IN ('user', 'assistant')), text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS messages_user ON messages (user_id, id);
CREATE TABLE IF NOT EXISTS meals (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, eaten_at text NOT NULL, meal text NOT NULL, items jsonb NOT NULL, notes text, fiber_g double precision, sat_fat_g double precision, sterols_g double precision, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS meals_user ON meals (user_id, eaten_at);
CREATE TABLE IF NOT EXISTS labs (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, taken_on text NOT NULL, ldl double precision, hdl double precision, total double precision, triglycerides double precision, unit text NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS labs_user ON labs (user_id, taken_on);
CREATE TABLE IF NOT EXISTS memory (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, fact text NOT NULL, quote text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS memory_user ON memory (user_id);
CREATE TABLE IF NOT EXISTS plans (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, title text NOT NULL, content text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS plans_user ON plans (user_id, id);
CREATE TABLE IF NOT EXISTS proposals (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, summary text NOT NULL, rationale text NOT NULL, sources jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX IF NOT EXISTS proposals_user ON proposals (user_id, status);
CREATE TABLE IF NOT EXISTS shopping (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, list_id bigint NOT NULL, aisle text NOT NULL, item text NOT NULL, quantity text, checked boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS shopping_user ON shopping (user_id);
CREATE TABLE IF NOT EXISTS quiz_answers (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, question_id text NOT NULL, correct boolean NOT NULL, answered_on text NOT NULL);
CREATE INDEX IF NOT EXISTS quiz_user ON quiz_answers (user_id);
-- Coach turns and photos per local day, checked before calling Claude.
CREATE TABLE IF NOT EXISTS daily_quota (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, day text NOT NULL, messages integer NOT NULL DEFAULT 0, photos integer NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS user_settings (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, key text NOT NULL, value text NOT NULL, PRIMARY KEY (user_id, key));
-- user_id is null for shared work such as the weekly evidence review, and for the costs of deleted accounts.
CREATE TABLE IF NOT EXISTS usage (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid REFERENCES users ON DELETE SET NULL, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL, model text NOT NULL, cost_usd double precision NOT NULL, detail jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS usage_user ON usage (user_id, at);
CREATE INDEX IF NOT EXISTS usage_at ON usage (at);
-- Older databases deleted usage with the user; costs must outlive the account.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'usage'::regclass AND conname = 'usage_user_id_fkey' AND confdeltype = 'c') THEN
    ALTER TABLE usage DROP CONSTRAINT usage_user_id_fkey;
    ALTER TABLE usage ADD CONSTRAINT usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES users ON DELETE SET NULL;
  END IF;
END $$;
-- Shared by everyone.
CREATE TABLE IF NOT EXISTS evidence (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, url text NOT NULL UNIQUE, title text NOT NULL, published text, study_type text NOT NULL, population text, ldl_effect text, funding text, verdict text NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL);
-- Shopping aisles used to be stored as Italian names; they are now language-neutral keys the app translates.
UPDATE shopping SET aisle = CASE aisle
  WHEN 'Frutta e verdura' THEN 'produce' WHEN 'Cereali e pane' THEN 'grains' WHEN 'Legumi' THEN 'legumes' WHEN 'Pesce' THEN 'fish'
  WHEN 'Carne e uova' THEN 'meat_eggs' WHEN 'Latticini e alternative' THEN 'dairy' WHEN 'Frutta secca e semi' THEN 'nuts_seeds'
  WHEN 'Condimenti' THEN 'condiments' WHEN 'Surgelati' THEN 'frozen' WHEN 'Altro' THEN 'other' END
WHERE aisle IN ('Frutta e verdura', 'Cereali e pane', 'Legumi', 'Pesce', 'Carne e uova', 'Latticini e alternative', 'Frutta secca e semi', 'Condimenti', 'Surgelati', 'Altro');
`;

// On Supabase every table in public is reachable through its REST API with the anon key.
// Row level security with no policies closes that door; the backend connects as the table owner and is unaffected.
const LOCKDOWN = `
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'evidence', 'app_settings', ${USER_TABLES.map((t) => `'${t}'`).join(', ')}] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON %I FROM authenticated', t); END IF;
  END LOOP;
END $$;
`;

/** created_at as 'YYYY-MM-DD HH:MM:SS' UTC, the format the app and bot already show. */
const ts = (column: string) => `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

export interface MealRow {
  id: number;
  eaten_at: string;
  meal: string;
  items: unknown;
  notes: string | null;
  fiber_g: number | null;
  sat_fat_g: number | null;
  sterols_g: number | null;
}
export interface Nutrients {
  fiber_g?: number;
  sat_fat_g?: number;
  sterols_g?: number;
}
export interface LabInput {
  taken_on: string;
  ldl?: number;
  hdl?: number;
  total?: number;
  triglycerides?: number;
  unit: string;
  note?: string;
}
export interface EvidenceInput {
  url: string;
  title: string;
  published?: string;
  study_type: string;
  population?: string;
  ldl_effect?: string;
  funding?: string;
  verdict: string;
  note?: string;
}
export interface ProposalRow {
  id: number;
  summary: string;
  rationale: string;
  sources: string[];
  status: string;
  created_at: string;
}

export async function openDb(sql: Queryable) {
  const script = (text: string) => (sql.exec ? sql.exec(text) : sql.query(text));
  await script(SCHEMA);
  await script(LOCKDOWN);

  const all = async <T>(text: string, params: unknown[] = []) => (await sql.query<T>(text, params)).rows;
  const one = async <T>(text: string, params: unknown[] = []) => (await all<T>(text, params))[0];
  const count = async (text: string, params: unknown[]) => (await one<{ n: number }>(text, params))?.n ?? 0;
  const known = new Set<string>();

  function user(userId: string) {
    if (!UUID.test(userId)) throw new Error('invalid user id');
    const u = userId;
    return {
      id: u,
      addMessage: async (role: 'user' | 'assistant', text: string) => {
        await all('INSERT INTO messages (user_id, role, text) VALUES ($1, $2, $3)', [u, role, text]);
      },
      clearMessages: async () => {
        await all('DELETE FROM messages WHERE user_id = $1', [u]);
      },
      recentMessages: async (limit: number) =>
        (await all<{ role: 'user' | 'assistant'; text: string }>('SELECT role, text FROM messages WHERE user_id = $1 ORDER BY id DESC LIMIT $2', [u, limit])).reverse(),
      recentUserText: async (limit: number) =>
        (await all<{ text: string }>("SELECT text FROM messages WHERE user_id = $1 AND role = 'user' ORDER BY id DESC LIMIT $2", [u, limit])).map((r) => r.text),

      addMeal: async (eatenAt: string, meal: string, items: unknown, notes: string | null, n: Nutrients = {}) =>
        (await one<{ id: number }>(
          'INSERT INTO meals (user_id, eaten_at, meal, items, notes, fiber_g, sat_fat_g, sterols_g) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
          [u, eatenAt, meal, JSON.stringify(items), notes, n.fiber_g ?? null, n.sat_fat_g ?? null, n.sterols_g ?? null],
        ))!.id,
      mealsSince: (since: string) =>
        all<MealRow>('SELECT id, eaten_at, meal, items, notes, fiber_g, sat_fat_g, sterols_g FROM meals WHERE user_id = $1 AND eaten_at >= $2 ORDER BY eaten_at', [u, since]),
      /** Distinct local dates with at least one logged meal, newest first. */
      loggedDays: async () =>
        (await all<{ day: string }>('SELECT DISTINCT substr(eaten_at, 1, 10) AS day FROM meals WHERE user_id = $1 ORDER BY day DESC LIMIT 400', [u])).map((r) => r.day),
      mealCount: () => count('SELECT count(*)::int AS n FROM meals WHERE user_id = $1', [u]),
      deleteMeal: async (id: number) => (await all('DELETE FROM meals WHERE user_id = $1 AND id = $2 RETURNING id', [u, id])).length > 0,

      /** Replaces the previous list in one statement, so a failure leaves the old list intact. */
      saveShoppingList: async (items: { aisle: string; item: string; quantity?: string }[]) => {
        const listId = Date.now();
        await all(
          `WITH gone AS (DELETE FROM shopping WHERE user_id = $1)
           INSERT INTO shopping (user_id, list_id, aisle, item, quantity)
           SELECT $1, $2, x.e->>'aisle', x.e->>'item', x.e->>'quantity' FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY AS x(e, n) ORDER BY x.n`,
          [u, listId, JSON.stringify(items.map((i) => ({ aisle: i.aisle, item: i.item, quantity: i.quantity ?? null })))],
        );
        return listId;
      },
      shopping: () =>
        all<{ id: number; aisle: string; item: string; quantity: string | null; checked: number }>(
          'SELECT id, aisle, item, quantity, checked::int AS checked FROM shopping WHERE user_id = $1 ORDER BY aisle, id',
          [u],
        ),
      checkShopping: async (id: number, checked: boolean) =>
        (await all('UPDATE shopping SET checked = $3 WHERE user_id = $1 AND id = $2 RETURNING id', [u, id, checked])).length > 0,

      addQuizAnswer: async (questionId: string, correct: boolean, day: string) => {
        await all('INSERT INTO quiz_answers (user_id, question_id, correct, answered_on) VALUES ($1, $2, $3, $4)', [u, questionId, correct, day]);
      },
      quizStats: async () =>
        (await one<{ answered: number; correct: number | null }>('SELECT count(*)::int AS answered, sum(correct::int)::int AS correct FROM quiz_answers WHERE user_id = $1', [u])) ?? {
          answered: 0,
          correct: null,
        },
      answeredQuestions: async () => new Set((await all<{ question_id: string }>('SELECT DISTINCT question_id FROM quiz_answers WHERE user_id = $1', [u])).map((r) => r.question_id)),

      addLab: async (l: LabInput) =>
        (await one<{ id: number }>(
          'INSERT INTO labs (user_id, taken_on, ldl, hdl, total, triglycerides, unit, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
          [u, l.taken_on, l.ldl ?? null, l.hdl ?? null, l.total ?? null, l.triglycerides ?? null, l.unit, l.note ?? null],
        ))!.id,
      labs: () =>
        all<{ taken_on: string; ldl: number | null; hdl: number | null; total: number | null; triglycerides: number | null; unit: string; note: string | null }>(
          'SELECT taken_on, ldl, hdl, total, triglycerides, unit, note FROM labs WHERE user_id = $1 ORDER BY taken_on DESC, id DESC LIMIT 10',
          [u],
        ),

      addMemory: async (fact: string, quote: string) => (await one<{ id: number }>('INSERT INTO memory (user_id, fact, quote) VALUES ($1, $2, $3) RETURNING id', [u, fact, quote]))!.id,
      memory: () => all<{ id: number; fact: string; created_at: string }>(`SELECT id, fact, ${ts('created_at')} AS created_at FROM memory WHERE user_id = $1 ORDER BY id`, [u]),
      forget: async (id: number) => (await all('DELETE FROM memory WHERE user_id = $1 AND id = $2 RETURNING id', [u, id])).length > 0,

      savePlan: async (title: string, content: string) => (await one<{ id: number }>('INSERT INTO plans (user_id, title, content) VALUES ($1, $2, $3) RETURNING id', [u, title, content]))!.id,
      currentPlan: () =>
        one<{ id: number; title: string; content: string; created_at: string }>(
          `SELECT id, title, content, ${ts('created_at')} AS created_at FROM plans WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
          [u],
        ),

      addProposal: async (summary: string, rationale: string, sources: string[]) =>
        (await one<{ id: number }>('INSERT INTO proposals (user_id, summary, rationale, sources) VALUES ($1, $2, $3, $4) RETURNING id', [u, summary, rationale, JSON.stringify(sources)]))!.id,
      proposals: (status: string) =>
        all<ProposalRow>(`SELECT id, summary, rationale, sources, status, ${ts('created_at')} AS created_at FROM proposals WHERE user_id = $1 AND status = $2 ORDER BY id DESC`, [u, status]),
      proposal: (id: number) => one<ProposalRow>(`SELECT id, summary, rationale, sources, status, ${ts('created_at')} AS created_at FROM proposals WHERE user_id = $1 AND id = $2`, [u, id]),
      decideProposal: async (id: number, status: 'approved' | 'rejected') =>
        (await all("UPDATE proposals SET status = $3, decided_at = now() WHERE user_id = $1 AND id = $2 AND status = 'pending' RETURNING id", [u, id, status])).length > 0,
      /** Back to pending when an approval could not be applied, so the user can approve it again. */
      reopenProposal: async (id: number) => {
        await all("UPDATE proposals SET status = 'pending', decided_at = NULL WHERE user_id = $1 AND id = $2 AND status = 'approved'", [u, id]);
      },

      getSetting: async (key: string) => (await one<{ value: string }>('SELECT value FROM user_settings WHERE user_id = $1 AND key = $2', [u, key]))?.value,
      setSetting: async (key: string, value: string) => {
        await all('INSERT INTO user_settings (user_id, key, value) VALUES ($1, $2, $3) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value', [u, key, value]);
      },

      addUsage: async (kind: string, model: string, costUsd: number, detail: unknown) => {
        await all('INSERT INTO usage (user_id, kind, model, cost_usd, detail) VALUES ($1, $2, $3, $4, $5)', [u, kind, model, costUsd, JSON.stringify(detail)]);
      },
      plan: async () => asPlan((await one<{ plan: string }>('SELECT plan FROM users WHERE id = $1', [u]))?.plan),
      /**
       * Counts one coach turn (and one photo if there is one) for this local day, only if both stay within the limits.
       * One statement, so parallel requests cannot both slip past the last free slot. False means the quota is used up.
       */
      useQuota: async (day: string, photo: boolean, limits: { messages: number; photos: number }) => {
        if (limits.messages < 1 || (photo && limits.photos < 1)) return false;
        const rows = await all(
          `INSERT INTO daily_quota (user_id, day, messages, photos) VALUES ($1, $2, 1, $3)
           ON CONFLICT (user_id, day) DO UPDATE SET messages = daily_quota.messages + 1, photos = daily_quota.photos + excluded.photos
           WHERE daily_quota.messages < $4 AND daily_quota.photos + excluded.photos <= $5
           RETURNING messages`,
          [u, day, photo ? 1 : 0, limits.messages, limits.photos],
        );
        return rows.length > 0;
      },
      /** Gives back a turn spent by useQuota when the coach could not answer. */
      refundQuota: async (day: string, photo: boolean) => {
        await all('UPDATE daily_quota SET messages = greatest(messages - 1, 0), photos = greatest(photos - $3, 0) WHERE user_id = $1 AND day = $2', [u, day, photo ? 1 : 0]);
      },
      quotaUsed: async (day: string) =>
        (await one<{ messages: number; photos: number }>('SELECT messages, photos FROM daily_quota WHERE user_id = $1 AND day = $2', [u, day])) ?? { messages: 0, photos: 0 },

      monthCost: async () => (await one<{ total: number | null }>("SELECT sum(cost_usd) AS total FROM usage WHERE user_id = $1 AND at >= date_trunc('month', now())", [u]))?.total ?? 0,

      /** Everything stored about this user, for the GDPR export. */
      exportAll: async () => {
        const out: Record<string, unknown[]> = {};
        for (const table of USER_TABLES) out[table] = await all(`SELECT * FROM ${table} WHERE user_id = $1`, [u]);
        return out;
      },
    };
  }

  return {
    user,
    userTables: USER_TABLES,

    /** Creates the user row on first sight. Cached, so it costs one query per user per process. */
    ensureUser: async (userId: string, email?: string) => {
      if (known.has(userId)) return;
      if (!UUID.test(userId)) throw new Error('invalid user id');
      await all('INSERT INTO users (id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      await all('INSERT INTO profiles (user_id, email) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET email = coalesce(excluded.email, profiles.email), updated_at = now()', [
        userId,
        email ?? null,
      ]);
      known.add(userId);
    },
    userCreatedAt: async (userId: string) => (await one<{ created_at: string }>(`SELECT ${ts('created_at')} AS created_at FROM users WHERE id = $1`, [userId]))?.created_at,
    /**
     * Deletes the user and, through ON DELETE CASCADE, every personal row. Their usage rows stay for the monthly totals,
     * with user_id set to null by the foreign key and the details (token counts) dropped: only date, kind, model and cost remain.
     */
    deleteUser: async (userId: string) => {
      known.delete(userId);
      await all("UPDATE usage SET detail = '{}'::jsonb WHERE user_id = $1", [userId]);
      return (await all('DELETE FROM users WHERE id = $1 RETURNING id', [userId])).length > 0;
    },
    setPlan: async (userId: string, plan: Plan) => {
      if (!UUID.test(userId)) throw new Error('invalid user id');
      await all('UPDATE users SET plan = $2 WHERE id = $1', [userId, plan]);
    },

    upsertEvidence: async (e: EvidenceInput) => {
      await all(
        `INSERT INTO evidence (url, title, published, study_type, population, ldl_effect, funding, verdict, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (url) DO UPDATE SET title = excluded.title, published = excluded.published, study_type = excluded.study_type, population = excluded.population,
           ldl_effect = excluded.ldl_effect, funding = excluded.funding, verdict = excluded.verdict, note = excluded.note`,
        [e.url, e.title, e.published ?? null, e.study_type, e.population ?? null, e.ldl_effect ?? null, e.funding ?? null, e.verdict, e.note ?? null],
      );
    },
    evidence: (limit: number) =>
      all<Record<string, unknown>>(`SELECT url, title, published, study_type, ldl_effect, verdict, note, ${ts('created_at')} AS created_at FROM evidence ORDER BY id DESC LIMIT $1`, [limit]),
    knownEvidenceUrls: async () => (await all<{ url: string }>('SELECT url FROM evidence ORDER BY id DESC LIMIT 200')).map((r) => r.url),

    getAppSetting: async (key: string) => (await one<{ value: string }>('SELECT value FROM app_settings WHERE key = $1', [key]))?.value,
    setAppSetting: async (key: string, value: string) => {
      await all('INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
    },
    /** Sets the key only if it is not there yet. True for the one caller that set it. */
    claimAppSetting: async (key: string, value: string) =>
      (await all('INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING RETURNING key', [key, value])).length > 0,

    addSharedUsage: async (kind: string, model: string, costUsd: number, detail: unknown) => {
      await all('INSERT INTO usage (user_id, kind, model, cost_usd, detail) VALUES (NULL, $1, $2, $3, $4)', [kind, model, costUsd, JSON.stringify(detail)]);
    },
    /** Spend across all users and shared work this month: the global safety cap. */
    totalMonthCost: async () => (await one<{ total: number | null }>("SELECT sum(cost_usd) AS total FROM usage WHERE at >= date_trunc('month', now())"))?.total ?? 0,
  };
}

export type Db = Awaited<ReturnType<typeof openDb>>;
export type UserDb = ReturnType<Db['user']>;
