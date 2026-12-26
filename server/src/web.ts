import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import type { Db, UserDb } from './db.ts';
import type { Auth, Identity } from './auth.ts';
import type { Agent } from './agent.ts';
import { localNow, QuotaError } from './agent.ts';
import { budgetLevel, TIERS } from './tiers.ts';
import { badges, bestStreak, streak, todayRings } from './progress.ts';
import { checkAnswer, pickQuestions } from './quiz.ts';
import { TRUSTED_SITES } from './news.ts';
import { authCallbackPage } from './auth-callback.ts';
import { pickLang, t, type Lang, type MessageKey } from './i18n.ts';
import type { Article } from './literature.ts';

const PAGE = readFileSync(new URL('../public/index.html', import.meta.url));
const COOKIE = 'da_token';
const MAX_BODY = 12 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function cookieToken(req: IncomingMessage): string | undefined {
  return req.headers.cookie
    ?.split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === COOKIE)?.[1];
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'tooLarge');
    chunks.push(chunk as Buffer);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // fall through
  }
  throw new HttpError(400, 'badJson');
}

/** Carries a message key, translated into the caller's language when the response is written. */
class HttpError extends Error {
  status: number;
  key: MessageKey;
  constructor(status: number, key: MessageKey) {
    super(key);
    this.status = status;
    this.key = key;
  }
}

export interface WebOptions {
  db: Db;
  auth: Auth;
  /** Personal install token, used only to set the browser cookie. */
  ownerToken?: string;
  timeZone: string;
  /** The owner sees the month's global spending in /api/me; nobody else does. */
  ownerUserId?: string;
  /** Global monthly AI cap, shown to the owner only. */
  monthlyLimitUsd?: number;
  decide: (userId: string, id: number, approve: boolean, lang: Lang) => Promise<string>;
  agent?: Pick<Agent, 'chat'>;
  news?: () => Promise<Article[]>;
  /** Removes the sign-in account (Supabase). Absent on a personal install. */
  deleteAccount?: (userId: string) => Promise<void>;
}

export function createWeb(opts: WebOptions) {
  const { db } = opts;
  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const today = () => localNow(opts.timeZone).date;
  const daysAgo = (n: number) => localNow(opts.timeZone, new Date(Date.now() - n * 86_400_000)).date;

  const needAgent = () => {
    if (!opts.agent) throw new HttpError(503, 'noAgent');
    return opts.agent;
  };

  async function route(req: IncomingMessage, res: ServerResponse, url: URL, who: Identity, lang: Lang) {
    const method = req.method ?? 'GET';
    const path = url.pathname;
    const u: UserDb = db.user(who.userId);
    const tier = async () => TIERS[await u.plan()];
    const cost = async () => ({ month: await u.monthCost(), limit: (await tier()).monthlyUsd });

    // Cookie sessions come from the browser page: refuse cross-site writes. Bearer tokens (the app) are not sent automatically.
    if (method !== 'GET' && who.via === 'cookie' && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return json(res, 403, { error: 'cross-site' });

    if (method === 'GET' && path === '/api/me') {
      return json(res, 200, {
        user_id: who.userId,
        email: who.email ?? null,
        since: await db.userCreatedAt(who.userId),
        personal: who.via !== 'jwt',
        plan: await u.plan(),
        cost: await cost(),
        // Today's coach quota (local day), so the app can show "messages left".
        quota: await (async () => {
          const { messagesPerDay, photosPerDay } = await tier();
          const day = today();
          const used = await u.quotaUsed(day);
          return {
            day,
            messages_limit: messagesPerDay,
            messages_left: Math.max(0, messagesPerDay - used.messages),
            photos_limit: photosPerDay,
            photos_left: Math.max(0, Math.min(photosPerDay - used.photos, messagesPerDay - used.messages)),
          };
        })(),
        // Owner only: everyone's spending this month against the global cap (warning from 80%, paused at 100%).
        ...(who.userId === opts.ownerUserId && opts.monthlyLimitUsd !== undefined
          ? await (async () => {
              const total = await db.totalMonthCost();
              return { budget: { month_total: total, limit: opts.monthlyLimitUsd!, level: budgetLevel(total, opts.monthlyLimitUsd!) } };
            })()
          : {}),
      });
    }
    if (method === 'GET' && path === '/api/export') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="lipidpal-dati.json"' });
      return res.end(JSON.stringify({ exported_at: new Date().toISOString(), user_id: who.userId, data: await u.exportAll() }, null, 1));
    }
    if (method === 'DELETE' && path === '/api/account') {
      if (who.via !== 'jwt') throw new HttpError(403, 'personalNoDelete');
      await db.deleteUser(who.userId);
      try {
        await opts.deleteAccount?.(who.userId);
      } catch (error) {
        console.error('sign-in account deletion failed', who.userId, error);
        throw new HttpError(502, 'signInDeleteFailed');
      }
      return json(res, 200, { deleted: true });
    }
    if (method === 'GET' && path === '/' && who.via !== 'jwt') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" });
      return res.end(PAGE);
    }
    if (method === 'GET' && path === '/api/summary') {
      return json(res, 200, {
        plan: (await u.currentPlan()) ?? null,
        labs: await u.labs(),
        meals: await u.mealsSince(daysAgo(14)),
        proposals: await u.proposals('pending'),
        evidence: await db.evidence(30),
        facts: await u.memory(),
        checkins: (await u.getSetting('checkin_times')) || '',
        cost: await cost(),
      });
    }
    if (method === 'GET' && path === '/api/home') {
      const days = await u.loggedDays();
      const day = today();
      return json(res, 200, {
        today: day,
        streak: streak(days, day),
        best_streak: Math.max(bestStreak(days), streak(days, day)),
        rings: await todayRings(u, day),
        badges: await badges(u, day, lang),
        labs: await u.labs(),
        plan: (await u.currentPlan()) ?? null,
        checkins: ((await u.getSetting('checkin_times')) || '').split(',').filter(Boolean),
        pending_proposals: (await u.proposals('pending')).length,
        quiz: await u.quizStats(),
        cost: await cost(),
      });
    }
    if (method === 'GET' && path === '/api/meals') {
      const days = Math.min(Math.max(Number(url.searchParams.get('days') ?? 14) || 14, 1), 90);
      return json(res, 200, { meals: await u.mealsSince(daysAgo(days)) });
    }
    if (method === 'GET' && path === '/api/messages') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 50) || 50, 1), 200);
      return json(res, 200, { messages: await u.recentMessages(limit) });
    }
    if (method === 'DELETE' && path === '/api/messages') {
      // "Start over": the coach forgets the conversation; diary, labs, plan and memory stay.
      await u.clearMessages();
      return json(res, 200, { ok: true });
    }
    if (method === 'POST' && path === '/api/chat') {
      const body = await readJson(req);
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
      const image = typeof body.image_base64 === 'string' ? body.image_base64 : undefined;
      const mediaType = typeof body.media_type === 'string' ? body.media_type : 'image/jpeg';
      if (!text && !image) throw new HttpError(400, 'emptyChat');
      if (image && !IMAGE_TYPES.has(mediaType)) throw new HttpError(400, 'badImage');
      const content = [
        ...(image ? [{ type: 'image' as const, source: { type: 'base64' as const, media_type: mediaType as 'image/jpeg', data: image } }] : []),
        { type: 'text' as const, text: text || t(lang, 'photoOnly') },
      ];
      return json(res, 200, { reply: await needAgent().chat(who.userId, content) });
    }
    if (method === 'GET' && path === '/api/news') {
      const items = opts.news ? await opts.news().catch(() => []) : [];
      return json(res, 200, { studies: items, reviews: await db.evidence(20), sites: TRUSTED_SITES[lang] });
    }
    if (method === 'GET' && path === '/api/quiz') {
      const count = Math.min(Math.max(Number(url.searchParams.get('count') ?? 5) || 5, 1), 10);
      return json(res, 200, { questions: pickQuestions(await u.answeredQuestions(), count, lang), stats: await u.quizStats() });
    }
    if (method === 'POST' && path === '/api/quiz/answer') {
      const body = await readJson(req);
      const result = typeof body.id === 'string' && Number.isInteger(body.choice) ? checkAnswer(body.id, body.choice as number, lang) : undefined;
      if (!result) throw new HttpError(400, 'badQuizAnswer');
      await u.addQuizAnswer(body.id as string, result.correct, today());
      return json(res, 200, { ...result, stats: await u.quizStats() });
    }
    if (method === 'GET' && path === '/api/shopping') return json(res, 200, { items: await u.shopping() });
    if (method === 'POST' && path === '/api/shopping/generate') {
      if (!(await u.currentPlan())) throw new HttpError(409, 'needPlan');
      const reply = await needAgent().chat(who.userId, [{ type: 'text', text: t(lang, 'shoppingPrompt') }]);
      return json(res, 200, { reply, items: await u.shopping() });
    }
    const shoppingItem = path.match(/^\/api\/shopping\/(\d+)$/);
    if (method === 'POST' && shoppingItem) {
      const body = await readJson(req);
      if (!(await u.checkShopping(Number(shoppingItem[1]), body.checked === true))) throw new HttpError(404, 'itemNotFound');
      return json(res, 200, { ok: true });
    }
    const decision = path.match(/^\/api\/proposals\/(\d+)\/(approve|reject)$/);
    if (method === 'POST' && decision) return json(res, 200, { message: await opts.decide(who.userId, Number(decision[1]), decision[2] === 'approve', lang) });
    if (method === 'GET' && path === '/api/proposals') return json(res, 200, { proposals: await u.proposals('pending') });

    json(res, 404, { error: 'not found' });
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');

    if (req.method === 'GET' && url.pathname === '/healthz') return json(res, 200, { ok: true });
    // Public: the sign-in email link lands here and the page reopens the app (see auth-callback.ts).
    if (req.method === 'GET' && url.pathname === '/auth/callback') {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      return res.end(authCallbackPage(pickLang(req.headers['accept-language'])));
    }

    // A one-time ?token= link sets an HttpOnly cookie, then redirects to drop the token from the address bar.
    const linkToken = url.searchParams.get('token') ?? undefined;
    if (req.method === 'GET' && url.pathname === '/' && opts.ownerToken && opts.auth.isOwnerLink(linkToken)) {
      res.writeHead(303, { 'set-cookie': `${COOKIE}=${opts.ownerToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, location: '/' });
      return res.end();
    }
    const lang = pickLang(req.headers['accept-language']);
    try {
      const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      const who = await opts.auth.identify(bearer, cookieToken(req));
      if (!who) return json(res, 401, { error: t(lang, 'unauthorized') });
      await db.ensureUser(who.userId, who.email);
      // Remember the app language so background work (and the coach's fixed replies) can use it.
      const u = db.user(who.userId);
      if ((await u.getSetting('language')) !== lang) await u.setSetting('language', lang);
      await route(req, res, url, who, lang);
    } catch (error) {
      if (error instanceof HttpError) return json(res, error.status, { error: t(lang, error.key) });
      if (error instanceof QuotaError) return json(res, 429, { error: t(lang, error.key, { limit: error.limit }), quota: error.key === 'quotaPhotos' ? 'photos' : 'messages' });
      console.error('request failed', req.method, url.pathname, error);
      json(res, 500, { error: t(lang, 'internal') });
    }
  });
}
