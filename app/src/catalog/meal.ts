// With the extension: this is the one value import inside the catalogue, and Node (npm test) does not guess extensions.
import { SAT_FAT_HIGH_OVER_G } from './color.ts';
import type { Avoid, Diet, Food, Group, Meal, Traits } from './types';

// How a meal made of several ingredients becomes the traits the colour rule looks at (docs/regola-colori.md §2.1).
// The guidelines say nothing about mixed dishes: these choices are ours and the owner approved them.

/** An ingredient is "main" when it is at least this share of the weight of the dish. When none is, the heaviest ones are. */
export const MAIN_SHARE = 0.2;
/** An ally counts for the whole meal when there is at least this share of its usual portion. Oil never does: it helps as a replacement for butter, not by being added. */
export const ALLY_PORTION_SHARE = 0.5;

const WORST: Group[] = ['prefer', 'moderate', 'occasional'];

export function mealTraits(meal: Meal, foods: Map<string, Food>): Traits {
  const parts = meal.ingredients.map((i) => ({ grams: i.grams, food: foods.get(i.food)! }));
  const total = parts.reduce((sum, p) => sum + p.grams, 0);
  if (!parts.length) throw new Error(`Meal ${meal.id} has no ingredients`);
  // A dish of many small ingredients has no ingredient above the share: then the heaviest ones (ties included) decide.
  const heaviest = Math.max(...parts.map((p) => p.grams));
  const main = parts.filter((p) => p.grams >= Math.min(total * MAIN_SHARE, heaviest));
  const satG = (p: (typeof parts)[number]) => (p.food.satFatPer100 * p.grams) / 100;
  const occasionalSatG = parts.filter((p) => p.food.group === 'occasional').reduce((sum, p) => sum + satG(p), 0);
  const ally = parts.find((p) => p.food.ally && p.food.ally !== 'unsaturated_oil' && p.grams >= p.food.portionG * ALLY_PORTION_SHARE)?.food.ally;
  return {
    // The guideline group of the worst main ingredient. But several small "occasional" ingredients (two cheeses on a pasta)
    // that together bring a lot of saturated fat make the whole dish "occasional", even when none of them is main.
    group: occasionalSatG > SAT_FAT_HIGH_OVER_G ? 'occasional' : WORST[Math.max(...main.map((p) => WORST.indexOf(p.food.group)))]!,
    // Saturated fat adds up from every ingredient, dressings included.
    satFatG: parts.reduce((sum, p) => sum + satG(p), 0),
    ally,
    // A warning sign on any ingredient, however small, marks the whole meal.
    transFat: parts.some((p) => p.food.transFat),
    processedMeat: parts.some((p) => p.food.processedMeat),
    fried: meal.fried || parts.some((p) => p.food.fried),
  };
}

export const mealFiberG = (meal: Meal, foods: Map<string, Food>) => meal.ingredients.reduce((sum, i) => sum + (foods.get(i.food)!.fiberPer100 * i.grams) / 100, 0);

/** Which diets can eat this meal, from what its ingredients are made of. */
export function dietsOf(meal: Meal, foods: Map<string, Food>): Diet[] {
  const origins = new Set(meal.ingredients.map((i) => foods.get(i.food)!.origin));
  if (origins.has('meat')) return ['omnivore'];
  if (origins.has('fish')) return ['omnivore', 'pescatarian'];
  if (origins.has('dairy_egg')) return ['omnivore', 'pescatarian', 'vegetarian'];
  return ['omnivore', 'pescatarian', 'vegetarian', 'vegan'];
}

/** Everything in the meal that a customer may have asked to avoid. */
export const mealContains = (meal: Meal, foods: Map<string, Food>): Avoid[] => [...new Set(meal.ingredients.flatMap((i) => foods.get(i.food)!.contains))];
