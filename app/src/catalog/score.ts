import type { Color } from './types';

// Scores from 0 to 100, as in the design (docs/plans/2026-11-12-nuova-versione-senza-ia-design.md §6.3).
// A score is null when nothing was logged: an empty day is never a zero.

export const POINTS: Record<Color, number> = { green: 100, yellow: 75, orange: 50, red: 25 };

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** A meal with several items (pasta, salad, dessert) is worth the average of its items. */
export const mealScore = (items: Color[]) => mean(items.map((c) => POINTS[c]));

/** Main meals count twice as much as snacks and extras. */
export function dayScore(meals: { main: boolean; items: Color[] }[]): number | null {
  let total = 0;
  let weight = 0;
  for (const meal of meals) {
    const score = mealScore(meal.items);
    if (score === null) continue;
    const w = meal.main ? 2 : 1;
    total += score * w;
    weight += w;
  }
  return weight ? Math.round(total / weight) : null;
}

/** Only the days with at least one logged meal count. */
export function weekScore(days: (number | null)[]): number | null {
  const score = mean(days.filter((d) => d !== null));
  return score === null ? null : Math.round(score);
}

export const scoreColor = (score: number): Color => (score >= 85 ? 'green' : score >= 65 ? 'yellow' : score >= 45 ? 'orange' : 'red');
