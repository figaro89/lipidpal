// Rewrites the generated part of docs/catalogo.md (from the first colour heading to "Cose da guardare con attenzione")
// from the catalogue and the colour rule. Run from app/: node scripts/list-catalog.ts
/// <reference types="node" />
import { readFileSync, writeFileSync } from 'node:fs';
import { colorOf, colorOfFamily, colorOfFood, traitsOf } from '../src/catalog/color.ts';
import { dietsOf, mealFiberG, mealTraits } from '../src/catalog/meal.ts';
import { FAMILIES } from '../src/catalog/data/families.ts';
import { FOODS } from '../src/catalog/data/foods.ts';
import { MEALS } from '../src/catalog/data/meals.ts';

const DOT = { green: '🟢', yellow: '🟡', orange: '🟠', red: '🔴' } as const;
const COLOR = { green: 'Verde', yellow: 'Giallo', orange: 'Arancione', red: 'Rosso' } as const;
const TYPE = { breakfast: 'Colazione', lunch: 'Pranzo', dinner: 'Cena', snack: 'Spuntino' } as const;
const DIET = { 4: 'vegano', 3: 'vegetariano', 2: 'con pesce', 1: 'con carne' } as Record<number, string>;
const MONTH = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const g = (x: number) => x.toFixed(1).replace('.', ',') + ' g';

function season(months: number[]) {
  if (months.length === 12) return 'tutto l’anno';
  const first = months.find((m) => !months.includes(m === 1 ? 12 : m - 1))!;
  const last = months.find((m) => !months.includes(m === 12 ? 1 : m + 1))!;
  return `${MONTH[first - 1]}–${MONTH[last - 1]}`;
}

const foods = new Map(FOODS.map((f) => [f.id, f]));
const rows = FOODS.map((f) => ({ f, v: colorOfFood(f), t: traitsOf(f) }));
let out = '';
for (const c of ['green', 'yellow', 'orange', 'red'] as const) {
  const list = rows.filter((r) => r.v?.color === c);
  out += `## ${DOT[c]} ${COLOR[c]} (${list.length})\n\n| Alimento | Porzione | Grassi saturi | Fibre | Perché |\n|---|---|---|---|---|\n`;
  for (const { f, v, t } of list) out += `| ${f.name.it} | ${f.portion.it} | ${g(t.satFatG)}${f.dataFrom !== 'CREA' ? ' *' : ''} | ${g((f.fiberPer100 * f.portionG) / 100)} | ${v!.why.it} |\n`;
  out += '\n';
}
const none = rows.filter((r) => !r.v);
out += `## Senza colore (${none.length})\n\n${none.map((r) => `- ${r.f.name.it}, ${r.f.portion.it}`).join('\n')}\n\n`;
out += `## Le famiglie\n\n| Famiglia | Colore |\n|---|---|\n${FAMILIES.map((f) => `| ${f.name.it} | ${colorOfFamily(f) ? DOT[colorOfFamily(f)!.color] : 'senza colore'} |`).join('\n')}\n\n`;
out += `## I ${MEALS.length} pasti da piano\n\nIl colore nasce dagli ingredienti: vale il gruppo dell’ingrediente principale messo peggio (principale = almeno un quinto del peso del piatto) e i grassi saturi si sommano tutti.\n\n| Tipo | Pasto | Colore | Grassi saturi | Fibre | Dieta | Stagione |\n|---|---|---|---|---|---|---|\n`;
for (const m of MEALS) {
  const t = mealTraits(m, foods);
  out += `| ${TYPE[m.type]} | ${m.name.it} | ${DOT[colorOf(t)!.color]} | ${g(t.satFatG)} | ${g(mealFiberG(m, foods))} | ${DIET[dietsOf(m, foods).length]} | ${season(m.months)} |\n`;
}

const path = new URL('../../docs/catalogo.md', import.meta.url);
const doc = readFileSync(path, 'utf8');
const start = doc.indexOf('## 🟢');
const end = doc.indexOf('## Cose da guardare con attenzione');
if (start < 0 || end < start) throw new Error('docs/catalogo.md: markers not found');
writeFileSync(path, doc.slice(0, start).replace(/^# Catalogo: .*$/m, `# Catalogo: ${FOODS.length} alimenti e ${MEALS.length} pasti`) + out + '\n' + doc.slice(end));
console.log(`${FOODS.length} foods, ${MEALS.length} meals`);
