// The shape of the food catalogue. The colour rule itself is in color.ts and is explained in docs/regola-colori.md.
// Nothing in src/catalog may import React Native or the '@/' alias: the tests run it with plain Node.

export type Color = 'green' | 'yellow' | 'orange' | 'red';

/** Column of Table 9 in the ESC/EAS 2019 guidelines. For a dish, the worst group among its main ingredients. */
export type Group = 'prefer' | 'moderate' | 'occasional';

/** Foods with a meta-analysis of controlled trials showing lower LDL. */
export type Ally = 'oats_barley' | 'legumes' | 'nuts' | 'soy' | 'sterols' | 'unsaturated_oil';

/** Catalogue text. Italian only for now; a second language is added here without touching the rest. */
export interface Text {
  it: string;
  en?: string;
}

/** Everything the colour rule looks at, for one usual portion. */
export interface Traits {
  group: Group;
  /** Grams of saturated fat in the portion, from food composition tables. */
  satFatG: number;
  ally?: Ally;
  /** Industrial trans fats (partially hydrogenated fats). */
  transFat?: boolean;
  processedMeat?: boolean;
  fried?: boolean;
  /** Alcohol can be logged but gets no colour and stays out of the score. */
  alcohol?: boolean;
}

/** A food or common dish. Numbers are per 100 g, as in the composition tables; traitsOf() in color.ts turns them into the portion. */
export interface Food extends Omit<Traits, 'satFatG'> {
  id: string;
  name: Text;
  family: string;
  /** The usual portion in words, e.g. "una spolverata (10 g)". */
  portion: Text;
  portionG: number;
  satFatPer100: number;
  /** Used for the "why" line and the plan, never for the colour. */
  fiberPer100: number;
  /** What it is made from, to tell which diets can eat it. 'dairy_egg' is anything a vegetarian eats and a vegan does not: milk, egg, honey. */
  origin: 'plant' | 'dairy_egg' | 'fish' | 'meat';
  /** What the customer may have asked to avoid. From the usual recipe: packaged foods vary, the label always wins. */
  contains: Avoid[];
  /** Where the numbers come from (scripts/build-foods.py). 'CREA+USDA': CREA total fat times the saturated share of the USDA food. 'USDA': not in CREA. */
  dataFrom: 'CREA' | 'CREA+USDA' | 'USDA';
  creaCode?: string;
  usdaFdcId?: number;
  /** Id of a better alternative, when there is one. */
  better?: string;
}

/** What the customer picks when a food is not in the catalogue. Coloured by the same rule, with a typical portion. */
export interface Family {
  id: string;
  name: Text;
  typical: Traits;
}

/** Things a customer can ask the plan to leave out. 'milk' is any dairy, 'gluten' includes oats. */
export type Avoid = 'gluten' | 'milk' | 'egg' | 'nuts' | 'fish' | 'soy' | 'pork';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Diet = 'omnivore' | 'pescatarian' | 'vegetarian' | 'vegan';

/** A meal the weekly plan can pick. Its colour and its diets come from the ingredients (meal.ts), never from the meal itself. */
export interface Meal {
  id: string;
  name: Text;
  type: MealType;
  ingredients: { food: string; grams: number }[];
  /** The whole dish is fried. */
  fried?: boolean;
  minutes: number;
  /** Months (1-12) when the meal is in season in Italy. */
  months: number[];
  /** What this meal does for the heart, said by the mascot after logging it. */
  heart: Text;
}

export interface Source {
  id: string;
  title: string;
  year: number;
  url: string;
}
