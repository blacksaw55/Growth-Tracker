/**
 * Nutrition module types. Field names line up with `foods`, `meal_templates`,
 * `meals` and `meal_items` in `supabase/migrations`.
 *
 * All nutrition values are approximate estimates. `null` means "not
 * estimated" (e.g. PG dal or sabzi, whose recipe and portion are unknown).
 */

/** Nutrition is given per `per` units: per 100 g, per 100 ml or per 1 piece. */
export type FoodUnit = 'g' | 'ml' | 'piece'

/** Raw = dry / uncooked weight (oats, besan, soya chunks); cooked = as eaten (rice, roti). */
export type FoodState = 'raw' | 'cooked' | 'ready'

export type FoodCategory = 'dairy' | 'grain' | 'legume' | 'nuts' | 'fruit' | 'egg' | 'pg' | 'other'

export interface FoodItem {
  id: string
  name: string
  unit: FoodUnit
  /** 100 for g / ml, 1 for pieces. */
  per: number
  /** kcal per `per` units, or null if not estimated. */
  kcal: number | null
  /** g protein per `per` units, or null if not estimated. */
  proteinG: number | null
  state: FoodState
  category: FoodCategory
  /** What one piece is, e.g. "1 medium (≈ 118 g)", "1 bowl". */
  pieceLabel?: string
  note?: string
  /** Part of the meals the PG provides (roti, rice, dal, sabzi): never on the shopping list there. */
  pgStaple?: boolean
  isCustom?: boolean
  /** Values come from your own PG portion estimate (not the reference database). */
  userEstimate?: boolean
}

/** Your own estimate for a PG food whose recipe/portion is unknown (per the food's unit, e.g. per bowl). */
export interface PgEstimate {
  kcal: number | null
  proteinG: number | null
  updatedAt: string
}

/** Morning slot is `pre_workout` on gym days and `morning_snack` on other days. */
export type MealSlotId = 'pre_workout' | 'morning_snack' | 'breakfast' | 'lunch' | 'evening_snack' | 'dinner' | 'night_snack'

export interface MealSlot {
  id: MealSlotId
  label: string
  /** `HH:mm`, editable in Settings. */
  time: string
  /** Optional meals never lower the completion percentage when skipped. */
  optional: boolean
  /** Lunch and dinner come from the PG. */
  pg: boolean
  /** Which days the slot appears on. */
  days: 'workout' | 'non-workout' | 'all'
}

/** A food and an amount in its unit, inside a meal template. */
export interface FoodPortion {
  foodId: string
  quantity: number
  /** e.g. dates before the gym. Shown but can be left out. */
  optional?: boolean
}

/** One option for a meal slot, e.g. "Besan chilla with paneer". */
export interface MealTemplate {
  id: string
  slotId: MealSlotId
  name: string
  items: FoodPortion[]
  /** Preparation with an induction and a fridge (no microwave). */
  prep: string
  requiresEggs: boolean
  isCustom: boolean
}

/** weekday ("0"–"6") → slot → template id. */
export type WeeklyMealPlan = Record<string, Partial<Record<MealSlotId, string>>>

/**
 * A food with its amount and a copy of its nutrition values at the time, so
 * later edits to the food database never change past days.
 */
export interface LoggedFood {
  id: string
  foodId: string
  name: string
  unit: FoodUnit
  per: number
  kcal: number | null
  proteinG: number | null
  state: FoodState
  quantity: number
  optional?: boolean
  /** The values were your own PG estimate when this was logged. */
  userEstimate?: boolean
}

/** A meal as planned for one date (copied from the template when the day starts). */
export interface PlannedMeal {
  slotId: MealSlotId
  label: string
  time: string
  optional: boolean
  pg: boolean
  templateId: string
  name: string
  items: LoggedFood[]
  prep: string
}

export type MealStatus = 'pending' | 'done' | 'skipped'

/** What actually happened for a planned meal. */
export interface MealLog {
  status: MealStatus
  /** What was actually eaten; `null` = exactly as planned. */
  items: LoggedFood[] | null
  updatedAt: string
}

/** One calendar day of nutrition. Created when the day is first opened. */
export interface DayNutrition {
  isWorkoutDay: boolean
  meals: PlannedMeal[]
  logs: Partial<Record<MealSlotId, MealLog>>
  /** Extra food eaten outside the plan (always counted as consumed). */
  extras: LoggedFood[]
  /** Water drunk outside meals. Water that is part of a meal (e.g. pre-workout) is counted from the meal. */
  water: WaterEntry[]
  notes: DayNotes
  /** Your note per meal, e.g. "PG dal was very watery". */
  mealNotes: Partial<Record<MealSlotId, string>>
}

/** One drink of water logged with the quick-add buttons. */
export interface WaterEntry {
  id: string
  ml: number
  /** ISO timestamp. */
  at: string
}

/** Free-text notes for a day: how digestion went and what food was (not) available. */
export interface DayNotes {
  digestion: string
  availability: string
}

/** Stage 3 shape (before water and notes). */
export type DayNutritionV1 = Omit<DayNutrition, 'water' | 'notes' | 'mealNotes'>

/** Shopping state for one week (key = Monday's ISO date). */
export interface GroceryWeek {
  purchased: string[]
  /** foodId → quantity you set by hand (in the food's unit). */
  adjustments: Record<string, number>
}

export interface NutritionState {
  slots: MealSlot[]
  templates: MealTemplate[]
  weeklyPlan: WeeklyMealPlan
  customFoods: FoodItem[]
  days: Record<string, DayNutrition>
  grocery: Record<string, GroceryWeek>
  /** Your estimates for PG foods, by food id (e.g. `pg-dal`). Applied to new and untouched meals. */
  pgEstimates: Record<string, PgEstimate>
}

/** Stage 3 shape (before water, notes and PG estimates). */
export type NutritionStateV1 = Omit<NutritionState, 'days' | 'pgEstimates'> & { days: Record<string, DayNutritionV1> }

export interface NutritionGoal {
  proteinTargetG: number
  /** Optional: maintenance calories are not established yet. */
  calorieTarget: number | null
  /** Daily water target (ml). */
  waterTargetMl: number
}

/** Approximate totals. `unknownItems` counts foods that have no estimate (not added in). */
export interface NutrientTotals {
  kcal: number
  proteinG: number
  /** Items with no estimate at all — left out of the numbers. */
  unknownItems: number
  /** Items counted with your own PG estimate (included, but rougher). */
  estimatedItems: number
}

export interface WaterSummary {
  /** Quick-add entries + water that was part of eaten meals. */
  totalMl: number
  loggedMl: number
  fromMealsMl: number
  targetMl: number
  percent: number
}

export interface DayNutritionSummary {
  planned: NutrientTotals
  consumed: NutrientTotals
  requiredMeals: number
  requiredDone: number
  optionalDone: number
  /** Required meals done ÷ required meals. Optional meals never lower it. */
  completionPercent: number
}

export interface GroceryItem {
  foodId: string
  name: string
  unit: FoodUnit
  /** Calculated from the week's meal plan, in the food's unit. */
  plannedQuantity: number
  /** Your manual adjustment, if any. */
  quantity: number
  adjusted: boolean
  purchased: boolean
  /** e.g. "≈ 2.1 L", "7 pieces". */
  display: string
}

/** One editable row in a food list (meal amounts, meal options, extras). */
export interface FoodRow {
  key: string
  /** Id of the logged item being edited (keeps its original values). */
  id?: string
  foodId: string
  quantity: number
  optional?: boolean
}
