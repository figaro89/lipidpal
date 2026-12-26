/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAT_FAT_LOW_MAX_G, colorOf } from '../src/catalog/color.ts';
import { dietsOf, mealContains, mealTraits } from '../src/catalog/meal.ts';
import { FOODS } from '../src/catalog/data/foods.ts';
import { MEALS } from '../src/catalog/data/meals.ts';
import type { Food, Meal } from '../src/catalog/types.ts';

const food = (id: string, extra: Partial<Food>): Food => ({ id, name: { it: id }, family: 'x', portion: { it: '100 g' }, portionG: 100, group: 'prefer', satFatPer100: 0, fiberPer100: 0, origin: 'plant', contains: [], dataFrom: 'CREA', creaCode: '000000', ...extra });
const fake = new Map(
  [
    food('pasta', { group: 'moderate' }),
    food('tomato', {}),
    food('parmesan', { group: 'occasional', satFatPer100: 20, origin: 'dairy_egg' }),
    food('mozzarella', { group: 'occasional', satFatPer100: 12, origin: 'dairy_egg' }),
    food('oil', { group: 'moderate', satFatPer100: 15, ally: 'unsaturated_oil', portionG: 10 }),
    food('lentils', { ally: 'legumes', portionG: 150 }),
    food('salami', { group: 'occasional', satFatPer100: 10, processedMeat: true, origin: 'meat' }),
    food('fish', { origin: 'fish' }),
    food('chips', { group: 'moderate', fried: true }),
    food('snack', { group: 'occasional', transFat: true }),
  ].map((f) => [f.id, f]),
);
const meal = (ingredients: [string, number][], fried?: boolean): Meal => ({ id: 'm', name: { it: 'm' }, type: 'lunch', minutes: 10, months: [1], heart: { it: '' }, fried, ingredients: ingredients.map(([f, grams]) => ({ food: f, grams })) });
const verdict = (m: Meal) => {
  const v = colorOf(mealTraits(m, fake))!;
  return `${v.color}/${v.rule}`;
};

test('a sprinkle of parmesan does not drag pasta al pomodoro down', () => {
  assert.equal(verdict(meal([['pasta', 200], ['tomato', 150], ['parmesan', 10], ['oil', 10]])), 'yellow/moderate');
});

test('mozzarella on a pizza-like dish is a main ingredient and counts', () => {
  assert.equal(verdict(meal([['pasta', 150], ['tomato', 80], ['mozzarella', 100]])), 'red/occasional_high_sat');
});

test('exactly one fifth of the weight is already a main ingredient', () => {
  assert.equal(verdict(meal([['pasta', 120], ['tomato', 40], ['mozzarella', 40]])), 'orange/occasional');
  assert.equal(verdict(meal([['pasta', 120], ['tomato', 41], ['mozzarella', 39]])), 'yellow/moderate');
});

test('with many small ingredients and none above one fifth, the heaviest ones decide', () => {
  const others: [string, number][] = [['pasta', 60], ['tomato', 60], ['lentils', 60], ['fish', 60], ['oil', 60]];
  assert.equal(verdict(meal([...others, ['mozzarella', 60]])), 'red/occasional_high_sat');
  assert.equal(verdict(meal([...others, ['mozzarella', 40]])), 'orange/moderate_high_sat');
  assert.throws(() => mealTraits(meal([]), fake));
});

test('saturated fat adds up from every ingredient, dressings included', () => {
  assert.equal(mealTraits(meal([['pasta', 200], ['parmesan', 10], ['oil', 10]]), fake).satFatG, 3.5);
  assert.equal(verdict(meal([['pasta', 200], ['tomato', 100], ['parmesan', 20], ['oil', 10]])), 'orange/moderate_high_sat');
});

test('small "occasional" ingredients that together bring more than 5 g of saturated fat make the dish "occasional"', () => {
  // Neither cheese is a fifth of the dish, and whole-wheat pasta alone would be green whatever the saturated fat.
  assert.equal(verdict(meal([['tomato', 350], ['mozzarella', 85], ['parmesan', 20]])), 'red/occasional_high_sat');
  assert.equal(verdict(meal([['tomato', 350], ['mozzarella', 30], ['parmesan', 10]])), 'red/occasional_high_sat'); // 3.6 + 2 g: neither is over alone, the sum is
  assert.equal(verdict(meal([['tomato', 350], ['parmesan', 25]])), 'green/prefer'); // exactly 5 g is not over
  assert.equal(verdict(meal([['tomato', 350], ['parmesan', 26]])), 'red/occasional_high_sat');
  assert.equal(verdict(meal([['tomato', 350], ['parmesan', 20], ['oil', 30]])), 'green/prefer'); // the oil is not "occasional"
});

test('an ally counts from half its usual portion, and oil never does', () => {
  assert.equal(verdict(meal([['pasta', 200], ['lentils', 75]])), 'green/ally');
  assert.equal(verdict(meal([['pasta', 200], ['lentils', 60]])), 'yellow/moderate');
  assert.equal(verdict(meal([['pasta', 200], ['oil', 30]])), 'yellow/moderate');
});

test('a warning sign on a small ingredient marks the whole meal', () => {
  assert.equal(verdict(meal([['pasta', 200], ['tomato', 150], ['salami', 20]])), 'red/processed_meat');
  assert.equal(verdict(meal([['tomato', 200], ['lentils', 150]], true)), 'orange/fried');
  assert.equal(verdict(meal([['pasta', 200], ['tomato', 150], ['chips', 20]])), 'orange/fried');
  assert.equal(verdict(meal([['pasta', 200], ['tomato', 150], ['snack', 20]])), 'red/trans_fat');
});

test('diets come from what the ingredients are made of', () => {
  assert.deepEqual(dietsOf(meal([['pasta', 200], ['lentils', 100]]), fake), ['omnivore', 'pescatarian', 'vegetarian', 'vegan']);
  assert.deepEqual(dietsOf(meal([['pasta', 200], ['parmesan', 10]]), fake), ['omnivore', 'pescatarian', 'vegetarian']);
  assert.deepEqual(dietsOf(meal([['pasta', 200], ['fish', 100]]), fake), ['omnivore', 'pescatarian']);
  assert.deepEqual(dietsOf(meal([['pasta', 200], ['salami', 20]]), fake), ['omnivore']);
});

// The sample meals in src/catalog/data/meals.ts.
const foods = new Map(FOODS.map((f) => [f.id, f]));

test('sample meals: unique ids, known ingredients, sane fields', () => {
  assert.equal(new Set(MEALS.map((m) => m.id)).size, MEALS.length);
  for (const m of MEALS) {
    assert.ok(m.ingredients.length > 0, m.id);
    for (const i of m.ingredients) assert.ok(foods.has(i.food) && i.grams > 0, `${m.id}: ${i.food}`);
    assert.ok(m.name.it && m.heart.it, m.id);
    assert.ok(m.months.length > 0 && m.months.every((x) => x >= 1 && x <= 12), m.id);
  }
});

test('sample meals: the plan only offers green or yellow meals', () => {
  for (const m of MEALS) assert.ok(['green', 'yellow'].includes(colorOf(mealTraits(m, foods))!.color), m.id);
});

test('sample meals: every diet can fill a week in every month of the year', () => {
  // Lunches and dinners must not repeat in a week, so seven of each; three breakfasts and snacks are enough to rotate.
  const need = { breakfast: 3, lunch: 7, dinner: 7, snack: 3 } as const;
  for (const diet of ['omnivore', 'pescatarian', 'vegetarian', 'vegan'] as const)
    for (let month = 1; month <= 12; month++)
      for (const type of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
        const count = MEALS.filter((m) => m.type === type && m.months.includes(month) && dietsOf(m, foods).includes(diet)).length;
        assert.ok(count >= need[type], `${diet}, month ${month}, ${type}: ${count}`);
      }
});

test('sample meals: a phrase only says "pochi", "pochissimi" or "senza" saturated fat when the meal is under the low threshold', () => {
  for (const m of MEALS) if (/(pochi|pochissimi|senza) grassi saturi/.test(m.heart.it)) assert.ok(mealTraits(m, foods).satFatG <= SAT_FAT_LOW_MAX_G, m.id);
});

test('sample meals: what to avoid comes from the ingredients', () => {
  const contains = (id: string) => mealContains(MEALS.find((m) => m.id === id)!, foods).sort();
  assert.deepEqual(contains('porridge_mela_noci'), ['gluten', 'milk', 'nuts']);
  assert.deepEqual(contains('avena_soia_banana'), ['gluten', 'nuts', 'soy']);
  assert.deepEqual(contains('merluzzo_patate_carote'), ['fish']);
  assert.deepEqual(contains('cannellini_carote_pane'), ['gluten']);
});
