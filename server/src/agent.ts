import Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { Db, UserDb } from './db.ts';
import { searchLiterature } from './literature.ts';
import { costUsd, parseTimes, quoteIsFromOwner, untrusted } from './policy.ts';
import { asLang, LANGUAGE_NAME, t, type Lang, type MessageKey } from './i18n.ts';
import { BACKGROUND, claimBudgetAlerts, TIERS, type Tier } from './tiers.ts';

type ContentBlock = Anthropic.Beta.BetaContentBlockParam;
type Tool = NonNullable<Anthropic.Beta.Messages.BetaToolRunnerParams['tools']>[number];

const prompt = (name: string) => readFileSync(new URL(`../prompts/${name}`, import.meta.url), 'utf8');
const SYSTEM = `${prompt('system.md')}\n\n<guide>\n${prompt('cholesterol-nutrition.md')}\n</guide>`;
const EVIDENCE_REVIEW = prompt('evidence-review.md');

// Official and peer-reviewed sources the model may search or open. Subdomains are included.
export const ALLOWED_DOMAINS = [
  'escardio.org', 'eas-society.org', 'heart.org', 'ahajournals.org', 'acc.org', 'jacc.org',
  'efsa.europa.eu', 'nih.gov', 'europepmc.org', 'cochranelibrary.com', 'who.int',
  'salute.gov.it', 'iss.it', 'crea.gov.it', 'sinu.it', 'academic.oup.com', 'nejm.org',
  'thelancet.com', 'bmj.com', 'jamanetwork.com', 'nature.com',
];

export function localNow(timeZone: string, date = new Date()) {
  const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(date);
  const weekday = new Intl.DateTimeFormat('it-IT', { timeZone, weekday: 'long' }).format(date);
  return { stamp, date: stamp.slice(0, 10), time: stamp.slice(11, 16), weekday };
}

/** The user's daily coach quota is used up. Thrown before anything is saved or any model is called. */
export class QuotaError extends Error {
  key: MessageKey;
  limit: number;
  constructor(key: 'quotaMessages' | 'quotaPhotos', limit: number) {
    super(key);
    this.key = key;
    this.limit = limit;
  }
}

type Choice = { model: string; effort: 'low' | 'medium' | 'high' };

export interface AgentConfig {
  db: Db;
  client: Anthropic;
  /** Global cap across all users and shared work: the last safety net. Per-user caps come from the plan (src/tiers.ts). */
  monthlyLimitUsd: number;
  timeZone: string;
  /** How many model conversations may run at once across all users. */
  concurrency?: number;
  fetchImpl?: typeof fetch;
}

export function createAgent(cfg: AgentConfig) {
  const { db } = cfg;

  // One turn at a time per user (their history stays in order), and a global limit so a crowd cannot saturate the server.
  const queues = new Map<string, Promise<unknown>>();
  const perUser = <T>(key: string, job: () => Promise<T>) => {
    const next = (queues.get(key) ?? Promise.resolve()).then(job, job);
    const tail = next.catch(() => {});
    queues.set(key, tail);
    void tail.then(() => queues.get(key) === tail && queues.delete(key));
    return next;
  };
  const limit = cfg.concurrency ?? 8;
  let running = 0;
  const waiting: (() => void)[] = [];
  const withSlot = async <T>(job: () => Promise<T>) => {
    if (running >= limit) await new Promise<void>((r) => waiting.push(r));
    running++;
    try {
      return await job();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
  const serialize = <T>(key: string, job: () => Promise<T>) => perUser(key, () => withSlot(job));

  /** The language the app last reported for this user; English until it says otherwise. */
  const storedLang = async (u: UserDb): Promise<Lang> => asLang(await u.getSetting('language'));

  async function appContext(u: UserDb, lang: Lang): Promise<string> {
    const now = localNow(cfg.timeZone);
    const plan = await u.currentPlan();
    return `<app_context>\n${JSON.stringify(
      {
        local_now: `${now.weekday} ${now.stamp} (${cfg.timeZone})`,
        app_language: LANGUAGE_NAME[lang],
        saved_facts: await u.memory(),
        labs: await u.labs(),
        current_plan: plan ? { title: plan.title, saved: plan.created_at, content: plan.content } : null,
        checkin_times: (await u.getSetting('checkin_times')) ?? 'none',
        pending_proposals: (await u.proposals('pending')).map((p) => ({ id: p.id, summary: p.summary })),
      },
      null,
      1,
    )}\n</app_context>`;
  }

  const literatureTool = betaZodTool({
    name: 'search_literature',
    description: 'Search Europe PMC (PubMed, Cochrane and more) for recent studies. Returns title, link, date, publication types and abstract.',
    inputSchema: z.object({
      query: z.string().describe('Search terms in English, e.g. "plant sterols LDL"'),
      since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Only items first published on or after this date'),
      strong_only: z.boolean().optional().describe('Limit to meta-analyses, systematic reviews, RCTs and guidelines (default true)'),
    }),
    run: async ({ query, since, strong_only }) => {
      try {
        const results = await searchLiterature(query, { since, strongOnly: strong_only ?? true }, cfg.fetchImpl);
        return untrusted('europepmc', results);
      } catch (error) {
        return `Search failed: ${(error as Error).message}`;
      }
    },
  });

  const chatTools = (u: UserDb) => [
    betaZodTool({
      name: 'log_meal',
      description: 'Record one meal or snack the owner reported.',
      inputSchema: z.object({
        eaten_at: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/).describe('Local time, YYYY-MM-DD HH:MM'),
        meal: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
        items: z.array(z.object({ food: z.string(), quantity: z.string().optional(), estimated: z.boolean().describe('true if the quantity is your estimate') })).min(1),
        notes: z.string().optional(),
        fiber_g: z.number().min(0).max(100).optional().describe('Estimated total fibre in grams for this meal'),
        sat_fat_g: z.number().min(0).max(200).optional().describe('Estimated saturated fat in grams for this meal'),
        sterols_g: z.number().min(0).max(10).optional().describe('Added plant sterols/stanols in grams, only from fortified products'),
      }),
      run: async ({ eaten_at, meal, items, notes, fiber_g, sat_fat_g, sterols_g }) =>
        `Saved meal #${await u.addMeal(eaten_at, meal, items, notes ?? null, { fiber_g, sat_fat_g, sterols_g })}.`,
    }),
    betaZodTool({
      name: 'save_shopping_list',
      description: "Save the weekly shopping list, replacing the previous one. One entry per product, with product names in the user's language, grouped by supermarket aisle.",
      inputSchema: z.object({
        items: z
          .array(
            z.object({
              aisle: z.enum(['produce', 'grains', 'legumes', 'fish', 'meat_eggs', 'dairy', 'nuts_seeds', 'condiments', 'frozen', 'other']),
              item: z.string().max(80),
              quantity: z.string().max(40).optional(),
            }),
          )
          .min(1)
          .max(80),
      }),
      run: async ({ items }) => {
        await u.saveShoppingList(items);
        return `Saved a shopping list with ${items.length} items.`;
      },
    }),
    betaZodTool({
      name: 'delete_meal',
      description: 'Delete a logged meal by id, when the owner says an entry is wrong.',
      inputSchema: z.object({ id: z.number().int() }),
      run: async ({ id }) => ((await u.deleteMeal(id)) ? `Deleted meal #${id}.` : `No meal #${id}.`),
    }),
    betaZodTool({
      name: 'read_log',
      description: 'Read the food log for the last N days, with meal ids.',
      inputSchema: z.object({ days: z.number().int().min(1).max(90) }),
      run: async ({ days }) => {
        const since = localNow(cfg.timeZone, new Date(Date.now() - days * 86_400_000)).date;
        return JSON.stringify(await u.mealsSince(since));
      },
    }),
    betaZodTool({
      name: 'save_lab',
      description: 'Save lipid results the owner reported or photographed. Keep their unit.',
      inputSchema: z.object({
        taken_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        unit: z.enum(['mg/dL', 'mmol/L']),
        ldl: z.number().positive().optional(),
        hdl: z.number().positive().optional(),
        total: z.number().positive().optional(),
        triglycerides: z.number().positive().optional(),
        note: z.string().optional(),
      }),
      run: async (lab) => `Saved lab result #${await u.addLab(lab)}.`,
    }),
    betaZodTool({
      name: 'remember',
      description: "Save a durable fact about the owner. quote must be the owner's own words from a recent message, copied exactly.",
      inputSchema: z.object({ fact: z.string().max(300), quote: z.string().max(500) }),
      run: async ({ fact, quote }) =>
        quoteIsFromOwner(quote, await u.recentUserText(10))
          ? `Saved fact #${await u.addMemory(fact, quote)}.`
          : 'Not saved: the quote does not match a recent owner message. Ask the owner to state the fact.',
    }),
    betaZodTool({
      name: 'forget',
      description: 'Delete a saved fact by id when the owner asks.',
      inputSchema: z.object({ id: z.number().int() }),
      run: async ({ id }) => ((await u.forget(id)) ? `Forgot fact #${id}.` : `No fact #${id}.`),
    }),
    betaZodTool({
      name: 'save_plan',
      description: 'Save the full eating plan the owner asked for or agreed to. Replaces the current plan.',
      inputSchema: z.object({ title: z.string().max(120), content: z.string().max(20_000).describe('The complete plan, plain text') }),
      run: async ({ title, content }) => `Saved plan #${await u.savePlan(title, content)}.`,
    }),
    betaZodTool({
      name: 'set_checkins',
      description: 'Set the daily local times when the app asks what the owner ate. An empty list turns check-ins off.',
      inputSchema: z.object({ times: z.array(z.string()).max(6).describe('HH:MM, 24-hour') }),
      run: async ({ times }) => {
        const valid = parseTimes(times);
        await u.setSetting('checkin_times', valid.join(','));
        return valid.length ? `Check-ins set for ${valid.join(', ')}.` : 'Check-ins turned off.';
      },
    }),
    literatureTool,
    betaZodTool({
      name: 'read_evidence',
      description: 'Read the evidence sources saved by past reviews.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(50) }),
      run: async ({ limit }) => JSON.stringify(await db.evidence(limit)),
    }),
  ];

  // The review records evidence for everyone and may propose changes to the owner's plan.
  const evidenceTools = (u: UserDb) => [
    literatureTool,
    betaZodTool({
      name: 'save_evidence',
      description: 'Record one relevant source and its verdict.',
      inputSchema: z.object({
        url: z.string().url(),
        title: z.string(),
        published: z.string().optional(),
        study_type: z.string().describe('e.g. guideline, meta-analysis, RCT'),
        population: z.string().optional(),
        ldl_effect: z.string().optional().describe('Absolute effect on LDL with units, if reported'),
        funding: z.string().optional(),
        verdict: z.enum(['changes_plan', 'supports_current', 'watch']),
        note: z.string().optional(),
      }),
      run: async (e) => {
        await db.upsertEvidence(e);
        return 'Saved.';
      },
    }),
    betaZodTool({
      name: 'propose_plan_change',
      description: 'Propose one change to the current plan for the owner to approve. Does not change the plan.',
      inputSchema: z.object({ summary: z.string().max(400), rationale: z.string().max(2000), sources: z.array(z.string().url()).min(1) }),
      run: async ({ summary, rationale, sources }) => `Proposal #${await u.addProposal(summary, rationale, sources)} saved for approval.`,
    }),
  ];

  const serverTools: Tool[] = [
    { type: 'web_search_20260209', name: 'web_search', max_uses: 5, allowed_domains: ALLOWED_DOMAINS },
    { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 5, allowed_domains: ALLOWED_DOMAINS },
  ];

  /** Logs at most one line per threshold per month. Never fatal. */
  async function watchBudget(known?: number) {
    try {
      const total = known ?? (await db.totalMonthCost());
      const text = await claimBudgetAlerts(db, total, cfg.monthlyLimitUsd, new Date().toISOString().slice(0, 7));
      if (text) console.warn(text);
    } catch (error) {
      console.error('budget alert failed', error);
    }
  }

  /**
   * Which model may run now, or the fixed reply that explains why none may. Checked before any model call.
   * Chat follows the user's plan; scheduled work (no chat user) uses the background model.
   */
  async function choose(lang: Lang, chat?: { u: UserDb; tier: Tier }): Promise<Choice | string> {
    const total = await db.totalMonthCost();
    if (total >= cfg.monthlyLimitUsd) {
      console.error(`Global monthly AI limit reached: ${total.toFixed(2)} of ${cfg.monthlyLimitUsd} USD`);
      await watchBudget(total);
      return t(lang, 'paused');
    }
    let choice: Choice = BACKGROUND;
    if (chat) {
      const { tier } = chat;
      choice = { model: tier.model, effort: tier.effort };
      if ((await chat.u.monthCost()) >= tier.monthlyUsd) {
        if (!tier.overBudgetModel) return t(lang, 'userLimit');
        choice = { model: tier.overBudgetModel, effort: 'low' };
      }
    }
    if (!cfg.client.apiKey && !cfg.client.authToken) return t(lang, 'notConfigured');
    return choice;
  }

  async function run(kind: 'chat' | 'evidence', u: UserDb, lang: Lang, choice: Choice, messages: Anthropic.Beta.BetaMessageParam[], tools: Tool[]): Promise<string> {
    const runner = cfg.client.beta.messages.toolRunner({
      model: choice.model,
      max_tokens: 16000,
      max_iterations: 15,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: choice.effort },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools,
      messages,
    });

    let final: Anthropic.Beta.BetaMessage | undefined;
    try {
      for await (const message of runner) {
        final = message;
        const cost = costUsd(message.model, message.usage);
        await u.addUsage(kind, message.model, cost, message.usage);
      }
    } finally {
      await watchBudget();
    }
    if (!final) return t(lang, 'noReply');
    if (final.stop_reason === 'refusal') return t(lang, 'refusal');
    const text = final.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    if (final.stop_reason === 'max_tokens') return `${text}\n\n${t(lang, 'truncated')}`;
    return text || t(lang, 'done');
  }

  return {
    /**
     * A turn from a user. Only their own turns can save facts, labs, plans or check-in times, and only in their own data.
     * The model replies in the language of this message; the stored app language is the fallback and sets the server's own fixed replies.
     */
    chat: (userId: string, content: ContentBlock[]) => {
      const u = db.user(userId);
      return serialize(u.id, async () => {
        const ownerText = content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n') || '[foto]';
        const lang = await storedLang(u);
        const tier = TIERS[await u.plan()];
        const choice = await choose(lang, { u, tier });
        if (typeof choice === 'string') {
          await u.addMessage('user', ownerText);
          await u.addMessage('assistant', choice);
          return choice;
        }
        // The daily quota is spent only when a model is really about to answer; over quota, nothing is saved.
        const day = localNow(cfg.timeZone).date;
        const photo = content.some((b) => b.type === 'image');
        if (!(await u.useQuota(day, photo, { messages: tier.messagesPerDay, photos: tier.photosPerDay }))) {
          const used = await u.quotaUsed(day);
          throw photo && used.messages < tier.messagesPerDay ? new QuotaError('quotaPhotos', tier.photosPerDay) : new QuotaError('quotaMessages', tier.messagesPerDay);
        }
        await u.addMessage('user', ownerText);
        const history: Anthropic.Beta.BetaMessageParam[] = (await u.recentMessages(31)).slice(0, -1).map((m) => ({ role: m.role, content: m.text }));
        while (history[0]?.role === 'assistant') history.shift();
        let reply: string;
        try {
          reply = await run('chat', u, lang, choice, [...history, { role: 'user', content: [{ type: 'text', text: await appContext(u, lang) }, ...content] }], [...chatTools(u), ...serverTools]);
        } catch (error) {
          // The coach did not answer (overload, network, rejected key): the user gets the turn back.
          await u.refundQuota(day, photo);
          if (error instanceof Anthropic.AuthenticationError) reply = t(lang, 'notConfigured');
          else throw error;
        }
        await u.addMessage('assistant', reply);
        return reply;
      });
    },

    /** The scheduled evidence review: saves evidence for everyone's news feed, may propose changes to this user's plan (the owner's). */
    evidenceReview: (since: string, userId: string) => {
      const u = db.user(userId);
      return serialize(u.id, async () => {
        const known = await db.knownEvidenceUrls();
        // Italian unless the owner's app has saved another language (the summary was always Italian before).
        const saved = await u.getSetting('language');
        const lang: Lang = saved === undefined ? 'it' : asLang(saved);
        const text = `${await appContext(u, lang)}\n<known_evidence_urls>${JSON.stringify(known)}</known_evidence_urls>\n\n${EVIDENCE_REVIEW.replaceAll('{{since}}', since)}`;
        // The summary lands in the owner's coach chat (see prompts/evidence-review.md).
        const choice = await choose(lang);
        const reply =
          typeof choice === 'string'
            ? choice
            : await run('evidence', u, lang, choice, [{ role: 'user', content: text }], [...evidenceTools(u), ...serverTools]).catch((error) => {
                if (error instanceof Anthropic.AuthenticationError) return t(lang, 'notConfigured');
                throw error;
              });
        await u.addMessage('assistant', reply);
        return reply;
      });
    },
  };
}

export type Agent = ReturnType<typeof createAgent>;
