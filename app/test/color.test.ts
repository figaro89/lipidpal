/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorOf, colorOfFamily } from '../src/catalog/color.ts';
import type { Traits } from '../src/catalog/types.ts';

const verdict = (t: Traits) => {
  const v = colorOf(t);
  assert.ok(v);
  return `${v.color}/${v.rule}`;
};

// One test per row of the table in docs/regola-colori.md §3, with the example given there.
test('row 1: industrial trans fats are red', () => {
  assert.equal(verdict({ group: 'occasional', satFatG: 3, transFat: true }), 'red/trans_fat');
});

test('row 2: processed meat is red, even in a small portion', () => {
  assert.equal(verdict({ group: 'occasional', satFatG: 1, processedMeat: true }), 'red/processed_meat');
});

test('row 3: an "occasional" food with a lot of saturated fat is red', () => {
  assert.equal(verdict({ group: 'occasional', satFatG: 9 }), 'red/occasional_high_sat'); // a plate of cheese
});

test('row 4: fried food is orange', () => {
  assert.equal(verdict({ group: 'moderate', satFatG: 2, fried: true }), 'orange/fried'); // chips
  assert.equal(verdict({ group: 'occasional', satFatG: 9, fried: true }), 'red/occasional_high_sat'); // row 3 comes first: fried cheese stays red
});

test('row 5: an "occasional" food with little or medium saturated fat is orange', () => {
  assert.equal(verdict({ group: 'occasional', satFatG: 4.5 }), 'orange/occasional'); // a glass of whole milk
  assert.equal(verdict({ group: 'occasional', satFatG: 2 }), 'orange/occasional'); // a sprinkle of parmesan
});

test('row 6: a "moderate" food with a lot of saturated fat is orange', () => {
  assert.equal(verdict({ group: 'moderate', satFatG: 7 }), 'orange/moderate_high_sat'); // fatty cut of red meat
});

test('row 7: an ally is green, whatever its guideline group', () => {
  assert.equal(verdict({ group: 'moderate', satFatG: 1.4, ally: 'unsaturated_oil' }), 'green/ally'); // a spoon of olive oil
  assert.equal(verdict({ group: 'prefer', satFatG: 0.5, ally: 'oats_barley' }), 'green/ally');
});

test('row 8: a "prefer" food is green', () => {
  assert.equal(verdict({ group: 'prefer', satFatG: 1 }), 'green/prefer'); // baked fish
});

test('row 9: everything else is yellow', () => {
  assert.equal(verdict({ group: 'moderate', satFatG: 0.3 }), 'yellow/moderate'); // white pasta
});

test('the thresholds are 5 g (high) and belong to the portion, not to 100 g', () => {
  assert.equal(verdict({ group: 'occasional', satFatG: 5 }), 'orange/occasional');
  assert.equal(verdict({ group: 'occasional', satFatG: 5.1 }), 'red/occasional_high_sat');
  assert.equal(verdict({ group: 'moderate', satFatG: 5 }), 'yellow/moderate');
});

test('an ally loses its green when fried, with trans fats, or heavy in saturated fat', () => {
  assert.equal(verdict({ group: 'prefer', satFatG: 2, ally: 'legumes', fried: true }), 'orange/fried'); // falafel
  assert.equal(verdict({ group: 'prefer', satFatG: 2, ally: 'nuts', transFat: true }), 'red/trans_fat');
  assert.equal(verdict({ group: 'moderate', satFatG: 6, ally: 'soy' }), 'orange/moderate_high_sat');
});

test('a "prefer" food with a lot of saturated fat stays green: the guidelines put it there as it is', () => {
  assert.equal(verdict({ group: 'prefer', satFatG: 6 }), 'green/prefer'); // a large portion of oily fish
});

test('alcohol gets no colour', () => {
  assert.equal(colorOf({ group: 'occasional', satFatG: 0, alcohol: true }), null);
});

test('every verdict explains itself and cites at least one source', () => {
  const cases: Traits[] = [
    { group: 'occasional', satFatG: 3, transFat: true },
    { group: 'occasional', satFatG: 1, processedMeat: true },
    { group: 'occasional', satFatG: 9 },
    { group: 'moderate', satFatG: 2, fried: true },
    { group: 'occasional', satFatG: 2 },
    { group: 'moderate', satFatG: 7 },
    { group: 'prefer', satFatG: 1 },
    { group: 'moderate', satFatG: 0.3 },
    ...(['oats_barley', 'legumes', 'nuts', 'soy', 'sterols', 'unsaturated_oil'] as const).map((ally) => ({ group: 'prefer' as const, satFatG: 1, ally })),
  ];
  for (const t of cases) {
    const v = colorOf(t)!;
    assert.ok(v.why.it.length > 10, v.rule);
    assert.ok(v.sources.length > 0, v.rule);
    assert.ok(v.sources.every((s) => /^F\d+$/.test(s)), v.rule);
  }
});

test('a family is coloured by the same rule', () => {
  const unknownDish = { id: 'unknown_dish', name: { it: 'Un piatto che non conosco' }, typical: { group: 'moderate' as const, satFatG: 3 } };
  assert.equal(colorOfFamily(unknownDish)?.color, 'yellow');
});
