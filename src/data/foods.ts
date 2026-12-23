/**
 * Reusable food database: approximate nutrition per 100 g / 100 ml / piece.
 *
 * Values are rounded typical estimates from public references (USDA
 * FoodData Central, the Indian Food Composition Tables (IFCT 2017) and common
 * Indian product labels). Brands, recipes and portion sizes vary, so every
 * number shown in the app is labelled approximate.
 *
 * Raw vs cooked matters: oats, besan, poha and soya chunks are weighed DRY;
 * rice is weighed COOKED. Roti and paratha are estimated from the flour they
 * use. PG dal and sabzi have unknown recipes and portions, so they are not
 * estimated (`null`): add your own custom food if you know better.
 */
import type { FoodItem } from '@/types/nutrition'

export const NUTRITION_SOURCE_NOTE =
  'Approximate values from USDA FoodData Central, Indian Food Composition Tables (IFCT 2017) and typical product labels. Brands and recipes vary.'

export const FOODS: readonly FoodItem[] = [
  // Fruit
  { id: 'banana', name: 'Banana', unit: 'piece', per: 1, kcal: 105, proteinG: 1.3, state: 'ready', category: 'fruit', pieceLabel: '1 medium (≈ 118 g)' },
  { id: 'dates', name: 'Dates (dried)', unit: 'g', per: 100, kcal: 282, proteinG: 2.5, state: 'ready', category: 'fruit', note: '1 date ≈ 7–8 g' },

  // Dairy
  { id: 'milk', name: 'Milk, toned (≈ 3% fat)', unit: 'ml', per: 100, kcal: 60, proteinG: 3.2, state: 'ready', category: 'dairy' },
  { id: 'curd', name: 'Curd (dahi)', unit: 'g', per: 100, kcal: 61, proteinG: 3.5, state: 'ready', category: 'dairy', note: '1 katori ≈ 150 g' },
  { id: 'paneer', name: 'Paneer', unit: 'g', per: 100, kcal: 265, proteinG: 18, state: 'ready', category: 'dairy' },

  // Grains (dry weight unless cooked)
  { id: 'oats', name: 'Rolled oats (dry)', unit: 'g', per: 100, kcal: 379, proteinG: 13, state: 'raw', category: 'grain' },
  { id: 'poha', name: 'Poha / flattened rice (dry)', unit: 'g', per: 100, kcal: 346, proteinG: 6.6, state: 'raw', category: 'grain' },
  { id: 'bread', name: 'Whole-wheat bread', unit: 'piece', per: 1, kcal: 69, proteinG: 3.6, state: 'ready', category: 'grain', pieceLabel: '1 slice (≈ 28 g)' },
  {
    id: 'roti',
    name: 'Roti / chapati',
    unit: 'piece',
    per: 1,
    kcal: 100,
    proteinG: 3.9,
    state: 'cooked',
    category: 'grain',
    pieceLabel: '1 medium (≈ 30 g atta, no ghee)',
    note: 'Estimated from the flour in one roti. PG roti size varies.',
    pgStaple: true,
  },
  {
    id: 'paratha',
    name: 'Plain paratha',
    unit: 'piece',
    per: 1,
    kcal: 145,
    proteinG: 3.9,
    state: 'cooked',
    category: 'grain',
    pieceLabel: '1 medium (≈ 30 g atta + 1 tsp oil)',
    note: 'Oil used by the PG is unknown; could be higher.',
    pgStaple: true,
  },
  { id: 'rice', name: 'Rice, white (cooked)', unit: 'g', per: 100, kcal: 130, proteinG: 2.7, state: 'cooked', category: 'grain', note: '1 katori ≈ 150 g cooked', pgStaple: true },

  // Legumes
  { id: 'besan', name: 'Besan / gram flour (dry)', unit: 'g', per: 100, kcal: 387, proteinG: 22, state: 'raw', category: 'legume' },
  { id: 'sattu', name: 'Sattu (roasted gram flour)', unit: 'g', per: 100, kcal: 400, proteinG: 22, state: 'ready', category: 'legume', note: 'Ready to mix — no cooking.' },
  { id: 'roasted-chana', name: 'Roasted chana', unit: 'g', per: 100, kcal: 369, proteinG: 22, state: 'ready', category: 'legume' },
  { id: 'soya-chunks', name: 'Soya chunks (dry)', unit: 'g', per: 100, kcal: 345, proteinG: 52, state: 'raw', category: 'legume', note: 'Weigh dry; they roughly triple in weight when boiled.' },
  {
    id: 'pg-dal',
    name: 'PG dal',
    unit: 'piece',
    per: 1,
    kcal: null,
    proteinG: null,
    state: 'cooked',
    category: 'pg',
    pieceLabel: '1 bowl',
    note: 'Recipe and thickness unknown — not estimated.',
    pgStaple: true,
  },
  {
    id: 'pg-sabzi',
    name: 'PG sabzi',
    unit: 'piece',
    per: 1,
    kcal: null,
    proteinG: null,
    state: 'cooked',
    category: 'pg',
    pieceLabel: '1 bowl',
    note: 'Changes daily; oil and portion unknown — not estimated.',
    pgStaple: true,
  },

  // Nuts and fats
  { id: 'peanuts', name: 'Peanuts', unit: 'g', per: 100, kcal: 567, proteinG: 25.8, state: 'ready', category: 'nuts' },
  { id: 'peanut-butter', name: 'Peanut butter', unit: 'g', per: 100, kcal: 588, proteinG: 25, state: 'ready', category: 'nuts', note: '1 tbsp ≈ 16 g' },
  { id: 'almonds', name: 'Almonds', unit: 'g', per: 100, kcal: 579, proteinG: 21, state: 'ready', category: 'nuts', note: '10 almonds ≈ 12 g' },
  { id: 'oil', name: 'Cooking oil', unit: 'g', per: 100, kcal: 884, proteinG: 0, state: 'ready', category: 'other', note: '1 tsp ≈ 5 g' },

  // Eggs (only offered when eggs are enabled)
  { id: 'egg', name: 'Egg, whole', unit: 'piece', per: 1, kcal: 72, proteinG: 6.3, state: 'cooked', category: 'egg', pieceLabel: '1 large (≈ 50 g)' },

  { id: 'water', name: 'Water', unit: 'ml', per: 100, kcal: 0, proteinG: 0, state: 'ready', category: 'other' },
]

export const UNIT_LABEL: Record<FoodItem['unit'], string> = { g: 'g', ml: 'ml', piece: 'pc' }

export const STATE_LABEL: Record<FoodItem['state'], string> = { raw: 'raw / dry', cooked: 'cooked', ready: '' }
