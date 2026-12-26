// Streaks, badges and daily rings, derived from the database on every read.
import type { UserDb } from './db.ts';
import type { Lang } from './i18n.ts';

/** General reference values (EFSA adequate fibre intake, the <10% energy saturated-fat limit at ~2000 kcal, the EFSA sterol claim). Not personal targets. */
export const REFERENCES = { fiber_g: 25, sat_fat_g: 20, sterols_g: 2 } as const;

const previousDay = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Consecutive logged days ending today, or yesterday if today has nothing yet. */
export function streak(loggedDays: string[], today: string): number {
  const days = new Set(loggedDays);
  let day = days.has(today) ? today : previousDay(today);
  let count = 0;
  while (days.has(day)) {
    count++;
    day = previousDay(day);
  }
  return count;
}

export function bestStreak(loggedDays: string[]): number {
  const sorted = [...new Set(loggedDays)].sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const day of sorted) {
    run = prev && previousDay(day) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  earned: boolean;
}

// Badge texts per language; ids never change.
const BADGE_TEXT: Record<string, Record<Lang, [title: string, description: string]>> = {
  first_meal: { it: ['Primo passo', 'Hai registrato il primo pasto'], en: ['First step', 'You logged your first meal'] },
  streak_3: { it: ['Tre di fila', '3 giorni consecutivi di diario'], en: ['Three in a row', '3 days in a row of logging'] },
  streak_7: { it: ['Settimana verde', '7 giorni consecutivi di diario'], en: ['Green week', '7 days in a row of logging'] },
  streak_30: { it: ['Cuore costante', '30 giorni consecutivi di diario'], en: ['Steady heart', '30 days in a row of logging'] },
  meals_50: { it: ['Diario ricco', '50 pasti registrati'], en: ['Full diary', '50 meals logged'] },
  first_lab: { it: ['Numeri alla mano', 'Hai salvato il primo esame'], en: ['Know your numbers', 'You saved your first lab result'] },
  plan: { it: ['Ho un piano', 'Hai un piano alimentare salvato'], en: ['I have a plan', 'You have a saved eating plan'] },
  quiz_10: { it: ['Cervello in forma', '10 risposte giuste ai quiz'], en: ['Brain in shape', '10 correct quiz answers'] },
  shopping: { it: ['Carrello sano', 'Hai completato una lista della spesa'], en: ['Healthy cart', 'You completed a shopping list'] },
};

export async function badges(db: UserDb, today: string, lang: Lang): Promise<Badge[]> {
  const [days, quiz, shopping, mealCount, labs, plan] = await Promise.all([db.loggedDays(), db.quizStats(), db.shopping(), db.mealCount(), db.labs(), db.currentPlan()]);
  const best = Math.max(bestStreak(days), streak(days, today));
  const list: Badge[] = [];
  const add = (id: string, emoji: string, earned: boolean) => {
    const [title, description] = BADGE_TEXT[id]![lang];
    list.push({ id, emoji, title, description, earned });
  };
  add('first_meal', '🥣', mealCount >= 1);
  add('streak_3', '🔥', best >= 3);
  add('streak_7', '🌿', best >= 7);
  add('streak_30', '🏆', best >= 30);
  add('meals_50', '📒', mealCount >= 50);
  add('first_lab', '🩸', labs.length >= 1);
  add('plan', '🗺️', plan !== undefined);
  add('quiz_10', '🧠', (quiz.correct ?? 0) >= 10);
  add('shopping', '🛒', shopping.length > 0 && shopping.every((s) => s.checked));
  return list;
}

export async function todayRings(db: UserDb, today: string) {
  const meals = (await db.mealsSince(today)).filter((m) => m.eaten_at.startsWith(today));
  const sum = (key: 'fiber_g' | 'sat_fat_g' | 'sterols_g') => Math.round(meals.reduce((s, m) => s + (m[key] ?? 0), 0) * 10) / 10;
  return {
    meals: meals.length,
    fiber_g: { value: sum('fiber_g'), reference: REFERENCES.fiber_g, goal: 'reach' as const },
    sat_fat_g: { value: sum('sat_fat_g'), reference: REFERENCES.sat_fat_g, goal: 'stay_below' as const },
    sterols_g: { value: sum('sterols_g'), reference: REFERENCES.sterols_g, goal: 'reach' as const },
  };
}
