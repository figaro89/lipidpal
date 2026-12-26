import type { Ally, Color, Family, Food, Text, Traits } from './types';

// The colour rule, exactly as written in docs/regola-colori.md §3. A colour is never typed by hand:
// change the rule here (and in that document), and the whole catalogue follows.

/** Grams of saturated fat per portion. 15 g a day is 7% of 2000 kcal, the ESC/EAS limit for high cholesterol. */
export const SAT_FAT_LOW_MAX_G = 1.5;
export const SAT_FAT_HIGH_OVER_G = 5;

/** The rows of the rule table, in the order they are checked. */
export type Rule = 'trans_fat' | 'processed_meat' | 'occasional_high_sat' | 'fried' | 'occasional' | 'moderate_high_sat' | 'ally' | 'prefer' | 'moderate';

const RULE_COLOR: Record<Rule, Color> = {
  trans_fat: 'red',
  processed_meat: 'red',
  occasional_high_sat: 'red',
  fried: 'orange',
  occasional: 'orange',
  moderate_high_sat: 'orange',
  ally: 'green',
  prefer: 'green',
  moderate: 'yellow',
};

/** Source ids (docs/regola-colori.md, "Fonti") behind each row. */
const RULE_SOURCES: Record<Rule, string[]> = {
  trans_fat: ['F1', 'F14'],
  processed_meat: ['F15'],
  occasional_high_sat: ['F1', 'F2'],
  fried: ['F1'],
  occasional: ['F1'],
  moderate_high_sat: ['F1', 'F2'],
  ally: [],
  prefer: ['F1'],
  moderate: ['F1'],
};

const ALLY_SOURCES: Record<Ally, string[]> = {
  oats_barley: ['F5', 'F6', 'F7'],
  legumes: ['F8'],
  nuts: ['F9'],
  soy: ['F10'],
  sterols: ['F1', 'F11'],
  unsaturated_oil: ['F1', 'F3', 'F12'],
};

const RULE_WHY: Record<Exclude<Rule, 'ally'>, string> = {
  trans_fat: 'Contiene grassi trans industriali, che le linee guida dicono di evitare.',
  processed_meat: 'È carne lavorata: mangiata spesso è legata a più malattie del cuore.',
  occasional_high_sat: 'In questa porzione ci sono tanti grassi saturi, che fanno salire l’LDL.',
  fried: 'È fritto: le linee guida mettono la frittura tra le cotture da usare ogni tanto.',
  occasional: 'Le linee guida lo mettono tra i cibi da mangiare ogni tanto, in piccole quantità.',
  moderate_high_sat: 'Va bene con moderazione, ma in questa porzione ci sono tanti grassi saturi.',
  prefer: 'È tra i cibi che le linee guida consigliano di preferire.',
  moderate: 'Le linee guida lo mettono tra i cibi da mangiare con moderazione.',
};

const ALLY_WHY: Record<Ally, string> = {
  oats_barley: 'Avena e orzo hanno una fibra, i beta-glucani, che aiuta ad abbassare l’LDL.',
  legumes: 'I legumi, mangiati ogni giorno, aiutano ad abbassare l’LDL.',
  nuts: 'Una manciata di frutta secca al giorno aiuta ad abbassare l’LDL.',
  soy: 'Le proteine della soia aiutano ad abbassare un po’ l’LDL.',
  sterols: 'Gli steroli vegetali aiutano ad abbassare l’LDL. Se prendi farmaci parlane con il medico.',
  unsaturated_oil: 'Al posto del burro e dei grassi saturi, aiuta ad abbassare l’LDL.',
};

export interface Verdict {
  color: Color;
  rule: Rule;
  /** Source ids to show when the customer taps "perché?". */
  sources: string[];
  why: Text;
}

/** The first row of the rule table that matches. Null for alcohol, which gets no colour. */
export function colorOf(t: Traits): Verdict | null {
  if (t.alcohol) return null;
  const highSat = t.satFatG > SAT_FAT_HIGH_OVER_G;
  const rule: Rule = t.transFat
    ? 'trans_fat'
    : t.processedMeat
      ? 'processed_meat'
      : t.group === 'occasional' && highSat
        ? 'occasional_high_sat'
        : t.fried
          ? 'fried'
          : t.group === 'occasional'
            ? 'occasional'
            : t.group === 'moderate' && highSat
              ? 'moderate_high_sat'
              : t.ally
                ? 'ally'
                : t.group === 'prefer'
                  ? 'prefer'
                  : 'moderate';
  if (rule === 'ally') return { color: 'green', rule, sources: ALLY_SOURCES[t.ally!], why: { it: ALLY_WHY[t.ally!] } };
  return { color: RULE_COLOR[rule], rule, sources: RULE_SOURCES[rule], why: { it: RULE_WHY[rule] } };
}

export const colorOfFamily = (family: Family) => colorOf(family.typical);

/** What the rule looks at for a catalogue food, in its usual portion. */
export const traitsOf = (food: Food): Traits => ({ ...food, satFatG: (food.satFatPer100 * food.portionG) / 100 });

export const colorOfFood = (food: Food) => colorOf(traitsOf(food));
