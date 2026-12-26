// Plans, models and limits: the one place that decides what a user gets and what the coach may spend.
// Opus is not used anywhere: Haiku for free chat, Sonnet for Premium and for the weekly background jobs.

export type Plan = 'free' | 'premium';
export const PLANS: readonly Plan[] = ['free', 'premium'];
export const asPlan = (value: string | undefined): Plan => (value === 'premium' ? 'premium' : 'free');

const num = (name: string, fallback: number) => {
  const value = Number(process.env[name] || fallback);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const MODELS = {
  haiku: process.env.MODEL_HAIKU || 'claude-haiku-5-5',
  sonnet: process.env.MODEL_SONNET || 'claude-sonnet-5-5',
};

export interface Tier {
  /** Model for chat while the user is under the monthly cap. */
  model: string;
  effort: 'low' | 'medium' | 'high';
  /** Chat turns per local day (each photo is also a turn). */
  messagesPerDay: number;
  photosPerDay: number;
  /** Personal AI budget per calendar month. */
  monthlyUsd: number;
  /** Over the monthly cap: keep answering on this cheaper model, or stop when absent. */
  overBudgetModel?: string;
}

export const TIERS: Record<Plan, Tier> = {
  free: { model: MODELS.haiku, effort: 'low', messagesPerDay: 5, photosPerDay: 1, monthlyUsd: num('FREE_MONTHLY_LIMIT_USD', 0.5) },
  // Premium daily quotas are only an anti-abuse ceiling. A paying user over budget is not cut off: Haiku until next month.
  premium: { model: MODELS.sonnet, effort: 'medium', messagesPerDay: 40, photosPerDay: 15, monthlyUsd: num('PREMIUM_MONTHLY_LIMIT_USD', 3), overBudgetModel: MODELS.haiku },
};

/** Weekly evidence review and other scheduled work that serves everyone. */
export const BACKGROUND = { model: MODELS.sonnet, effort: 'medium' as const };

/** Shares of the global monthly cap that count as a warning and as the pause for everyone. */
export const ALERT_THRESHOLDS = [0.8, 1] as const;

export type BudgetLevel = 'none' | 'warning' | 'paused';
/** What the owner's app shows about the month's global spending. */
export const budgetLevel = (total: number, limit: number): BudgetLevel =>
  total >= limit ? 'paused' : total >= limit * ALERT_THRESHOLDS[0] ? 'warning' : 'none';

/**
 * Which alert to log now: each threshold is claimed once per month (the claim is atomic, so parallel turns cannot both log it).
 * The owner sees the live level in the app through /api/me; this only keeps the server log to one line per threshold.
 * When a single jump crosses both thresholds, only the highest is reported.
 */
export async function claimBudgetAlerts(
  db: { claimAppSetting: (key: string, value: string) => Promise<boolean> },
  total: number,
  limit: number,
  month: string,
): Promise<string | undefined> {
  let message: string | undefined;
  for (const share of ALERT_THRESHOLDS) {
    if (limit <= 0 || total < limit * share) continue;
    if (!(await db.claimAppSetting(`budget_alert:${month}:${share * 100}`, new Date().toISOString()))) continue;
    message =
      share >= 1
        ? `⛔ LipidPal: la spesa IA di questo mese ha raggiunto il tetto globale (${total.toFixed(2)} di ${limit} USD). Il coach è in pausa per tutti fino al mese prossimo o finché non alzi MONTHLY_LIMIT_USD.`
        : `⚠️ LipidPal: la spesa IA di questo mese è all'${Math.round((total / limit) * 100)}% del tetto globale (${total.toFixed(2)} di ${limit} USD).`;
  }
  return message;
}
