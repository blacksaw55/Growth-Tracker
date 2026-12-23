/**
 * Pure nutrition logic: building a day's plan from templates, planned vs
 * consumed totals, meal completion and the weekly grocery list.
 * No Vue, no storage — unit-tested in `nutrition.test.ts`.
 */
import type {
  DayNutrition,
  DayNutritionSummary,
  FoodItem,
  FoodPortion,
  GroceryItem,
  GroceryWeek,
  LoggedFood,
  MealLog,
  MealSlot,
  MealTemplate,
  NutrientTotals,
  PgEstimate,
  PlannedMeal,
  WaterSummary,
  WeeklyMealPlan,
} from '@/types/nutrition'
import { percent } from '@/utils/progress'

export const round1 = (n: number): number => Math.round(n * 10) / 10

/** Food snapshot with an amount. `id` is stable per meal + position so re-pinning is deterministic. */
export function toLoggedFood(food: FoodItem, quantity: number, id: string, optional?: boolean): LoggedFood {
  return {
    id,
    foodId: food.id,
    name: food.name,
    unit: food.unit,
    per: food.per,
    kcal: food.kcal,
    proteinG: food.proteinG,
    state: food.state,
    quantity,
    ...(optional ? { optional: true } : {}),
    ...(food.userEstimate ? { userEstimate: true } : {}),
  }
}

/** PG foods you may estimate yourself (recipe and portion vary). */
export const isEstimablePgFood = (food: FoodItem): boolean => food.category === 'pg' || food.pgStaple === true

/**
 * The food database with your PG estimates applied. A field you leave empty
 * keeps the reference value (or stays "not estimated").
 */
export function applyPgEstimates(foods: readonly FoodItem[], estimates: Readonly<Record<string, PgEstimate>>): FoodItem[] {
  return foods.map((food) => {
    const estimate = estimates[food.id]
    if (!estimate || !isEstimablePgFood(food) || (estimate.kcal === null && estimate.proteinG === null)) return food
    return { ...food, kcal: estimate.kcal ?? food.kcal, proteinG: estimate.proteinG ?? food.proteinG, userEstimate: true }
  })
}

/** Approximate kcal and protein for one logged amount (`null` when the food has no estimate). */
export function itemNutrients(item: LoggedFood): { kcal: number | null; proteinG: number | null } {
  const factor = item.per > 0 ? item.quantity / item.per : 0
  return {
    kcal: item.kcal === null ? null : item.kcal * factor,
    proteinG: item.proteinG === null ? null : item.proteinG * factor,
  }
}

export function sumItems(items: readonly LoggedFood[], includeOptional = true): NutrientTotals {
  const totals: NutrientTotals = { kcal: 0, proteinG: 0, unknownItems: 0, estimatedItems: 0 }
  for (const item of items) {
    if (item.optional && !includeOptional) continue
    const n = itemNutrients(item)
    if (n.kcal === null || n.proteinG === null) totals.unknownItems += 1
    else if (item.userEstimate) totals.estimatedItems += 1
    totals.kcal += n.kcal ?? 0
    totals.proteinG += n.proteinG ?? 0
  }
  return { ...totals, kcal: Math.round(totals.kcal), proteinG: round1(totals.proteinG) }
}

const addTotals = (a: NutrientTotals, b: NutrientTotals): NutrientTotals => ({
  kcal: a.kcal + b.kcal,
  proteinG: round1(a.proteinG + b.proteinG),
  unknownItems: a.unknownItems + b.unknownItems,
  estimatedItems: a.estimatedItems + b.estimatedItems,
})

/** A new day's record: nothing eaten, no water, no notes yet. */
export function emptyDay(isWorkoutDay: boolean, meals: PlannedMeal[]): DayNutrition {
  return { isWorkoutDay, meals, logs: {}, extras: [], water: [], notes: { digestion: '', availability: '' }, mealNotes: {} }
}

export const EMPTY_TOTALS: NutrientTotals = { kcal: 0, proteinG: 0, unknownItems: 0, estimatedItems: 0 }

export interface PlanContext {
  weekday: number
  isWorkoutDay: boolean
  slots: readonly MealSlot[]
  templates: readonly MealTemplate[]
  weeklyPlan: WeeklyMealPlan
  foods: ReadonlyMap<string, FoodItem>
  eggsEnabled: boolean
  excludedFoodIds: readonly string[]
}

/** Egg templates need eggs enabled; templates with an excluded or unknown food are not usable. */
export function isTemplateAllowed(template: MealTemplate, ctx: Pick<PlanContext, 'foods' | 'eggsEnabled' | 'excludedFoodIds'>): boolean {
  if (template.requiresEggs && !ctx.eggsEnabled) return false
  return template.items.every((item) => {
    const food = ctx.foods.get(item.foodId)
    if (!food) return false
    if (food.category === 'egg' && !ctx.eggsEnabled) return false
    return !ctx.excludedFoodIds.includes(item.foodId)
  })
}

export function slotAppliesTo(slot: MealSlot, isWorkoutDay: boolean): boolean {
  return slot.days === 'all' || (slot.days === 'workout') === isWorkoutDay
}

/**
 * The template used for a slot on a weekday: the planned one when allowed,
 * otherwise the first allowed alternative for that slot (e.g. eggs turned
 * off, or a food you excluded).
 */
export function templateForSlot(slot: MealSlot, ctx: PlanContext): MealTemplate | null {
  const options = ctx.templates.filter((tpl) => tpl.slotId === slot.id)
  const plannedId = ctx.weeklyPlan[String(ctx.weekday)]?.[slot.id]
  const planned = options.find((tpl) => tpl.id === plannedId)
  if (planned && isTemplateAllowed(planned, ctx)) return planned
  return options.find((tpl) => isTemplateAllowed(tpl, ctx)) ?? null
}

export function plannedMealFrom(slot: MealSlot, template: MealTemplate, foods: ReadonlyMap<string, FoodItem>): PlannedMeal {
  return {
    slotId: slot.id,
    label: slot.label,
    time: slot.time,
    optional: slot.optional,
    pg: slot.pg,
    templateId: template.id,
    name: template.name,
    items: portionsToLogged(template.items, foods, `${slot.id}`),
    prep: template.prep,
  }
}

export function portionsToLogged(portions: readonly FoodPortion[], foods: ReadonlyMap<string, FoodItem>, idPrefix: string): LoggedFood[] {
  return portions.flatMap((portion, index) => {
    const food = foods.get(portion.foodId)
    return food ? [toLoggedFood(food, portion.quantity, `${idPrefix}-${index + 1}`, portion.optional)] : []
  })
}

/** The meals planned for one day, in time order. */
export function buildDayMeals(ctx: PlanContext): PlannedMeal[] {
  return [...ctx.slots]
    .filter((slot) => slotAppliesTo(slot, ctx.isWorkoutDay))
    .sort((a, b) => a.time.localeCompare(b.time))
    .flatMap((slot) => {
      const template = templateForSlot(slot, ctx)
      return template ? [plannedMealFrom(slot, template, ctx.foods)] : []
    })
}

/** A meal counts as touched once it has a log (ticked, skipped or edited): it is then never re-planned. */
export const isTouched = (log: MealLog | undefined): boolean => log !== undefined

/**
 * Re-syncs a pinned day with a fresh plan after a template, schedule or
 * setting change: untouched meals follow the new plan, touched meals stay
 * exactly as they were. Returns the existing array when nothing changed.
 */
export function syncDayMeals(day: DayNutrition, fresh: readonly PlannedMeal[]): PlannedMeal[] {
  const kept = day.meals.filter((meal) => isTouched(day.logs[meal.slotId]))
  const keptIds = new Set(kept.map((m) => m.slotId))
  const next = [...kept, ...fresh.filter((meal) => !keptIds.has(meal.slotId))].sort((a, b) => a.time.localeCompare(b.time))
  return JSON.stringify(next) === JSON.stringify(day.meals) ? day.meals : next
}

/** What was eaten for a meal: its logged items when done, otherwise nothing. */
export function consumedItems(meal: PlannedMeal, log: MealLog | undefined): LoggedFood[] {
  if (log?.status !== 'done') return []
  return (log.items ?? meal.items).filter((item) => !item.optional || log.items !== null)
}

export function summarizeDay(day: DayNutrition): DayNutritionSummary {
  let planned = EMPTY_TOTALS
  let consumed = EMPTY_TOTALS
  let requiredMeals = 0
  let requiredDone = 0
  let optionalDone = 0
  for (const meal of day.meals) {
    const log = day.logs[meal.slotId]
    // Optional meals and optional items (dates) are not part of the planned total.
    if (!meal.optional) planned = addTotals(planned, sumItems(meal.items, false))
    consumed = addTotals(consumed, sumItems(consumedItems(meal, log)))
    if (meal.optional) {
      if (log?.status === 'done') optionalDone += 1
    } else {
      requiredMeals += 1
      if (log?.status === 'done') requiredDone += 1
    }
  }
  consumed = addTotals(consumed, sumItems(day.extras))
  return { planned, consumed, requiredMeals, requiredDone, optionalDone, completionPercent: percent(requiredDone, requiredMeals) }
}

/** What is left to reach a target (never negative); `null` when there is no target. */
export function gapTo(target: number | null, value: number): number | null {
  return target === null ? null : Math.max(0, Math.round(target - value))
}

// ── Water ───────────────────────────────────────────────────────────────────

export const WATER_FOOD_ID = 'water'

/**
 * Water drunk as part of eaten meals and extras (e.g. the pre-workout glass).
 * It is counted here and only here, so ticking the meal and the quick-add
 * buttons never count the same water twice.
 */
export function waterFromMeals(day: DayNutrition): number {
  const items = [...day.meals.flatMap((meal) => consumedItems(meal, day.logs[meal.slotId])), ...day.extras]
  return items.filter((item) => item.foodId === WATER_FOOD_ID && item.unit === 'ml').reduce((sum, item) => sum + item.quantity, 0)
}

export function summarizeWater(day: DayNutrition | null, targetMl: number): WaterSummary {
  const loggedMl = day ? day.water.reduce((sum, entry) => sum + entry.ml, 0) : 0
  const fromMealsMl = day ? waterFromMeals(day) : 0
  const totalMl = loggedMl + fromMealsMl
  return { totalMl, loggedMl, fromMealsMl, targetMl, percent: percent(totalMl, targetMl) }
}

/** `1.25 L` / `750 ml`. */
export function formatWater(ml: number): string {
  if (ml < 1000) return `${Math.round(ml)} ml`
  return `${(ml / 1000).toFixed(2).replace(/0$/, '').replace(/\.0$/, '')} L`
}

// ── Grocery list ────────────────────────────────────────────────────────────

export interface GroceryContext extends Omit<PlanContext, 'weekday' | 'isWorkoutDay'> {
  /** Weekday → is it a gym day (decides pre-workout vs morning snack). */
  isWorkoutDay: (weekday: number) => boolean
  includeOptional: boolean
}

/** Not bought: water, and anything the PG provides in PG meals (roti, rice, dal, sabzi). */
function needsBuying(food: FoodItem, slot: MealSlot): boolean {
  if (food.id === 'water') return false
  return !(slot.pg && food.pgStaple)
}

/** Total quantity per food for one week of the meal plan, in each food's unit. */
export function weeklyGroceryQuantities(ctx: GroceryContext): Map<string, number> {
  const totals = new Map<string, number>()
  for (let weekday = 0; weekday < 7; weekday++) {
    const isWorkoutDay = ctx.isWorkoutDay(weekday)
    for (const slot of ctx.slots) {
      if (!slotAppliesTo(slot, isWorkoutDay)) continue
      if (slot.optional && !ctx.includeOptional) continue
      const template = templateForSlot(slot, { ...ctx, weekday, isWorkoutDay })
      if (!template) continue
      for (const portion of template.items) {
        if (portion.optional && !ctx.includeOptional) continue
        const food = ctx.foods.get(portion.foodId)
        if (!food || !needsBuying(food, slot)) continue
        totals.set(food.id, (totals.get(food.id) ?? 0) + portion.quantity)
      }
    }
  }
  return totals
}

/** Rounds up to a sensible shopping amount: 50 g, 0.5 L, whole pieces. */
export function shoppingQuantity(unit: FoodItem['unit'], quantity: number): number {
  if (unit === 'piece') return Math.ceil(quantity)
  if (unit === 'ml') return Math.ceil(quantity / 500) * 500
  return Math.ceil(quantity / 50) * 50
}

export function formatQuantity(unit: FoodItem['unit'], quantity: number, pieceLabel?: string): string {
  if (unit === 'piece') {
    const noun = pieceLabel?.startsWith('1 slice') ? 'slices' : pieceLabel?.startsWith('1 bowl') ? 'bowls' : 'pcs'
    return `${quantity} ${quantity === 1 ? noun.replace(/s$/, '') : noun}`
  }
  if (quantity >= 1000) return `${round1(quantity / 1000)} ${unit === 'ml' ? 'L' : 'kg'}`
  return `${Math.round(quantity)} ${unit}`
}

export function buildGroceryList(ctx: GroceryContext, week: GroceryWeek | undefined): GroceryItem[] {
  const totals = weeklyGroceryQuantities(ctx)
  const purchased = new Set(week?.purchased ?? [])
  const ids = new Set([...totals.keys(), ...Object.keys(week?.adjustments ?? {})])
  return [...ids]
    .flatMap((foodId) => {
      const food = ctx.foods.get(foodId)
      if (!food) return []
      const plannedQuantity = shoppingQuantity(food.unit, totals.get(foodId) ?? 0)
      const adjustment = week?.adjustments[foodId]
      const quantity = adjustment ?? plannedQuantity
      return [
        {
          foodId,
          name: food.name,
          unit: food.unit,
          plannedQuantity,
          quantity,
          adjusted: adjustment !== undefined,
          purchased: purchased.has(foodId),
          display: formatQuantity(food.unit, quantity, food.pieceLabel),
        },
      ]
    })
    .filter((item) => item.quantity > 0 || item.adjusted)
    .sort((a, b) => a.name.localeCompare(b.name))
}
