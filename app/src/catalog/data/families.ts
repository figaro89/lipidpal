import type { Family } from '../types';

// What the customer picks when a food is not in the catalogue (docs/regola-colori.md §4).
// Each family is coloured by the same rule, from a typical portion.
export const FAMILIES: Family[] = [
  { id: 'verdura', name: { it: 'Verdura' }, typical: { group: 'prefer', satFatG: 0.2 } },
  { id: 'frutta', name: { it: 'Frutta fresca' }, typical: { group: 'prefer', satFatG: 0.1 } },
  { id: 'legumi', name: { it: 'Legumi' }, typical: { group: 'prefer', satFatG: 0.3, ally: 'legumes' } },
  { id: 'cereali_integrali', name: { it: 'Cereali integrali, avena, orzo' }, typical: { group: 'prefer', satFatG: 0.5 } },
  { id: 'frutta_secca', name: { it: 'Frutta secca e semi non salati' }, typical: { group: 'prefer', satFatG: 1.5, ally: 'nuts' } },
  { id: 'soia', name: { it: 'Soia (tofu, bevanda, edamame)' }, typical: { group: 'prefer', satFatG: 1, ally: 'soy' } },
  { id: 'oli', name: { it: 'Olio d’oliva e oli vegetali' }, typical: { group: 'moderate', satFatG: 1.5, ally: 'unsaturated_oil' } },
  { id: 'pesce', name: { it: 'Pesce (non fritto)' }, typical: { group: 'prefer', satFatG: 2 } },
  { id: 'molluschi_crostacei', name: { it: 'Molluschi e crostacei' }, typical: { group: 'moderate', satFatG: 0.5 } },
  { id: 'carne_bianca', name: { it: 'Carne bianca senza pelle' }, typical: { group: 'prefer', satFatG: 1 } },
  { id: 'latticini_magri', name: { it: 'Latte e yogurt magri' }, typical: { group: 'prefer', satFatG: 0.5 } },
  { id: 'cereali_raffinati', name: { it: 'Pane, pasta, riso raffinati' }, typical: { group: 'moderate', satFatG: 0.5 } },
  { id: 'patate', name: { it: 'Patate (non fritte)' }, typical: { group: 'moderate', satFatG: 0.1 } },
  { id: 'uova', name: { it: 'Uova' }, typical: { group: 'moderate', satFatG: 2 } },
  { id: 'carne_rossa', name: { it: 'Carne rossa magra' }, typical: { group: 'moderate', satFatG: 2 } },
  { id: 'piatto_sconosciuto', name: { it: 'Un piatto che non so descrivere' }, typical: { group: 'moderate', satFatG: 3 } },
  { id: 'pizza_focacce', name: { it: 'Pizza, focacce, torte salate' }, typical: { group: 'occasional', satFatG: 4 } },
  { id: 'salse', name: { it: 'Salse e condimenti' }, typical: { group: 'moderate', satFatG: 1 } },
  { id: 'fast_food', name: { it: 'Panini e fast food' }, typical: { group: 'occasional', satFatG: 4.5 } },
  { id: 'dolci', name: { it: 'Dolci, gelati, bibite zuccherate' }, typical: { group: 'occasional', satFatG: 3 } },
  { id: 'fritti', name: { it: 'Fritti' }, typical: { group: 'moderate', satFatG: 3, fried: true } },
  { id: 'latticini_interi', name: { it: 'Latte intero e formaggi' }, typical: { group: 'occasional', satFatG: 3 } },
  { id: 'grassi_saturi', name: { it: 'Burro, panna, strutto, olio di palma o cocco' }, typical: { group: 'occasional', satFatG: 4.5 } },
  { id: 'salumi', name: { it: 'Salumi e carni lavorate' }, typical: { group: 'occasional', satFatG: 4, processedMeat: true } },
  { id: 'snack_idrogenati', name: { it: 'Merendine e snack con grassi idrogenati' }, typical: { group: 'occasional', satFatG: 3, transFat: true } },
  { id: 'alcol', name: { it: 'Vino, birra, alcolici' }, typical: { group: 'occasional', satFatG: 0, alcohol: true } },
];
