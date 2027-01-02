/**
 * Default diet: affordable, vegetarian (eggs optional), no protein powder.
 * Built around a PG that provides lunch and dinner, plus an induction and a
 * fridge (no microwave). Everything here is a template — editable, and
 * copied into each day when the day starts so later edits never change
 * past days.
 */
import type { MealSlot, MealTemplate, WeeklyMealPlan } from '@/types/nutrition'

export function createDefaultSlots(): MealSlot[] {
  return [
    { id: 'pre_workout', label: 'Pre-workout', time: '06:10', optional: false, pg: false, days: 'workout' },
    { id: 'morning_snack', label: 'Morning snack', time: '06:30', optional: true, pg: false, days: 'non-workout' },
    { id: 'breakfast', label: 'Breakfast', time: '08:45', optional: false, pg: false, days: 'all' },
    { id: 'lunch', label: 'PG lunch', time: '13:00', optional: false, pg: true, days: 'all' },
    { id: 'evening_snack', label: 'Evening snack', time: '17:00', optional: false, pg: false, days: 'all' },
    { id: 'dinner', label: 'PG dinner', time: '19:30', optional: false, pg: true, days: 'all' },
    { id: 'night_snack', label: 'Night snack', time: '21:45', optional: true, pg: false, days: 'all' },
  ]
}

/** Default times that changed (pre-workout was at wake-up time, too close to leaving for the gym). */
const RETIMED: Partial<Record<MealSlot['id'], { from: string; to: string }>> = {
  pre_workout: { from: '06:00', to: '06:10' },
  breakfast: { from: '08:30', to: '08:45' },
}

/** Moves meals still at an old default time to the new one; times you chose stay. */
export function retimeOldDefaults(slots: readonly MealSlot[]): MealSlot[] {
  return slots.map((slot) => {
    const change = RETIMED[slot.id]
    return change && slot.time === change.from ? { ...slot, time: change.to } : slot
  })
}

const t = (
  id: string,
  slotId: MealTemplate['slotId'],
  name: string,
  items: MealTemplate['items'],
  prep: string,
  requiresEggs = false,
): MealTemplate => ({ id, slotId, name, items, prep, requiresEggs, isCustom: false })

export function createDefaultMealTemplates(): MealTemplate[] {
  return [
    // 6:10 AM, gym days
    t(
      'pw-banana',
      'pre_workout',
      'Banana & water',
      [
        { foodId: 'banana', quantity: 1 },
        { foodId: 'water', quantity: 400 },
        { foodId: 'dates', quantity: 15, optional: true },
      ],
      'Eat 20–30 minutes before leaving. Sip the water on the way. Dates (about 2) are optional for extra energy.',
    ),
    // 6:30 AM, other days (optional)
    t('ms-banana-almonds', 'morning_snack', 'Banana & almonds', [{ foodId: 'banana', quantity: 1 }, { foodId: 'almonds', quantity: 12 }], 'Soak the almonds overnight in the fridge if you like.'),
    t('ms-milk', 'morning_snack', 'Glass of milk', [{ foodId: 'milk', quantity: 200 }], 'Warm it on the induction or drink it cold.'),

    // 8:45 AM
    t(
      'bf-besan-chilla',
      'breakfast',
      'Besan chilla with paneer + milk',
      [
        { foodId: 'besan', quantity: 60 },
        { foodId: 'paneer', quantity: 50 },
        { foodId: 'oil', quantity: 5 },
        { foodId: 'milk', quantity: 250 },
      ],
      'Whisk besan with water, salt, chopped onion and tomato. Cook 2 chillas on a tawa on the induction with 1 tsp oil, crumble the paneer on top. About 15 min.',
    ),
    t(
      'bf-oats',
      'breakfast',
      'Oats with milk, banana & peanut butter',
      [
        { foodId: 'oats', quantity: 60 },
        { foodId: 'milk', quantity: 300 },
        { foodId: 'banana', quantity: 1 },
        { foodId: 'peanut-butter', quantity: 16 },
      ],
      'Simmer the oats in the milk for 4–5 min on the induction, stirring. Top with sliced banana and 1 tbsp peanut butter.',
    ),
    t(
      'bf-paneer-bhurji',
      'breakfast',
      'Paneer bhurji with roti',
      [
        { foodId: 'paneer', quantity: 100 },
        { foodId: 'oil', quantity: 5 },
        { foodId: 'roti', quantity: 2 },
      ],
      'Sauté onion, tomato and spices in 1 tsp oil, add crumbled paneer for 3–4 min. Use rotis kept from last night’s dinner (fridge) or bread.',
    ),
    t(
      'bf-poha',
      'breakfast',
      'Poha with peanuts + curd',
      [
        { foodId: 'poha', quantity: 60 },
        { foodId: 'peanuts', quantity: 20 },
        { foodId: 'oil', quantity: 5 },
        { foodId: 'curd', quantity: 150 },
      ],
      'Rinse the poha, temper mustard seeds, onion and peanuts in 1 tsp oil, add poha with turmeric and salt for 3–4 min. Curd on the side.',
    ),
    t(
      'bf-eggs',
      'breakfast',
      'Boiled eggs, toast & milk',
      [
        { foodId: 'egg', quantity: 3 },
        { foodId: 'bread', quantity: 2 },
        { foodId: 'milk', quantity: 250 },
      ],
      'Boil eggs for 10 min in a pan on the induction. Boiled eggs keep 2 days in the fridge.',
      true,
    ),

    // 1:00 PM, PG
    t(
      'lu-pg-curd',
      'lunch',
      'PG roti & sabzi + curd',
      [
        { foodId: 'roti', quantity: 3 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'curd', quantity: 200 },
      ],
      'Eat what the PG serves (roti or paratha, sabzi). Add a bowl of curd from your fridge for protein.',
    ),
    t(
      'lu-pg-chana',
      'lunch',
      'PG roti & sabzi + roasted chana',
      [
        { foodId: 'roti', quantity: 3 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'roasted-chana', quantity: 40 },
      ],
      'Eat what the PG serves. Keep a box of roasted chana at the office as the protein side.',
    ),
    t(
      'lu-pg-paratha',
      'lunch',
      'PG paratha & sabzi + curd',
      [
        { foodId: 'paratha', quantity: 2 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'curd', quantity: 200 },
      ],
      'When the PG serves paratha. Curd on the side.',
    ),

    // 5:00 PM
    t('es-sattu', 'evening_snack', 'Sattu drink', [{ foodId: 'sattu', quantity: 50 }, { foodId: 'water', quantity: 300 }], 'Stir sattu into cold water with lemon, salt and roasted jeera. No cooking.'),
    t('es-chana', 'evening_snack', 'Roasted chana', [{ foodId: 'roasted-chana', quantity: 50 }], 'Ready to eat. Add chopped onion and lemon if you like.'),
    t('es-banana-peanuts', 'evening_snack', 'Banana & peanuts', [{ foodId: 'banana', quantity: 1 }, { foodId: 'peanuts', quantity: 30 }], 'Roast peanuts in a dry pan for 5 min on the induction, or buy roasted.'),
    t('es-pb-sandwich', 'evening_snack', 'Peanut butter sandwich', [{ foodId: 'bread', quantity: 2 }, { foodId: 'peanut-butter', quantity: 32 }], '2 slices with 2 tbsp peanut butter.'),
    t('es-milk', 'evening_snack', 'Glass of milk + banana', [{ foodId: 'milk', quantity: 300 }, { foodId: 'banana', quantity: 1 }], 'Cold or warmed on the induction.'),

    // 7:30 PM, PG
    t(
      'di-pg-paneer',
      'dinner',
      'PG dal, roti, rice & sabzi + paneer',
      [
        { foodId: 'pg-dal', quantity: 1 },
        { foodId: 'roti', quantity: 3 },
        { foodId: 'rice', quantity: 150 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'paneer', quantity: 75 },
      ],
      'PG dinner. Add paneer: cube it and pan-fry 2 min on the induction with salt and pepper, or add it to the sabzi.',
    ),
    t(
      'di-pg-soya',
      'dinner',
      'PG dal, roti, rice & sabzi + soya',
      [
        { foodId: 'pg-dal', quantity: 1 },
        { foodId: 'roti', quantity: 3 },
        { foodId: 'rice', quantity: 150 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'soya-chunks', quantity: 30 },
      ],
      'Boil soya chunks (weighed dry) for 8–10 min on the induction, squeeze out the water, and mix into the dal or sabzi.',
    ),
    t(
      'di-pg-curd',
      'dinner',
      'PG dal, roti, rice & sabzi + curd',
      [
        { foodId: 'pg-dal', quantity: 1 },
        { foodId: 'roti', quantity: 3 },
        { foodId: 'rice', quantity: 150 },
        { foodId: 'pg-sabzi', quantity: 1 },
        { foodId: 'curd', quantity: 200 },
      ],
      'PG dinner with a bowl of curd.',
    ),

    // 9:45 PM (optional)
    t('ns-milk-almonds', 'night_snack', 'Milk & almonds', [{ foodId: 'milk', quantity: 250 }, { foodId: 'almonds', quantity: 15 }], 'Warm the milk on the induction.'),
    t('ns-milk-peanuts', 'night_snack', 'Milk & peanuts', [{ foodId: 'milk', quantity: 250 }, { foodId: 'peanuts', quantity: 20 }], 'Warm the milk on the induction.'),
  ]
}

/** Seven-day rotation. Keys are JS weekdays ("0" = Sunday). */
export function createDefaultWeeklyPlan(): WeeklyMealPlan {
  const day = (breakfast: string, lunch: string, snack: string, dinner: string) => ({
    pre_workout: 'pw-banana',
    morning_snack: 'ms-banana-almonds',
    breakfast,
    lunch,
    evening_snack: snack,
    dinner,
    night_snack: 'ns-milk-almonds',
  })
  return {
    '1': day('bf-besan-chilla', 'lu-pg-curd', 'es-sattu', 'di-pg-paneer'),
    '2': day('bf-oats', 'lu-pg-chana', 'es-banana-peanuts', 'di-pg-soya'),
    '3': day('bf-paneer-bhurji', 'lu-pg-curd', 'es-chana', 'di-pg-curd'),
    '4': day('bf-poha', 'lu-pg-paratha', 'es-sattu', 'di-pg-paneer'),
    '5': day('bf-besan-chilla', 'lu-pg-chana', 'es-pb-sandwich', 'di-pg-soya'),
    '6': day('bf-oats', 'lu-pg-curd', 'es-sattu', 'di-pg-paneer'),
    '0': { ...day('bf-paneer-bhurji', 'lu-pg-curd', 'es-milk', 'di-pg-curd'), night_snack: 'ns-milk-peanuts' },
  }
}
