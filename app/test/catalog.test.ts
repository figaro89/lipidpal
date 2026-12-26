/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorOfFamily, colorOfFood } from '../src/catalog/color.ts';
import { FAMILIES } from '../src/catalog/data/families.ts';
import { FOODS } from '../src/catalog/data/foods.ts';
import { SOURCES } from '../src/catalog/data/sources.ts';

const color = (id: string) => colorOfFood(FOODS.find((f) => f.id === id)!)?.color;

test('ids are unique', () => {
  for (const list of [FOODS, FAMILIES, SOURCES]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});

test('every food has a known family, sane numbers and a real alternative', () => {
  const families = new Set(FAMILIES.map((f) => f.id));
  const foods = new Set(FOODS.map((f) => f.id));
  for (const f of FOODS) {
    assert.ok(families.has(f.family), `${f.id}: family ${f.family}`);
    assert.ok(f.name.it && f.portion.it, f.id);
    assert.ok(f.portionG > 0 && f.portionG <= 500, f.id);
    assert.ok(f.satFatPer100 >= 0 && f.satFatPer100 <= 100, f.id);
    assert.ok(f.fiberPer100 >= 0 && f.fiberPer100 <= 100, f.id);
    assert.equal(f.dataFrom !== 'USDA', /^\d{6}$/.test(f.creaCode ?? ''), f.id);
    assert.equal(f.dataFrom !== 'CREA', f.usdaFdcId !== undefined, f.id);
    if (f.better) assert.ok(foods.has(f.better), `${f.id}: better ${f.better}`);
  }
});

test('a better alternative really has a better colour', () => {
  const rank = { green: 0, yellow: 1, orange: 2, red: 3 };
  for (const f of FOODS.filter((x) => x.better)) assert.ok(rank[color(f.better!)!] < rank[color(f.id)!], f.id);
});

test('every food and family gets a colour with known sources, except alcohol', () => {
  const known = new Set(SOURCES.map((s) => s.id));
  for (const verdict of [...FOODS.map((f) => [f.id, f.alcohol, colorOfFood(f)] as const), ...FAMILIES.map((f) => [f.id, f.typical.alcohol, colorOfFamily(f)] as const)]) {
    const [id, alcohol, v] = verdict;
    if (alcohol) {
      assert.equal(v, null, id);
      continue;
    }
    assert.ok(v, id);
    for (const s of v.sources) assert.ok(known.has(s), `${id}: source ${s}`);
  }
});

test('the sample covers all four colours', () => {
  const colours = new Set(FOODS.map((f) => colorOfFood(f)?.color));
  for (const c of ['green', 'yellow', 'orange', 'red'] as const) assert.ok(colours.has(c), c);
});

// A few colours from docs/catalogo.md: if one changes, it must be on purpose.
test('colours of well-known foods', () => {
  assert.equal(color('fiocchi_avena'), 'green');
  assert.equal(color('olio_evo'), 'green');
  assert.equal(color('salmone'), 'green');
  assert.equal(color('pasta'), 'yellow');
  assert.equal(color('uovo'), 'yellow');
  assert.equal(color('parmigiano_spolverata'), 'orange');
  assert.equal(color('parmigiano'), 'red');
  assert.equal(color('burro'), 'red');
  assert.equal(color('salame'), 'red');
  assert.equal(color('pizza_trancio'), 'orange');
  assert.equal(color('pizza_margherita'), 'red');
  assert.equal(color('tofu'), 'green');
  assert.equal(color('hamburger_carne'), 'orange');
});

test('family colours match the table in docs/regola-colori.md §4', () => {
  assert.deepEqual(Object.fromEntries(FAMILIES.map((f) => [f.id, colorOfFamily(f)?.color ?? null])), {
    verdura: 'green', frutta: 'green', legumi: 'green', cereali_integrali: 'green', frutta_secca: 'green', soia: 'green', oli: 'green', pesce: 'green', carne_bianca: 'green', latticini_magri: 'green',
    molluschi_crostacei: 'yellow', cereali_raffinati: 'yellow', patate: 'yellow', uova: 'yellow', carne_rossa: 'yellow', piatto_sconosciuto: 'yellow', salse: 'yellow',
    pizza_focacce: 'orange', fast_food: 'orange', dolci: 'orange', fritti: 'orange', latticini_interi: 'orange', grassi_saturi: 'orange',
    salumi: 'red', snack_idrogenati: 'red',
    alcol: null,
  });
});

test('what to avoid is filled in for the obvious cases', () => {
  const has = (id: string) => FOODS.find((f) => f.id === id)!.contains;
  for (const f of FOODS) {
    if (f.family === 'pesce') assert.ok(f.contains.includes('fish'), f.id);
    if (f.family === 'frutta_secca') assert.ok(f.contains.includes('nuts'), f.id);
    if (f.family === 'salumi' && f.id !== 'bresaola') assert.ok(f.contains.includes('pork'), f.id); // bresaola is beef
    if (f.family.startsWith('latticini')) assert.ok(f.contains.includes('milk'), f.id);
    if (f.contains.includes('milk') || f.contains.includes('egg')) assert.notEqual(f.origin, 'plant', f.id);
    if (f.family === 'salumi') assert.ok(f.processedMeat, f.id);
    if (['salumi', 'carne_bianca', 'carne_rossa'].includes(f.family) || f.contains.includes('pork')) assert.equal(f.origin, 'meat', f.id);
    if (['pesce', 'molluschi_crostacei'].includes(f.family) || f.contains.includes('fish')) assert.equal(f.origin, 'fish', f.id);
  }
  assert.deepEqual(has('pasta'), ['gluten']);
  assert.deepEqual(has('lenticchie'), []);
  assert.deepEqual(has('uovo'), ['egg']);
  assert.notEqual(FOODS.find((f) => f.id === 'miele')!.origin, 'plant'); // not vegan
});
