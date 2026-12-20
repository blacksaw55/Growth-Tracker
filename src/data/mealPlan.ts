/**
 * Default daily meal plan — a template, not tracked data.
 * Vegetarian, eggs optional, no protein powder. ≈ 2,850 kcal and ≈ 119 g
 * protein on gym days (≈ 115 g without the pre-workout snack).
 * Targets are configurable in the diet card; full diet management is a later stage.
 */
import type { MealTemplate } from '@/types/dashboard'

const PRE_WORKOUT: MealTemplate = {
  id: 'meal-pre-workout',
  type: 'pre_workout',
  label: 'Pre-workout',
  time: '06:00',
  items: ['1 banana', '6 soaked almonds', 'Black coffee'],
  calories: 180,
  proteinG: 4,
}

const DAILY_MEALS: readonly MealTemplate[] = [
  {
    id: 'meal-breakfast',
    type: 'breakfast',
    label: 'Breakfast',
    time: '08:30',
    items: ['Oats with milk & peanut butter', '3 boiled eggs (optional — or 100 g paneer)'],
    calories: 650,
    proteinG: 30,
  },
  {
    id: 'meal-lunch',
    type: 'lunch',
    label: 'Lunch',
    time: '13:00',
    items: ['2 rotis + rice', 'Dal (1 bowl)', 'Curd & salad'],
    calories: 750,
    proteinG: 26,
  },
  {
    id: 'meal-evening-snack',
    type: 'evening_snack',
    label: 'Evening snack',
    time: '17:00',
    items: ['Roasted chana & peanuts (50 g)', 'Glass of milk'],
    calories: 400,
    proteinG: 20,
  },
  {
    id: 'meal-dinner',
    type: 'dinner',
    label: 'Dinner',
    time: '19:30',
    items: ['3 rotis', 'Paneer bhurji (100 g)', 'Mixed vegetables or soya chunks'],
    calories: 700,
    proteinG: 30,
  },
  {
    id: 'meal-before-bed',
    type: 'before_bed',
    label: 'Before bed',
    time: '22:30',
    items: ['Warm milk (250 ml)', '4 walnut halves'],
    calories: 200,
    proteinG: 9,
  },
]

/** Meals for a given day. The pre-workout snack only appears on gym days. */
export function mealsForDay(isWorkoutDay: boolean): MealTemplate[] {
  const meals = isWorkoutDay ? [PRE_WORKOUT, ...DAILY_MEALS] : [...DAILY_MEALS]
  return meals.map((meal) => ({ ...meal, items: [...meal.items] }))
}
