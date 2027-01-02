import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import { FOODS } from '@/data/foods'
import { createDefaultMealTemplates, createDefaultSlots, createDefaultWeeklyPlan, retimeOldDefaults } from '@/data/mealPlan'
import {
  applyPgEstimates,
  buildDayMeals,
  buildGroceryList,
  consumedItems,
  emptyDay,
  isEstimablePgFood,
  isTemplateAllowed,
  summarizeWater,
  WATER_FOOD_ID,
  plannedMealFrom,
  portionsToLogged,
  summarizeDay,
  syncDayMeals,
  toLoggedFood,
  type PlanContext,
} from '@/services/nutrition'
import {
  createSyncedAutosave,
  describeStorageError,
  deviceStorage,
  KEY_PREFIX,
  mergeNutritionState,
  nutritionRepository,
  storageNamespace,
  type StoredEntry,
} from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import type {
  DayNotes,
  DayNutrition,
  DayNutritionSummary,
  FoodItem,
  FoodPortion,
  LoggedFood,
  MealSlotId,
  MealStatus,
  MealTemplate,
  NutritionState,
  PlannedMeal,
  WaterSummary,
} from '@/types/nutrition'
import { addDays, addDaysISO, isTime, parseISODate, startOfWeek, toISODate, weekDates, weekdayOf } from '@/utils/date'
import { createId } from '@/utils/id'
import { percent } from '@/utils/progress'
import { useFitnessStore } from './fitness'
import { usePreferencesStore } from './preferences'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

export const FOOD_LIMITS = {
  name: 60,
  quantity: { min: 0, max: 5000 },
  kcalPer: { min: 0, max: 900 },
  proteinPer: { min: 0, max: 100 },
  itemsPerMeal: 12,
  templatesPerSlot: 12,
  waterEntryMl: { min: 10, max: 2000 },
  waterEntriesPerDay: 60,
  note: 1000,
  /** Days back you can still add or edit notes (e.g. digestion the next morning). */
  noteEditDays: 7,
} as const


const DAY_HISTORY_DAYS = 400
const GROCERY_HISTORY_WEEKS = 12

export function createInitialState(): NutritionState {
  return {
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    customFoods: [],
    days: {},
    grocery: {},
    pgEstimates: {},
  }
}

const fail = (error: string): ActionResult => ({ ok: false, error })
const nowIso = () => new Date().toISOString()

export interface TodayMeal extends PlannedMeal {
  status: MealStatus
  /** What counts as eaten (empty unless done). */
  consumed: LoggedFood[]
  /** The items shown: your edited portions, or the plan. */
  items: LoggedFood[]
  edited: boolean
  /** Other allowed options for this slot. */
  alternatives: Pick<MealTemplate, 'id' | 'name'>[]
}

/**
 * Meals and nutrition: the 7-day meal plan, the food database, each day's
 * planned vs eaten food, and the weekly grocery list. Persisted through
 * `nutritionRepository`. The single source of truth for meal completion.
 */
export const useNutritionStore = defineStore('nutrition', () => {
  useNow()
  const preferences = usePreferencesStore()
  const fitness = useFitnessStore()

  const state = ref<NutritionState>(createInitialState())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<NutritionState> | null = null
    try {
      loaded = await nutritionRepository.loadEntry()
      state.value = loaded ? structuredClone(loaded.value) : createInitialState()
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    const autosave = createSyncedAutosave({
      repository: nutritionRepository,
      loaded,
      snapshot: () => state.value,
      apply: (merged) => (state.value = merged),
      merge: mergeNutritionState,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(state, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<NutritionState>('nutrition', {
          getState: () => state.value,
          applyState: (next) => (state.value = structuredClone(next)),
          hasLocalCopy: loaded !== null,
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }
    pruneHistory()

    if (status.value === 'ready') {
      autosave.schedule()
      cloud?.pushSoon()
    }
    moveOldDefaultTimes(cloud !== null)
    // Today's plan is pinned when the day starts and follows template,
    // schedule and preference changes for meals you haven't touched yet.
    // A new date gets a new record; earlier days are never rewritten.
    watch(() => [todayISO.value, JSON.stringify(freshPlanFor(todayISO.value))], syncToday, { immediate: true })
  }

  /** Once per copy of the data, so a time you set back afterwards stays. */
  function moveOldDefaultTimes(synced: boolean): void {
    if (status.value !== 'ready') return
    const doneKey = `${KEY_PREFIX}${storageNamespace()}meal-times-moved`
    if (deviceStorage().getItem(doneKey) !== null) return
    const move = () => {
      const moved = retimeOldDefaults(state.value.slots)
      if (moved.some((slot, i) => slot !== state.value.slots[i])) state.value.slots = moved
      try {
        deviceStorage().setItem(doneKey, '1')
      } catch {
        // Checked again next time.
      }
    }
    if (!synced) return move()
    // An account: first read the server, so a time changed on another device is never overwritten.
    const sync = useSyncStore()
    const stop = watch(
      () => sync.statuses.nutrition?.pulled,
      (pulled) => {
        if (!pulled) return
        move()
        queueMicrotask(() => stop())
      },
      { immediate: true },
    )
  }

  function pruneHistory(): void {
    const cutoff = addDaysISO(todayISO.value, -DAY_HISTORY_DAYS)
    for (const date of Object.keys(state.value.days)) if (date < cutoff) delete state.value.days[date]
    const groceryCutoff = addDaysISO(todayISO.value, -7 * GROCERY_HISTORY_WEEKS)
    for (const week of Object.keys(state.value.grocery)) if (week < groceryCutoff) delete state.value.grocery[week]
  }

  // ── Foods ──────────────────────────────────────────────────────────────
  /** Reference foods + yours, with your PG estimates applied. */
  const foods = computed<FoodItem[]>(() => applyPgEstimates([...FOODS, ...state.value.customFoods], state.value.pgEstimates))
  const foodById = computed(() => new Map(foods.value.map((f) => [f.id, f])))
  /** Foods you can pick (eggs only when enabled). */
  const availableFoods = computed(() => foods.value.filter((f) => f.category !== 'egg' || preferences.eggsEnabled))
  /** Foods for "Extra food": water is logged with the water tracker instead, so it is never counted twice. */
  const extraFoods = computed(() => availableFoods.value.filter((f) => f.id !== WATER_FOOD_ID))

  function validateFood(input: Pick<FoodItem, 'name' | 'unit' | 'kcal' | 'proteinG' | 'state'>): string | null {
    const name = input.name.trim()
    if (!name) return 'Give the food a name.'
    if (name.length > FOOD_LIMITS.name) return `Keep the name under ${FOOD_LIMITS.name} characters.`
    const per = input.unit === 'piece' ? 'per piece' : `per 100 ${input.unit}`
    const { kcalPer, proteinPer } = FOOD_LIMITS
    if (input.kcal !== null && (!Number.isFinite(input.kcal) || input.kcal < 0 || input.kcal > kcalPer.max)) return `Calories must be 0–${kcalPer.max} ${per}, or empty if unknown.`
    if (input.proteinG !== null && (!Number.isFinite(input.proteinG) || input.proteinG < 0 || input.proteinG > proteinPer.max)) {
      return `Protein must be 0–${proteinPer.max} g ${per}, or empty if unknown.`
    }
    if (input.unit !== 'piece' && input.proteinG !== null && input.proteinG > 100) return 'Protein cannot exceed 100 g per 100 g.'
    return null
  }

  function addCustomFood(input: Pick<FoodItem, 'name' | 'unit' | 'kcal' | 'proteinG' | 'state'> & { pieceLabel?: string }): ActionResult & { id?: string } {
    const error = validateFood(input)
    if (error) return fail(error)
    const id = createId('food')
    state.value.customFoods.push({
      id,
      name: input.name.trim(),
      unit: input.unit,
      per: input.unit === 'piece' ? 1 : 100,
      kcal: input.kcal,
      proteinG: input.proteinG,
      state: input.state,
      category: 'other',
      isCustom: true,
      ...(input.unit === 'piece' && input.pieceLabel?.trim() ? { pieceLabel: input.pieceLabel.trim().slice(0, 40) } : {}),
    })
    return { ok: true, id }
  }

  function updateCustomFood(id: string, input: Pick<FoodItem, 'name' | 'unit' | 'kcal' | 'proteinG' | 'state'> & { pieceLabel?: string }): ActionResult {
    const food = state.value.customFoods.find((f) => f.id === id)
    if (!food) return fail('Only foods you added can be edited.')
    const error = validateFood(input)
    if (error) return fail(error)
    // Past days keep the values they were logged with (each logged item has its own copy).
    Object.assign(food, {
      name: input.name.trim(),
      unit: input.unit,
      per: input.unit === 'piece' ? 1 : 100,
      kcal: input.kcal,
      proteinG: input.proteinG,
      state: input.state,
    })
    if (input.unit === 'piece' && input.pieceLabel?.trim()) food.pieceLabel = input.pieceLabel.trim().slice(0, 40)
    else delete food.pieceLabel
    return { ok: true }
  }

  const isFoodUsed = (id: string) => state.value.templates.some((t) => t.items.some((i) => i.foodId === id))

  function deleteCustomFood(id: string): ActionResult {
    if (isFoodUsed(id)) return fail('This food is used in a meal option. Remove it there first.')
    state.value.customFoods = state.value.customFoods.filter((f) => f.id !== id)
    return { ok: true }
  }

  // ── Plan ───────────────────────────────────────────────────────────────
  const slots = computed(() => [...state.value.slots].sort((a, b) => a.time.localeCompare(b.time)))
  const templates = computed(() => state.value.templates)
  const weeklyPlan = computed(() => state.value.weeklyPlan)

  function planContext(date: string): PlanContext {
    return {
      weekday: weekdayOf(date),
      isWorkoutDay: fitness.isWorkoutDay(date),
      slots: state.value.slots,
      templates: state.value.templates,
      weeklyPlan: state.value.weeklyPlan,
      foods: foodById.value,
      eggsEnabled: preferences.eggsEnabled,
      excludedFoodIds: preferences.excludedFoodIds,
    }
  }

  const freshPlanFor = (date: string): PlannedMeal[] => buildDayMeals(planContext(date))

  function syncToday(): void {
    if (status.value !== 'ready') return
    const date = todayISO.value
    const fresh = freshPlanFor(date)
    const day = state.value.days[date]
    const isWorkoutDay = fitness.isWorkoutDay(date)
    if (!day) {
      state.value.days[date] = emptyDay(isWorkoutDay, fresh)
      return
    }
    const meals = syncDayMeals(day, fresh)
    if (meals !== day.meals) day.meals = meals
    if (day.isWorkoutDay !== isWorkoutDay) day.isWorkoutDay = isWorkoutDay
  }

  function allowedOptions(slotId: MealSlotId) {
    const ctx = { foods: foodById.value, eggsEnabled: preferences.eggsEnabled, excludedFoodIds: preferences.excludedFoodIds }
    return state.value.templates.filter((t) => t.slotId === slotId && isTemplateAllowed(t, ctx))
  }

  function setWeeklyPlan(weekday: number, slotId: MealSlotId, templateId: string): ActionResult {
    const template = state.value.templates.find((t) => t.id === templateId && t.slotId === slotId)
    if (!template) return fail('Choose an option for this meal.')
    const key = String(weekday)
    state.value.weeklyPlan[key] = { ...(state.value.weeklyPlan[key] ?? {}), [slotId]: templateId }
    return { ok: true }
  }

  function setSlotTime(slotId: MealSlotId, time: string): ActionResult {
    if (!isTime(time)) return fail('Enter a valid time.')
    const slot = state.value.slots.find((s) => s.id === slotId)
    if (!slot) return fail('Unknown meal.')
    slot.time = time
    // Untouched meals today pick up the new time through syncToday.
    return { ok: true }
  }

  function validatePortions(items: readonly FoodPortion[]): string | null {
    if (!items.length) return 'Add at least one food.'
    if (items.length > FOOD_LIMITS.itemsPerMeal) return `Up to ${FOOD_LIMITS.itemsPerMeal} foods per meal.`
    for (const item of items) {
      if (!foodById.value.has(item.foodId)) return 'Choose a food for every row.'
      if (!Number.isFinite(item.quantity) || item.quantity <= 0 || item.quantity > FOOD_LIMITS.quantity.max) return 'Enter an amount above 0 for every food.'
    }
    return null
  }

  /** Saves a meal option. Changes apply from today for meals you haven't ticked; past days keep their copy. */
  function saveTemplate(input: { id?: string; slotId: MealSlotId; name: string; items: FoodPortion[]; prep: string }): ActionResult {
    const name = input.name.trim()
    if (!name) return fail('Give the meal option a name.')
    const error = validatePortions(input.items)
    if (error) return fail(error)
    const items = input.items.map((i) => ({ foodId: i.foodId, quantity: Math.round(i.quantity * 10) / 10, ...(i.optional ? { optional: true } : {}) }))
    const requiresEggs = items.some((i) => foodById.value.get(i.foodId)?.category === 'egg')
    if (input.id) {
      const template = state.value.templates.find((t) => t.id === input.id)
      if (!template) return fail('Meal option not found.')
      Object.assign(template, { name: name.slice(0, 80), items, prep: input.prep.trim().slice(0, 500), requiresEggs })
      return { ok: true }
    }
    if (state.value.templates.filter((t) => t.slotId === input.slotId).length >= FOOD_LIMITS.templatesPerSlot) {
      return fail(`Up to ${FOOD_LIMITS.templatesPerSlot} options per meal.`)
    }
    state.value.templates.push({ id: createId('meal'), slotId: input.slotId, name: name.slice(0, 80), items, prep: input.prep.trim().slice(0, 500), requiresEggs, isCustom: true })
    return { ok: true }
  }

  function deleteTemplate(id: string): ActionResult {
    const template = state.value.templates.find((t) => t.id === id)
    if (!template) return fail('Meal option not found.')
    if (state.value.templates.filter((t) => t.slotId === template.slotId).length <= 1) return fail('Keep at least one option for each meal.')
    state.value.templates = state.value.templates.filter((t) => t.id !== id)
    // Days that used it fall back to the first allowed option.
    for (const plan of Object.values(state.value.weeklyPlan)) if (plan[template.slotId] === id) delete plan[template.slotId]
    return { ok: true }
  }

  // ── Today ──────────────────────────────────────────────────────────────
  const today = computed<DayNutrition | null>(() => state.value.days[todayISO.value] ?? null)
  const dayFor = (date: string): DayNutrition | null => state.value.days[date] ?? null

  const todayMeals = computed<TodayMeal[]>(() => {
    const day = today.value
    if (!day) return []
    return day.meals.map((meal) => {
      const log = day.logs[meal.slotId]
      return {
        ...meal,
        status: log?.status ?? 'pending',
        consumed: consumedItems(meal, log),
        items: log?.items ?? meal.items,
        edited: !!log?.items,
        alternatives: allowedOptions(meal.slotId)
          .filter((t) => t.id !== meal.templateId)
          .map((t) => ({ id: t.id, name: t.name })),
      }
    })
  })

  function todayDay(): DayNutrition | null {
    syncToday()
    return state.value.days[todayISO.value] ?? null
  }

  function logFor(day: DayNutrition, slotId: MealSlotId) {
    return day.logs[slotId] ?? { status: 'pending' as MealStatus, items: null, updatedAt: nowIso() }
  }

  /** Done / pending, or skipped (optional meals only). */
  function setMealStatus(slotId: MealSlotId, next: MealStatus): ActionResult {
    const day = todayDay()
    const meal = day?.meals.find((m) => m.slotId === slotId)
    if (!day || !meal) return fail('This meal isn’t planned today.')
    if (next === 'skipped' && !meal.optional) return fail('Only optional meals can be skipped. Edit the portions if you ate less.')
    const log = logFor(day, slotId)
    // Untouched pending meals have no log, so they keep following the plan.
    if (next === 'pending' && !log.items) delete day.logs[slotId]
    else day.logs[slotId] = { ...log, status: next, updatedAt: nowIso() }
    return { ok: true }
  }

  const setMealCompleted = (slotId: MealSlotId, done: boolean) => setMealStatus(slotId, done ? 'done' : 'pending')

  /** Records what you actually ate for a meal (portions, swapped or added foods). */
  function setMealItems(slotId: MealSlotId, items: readonly { foodId: string; quantity: number; id?: string }[]): ActionResult {
    const day = todayDay()
    const meal = day?.meals.find((m) => m.slotId === slotId)
    if (!day || !meal) return fail('This meal isn’t planned today.')
    const error = validatePortions(items)
    if (error) return fail(error)
    const previous = new Map((day.logs[slotId]?.items ?? meal.items).map((i) => [i.id, i]))
    const logged = items.map((item): LoggedFood => {
      const quantity = Math.round(item.quantity * 10) / 10
      const old = item.id ? previous.get(item.id) : undefined
      // Keep the original snapshot when the food is unchanged, so its values stay as logged.
      // `optional` is dropped: whatever is in an edited list was eaten.
      if (old && old.foodId === item.foodId) {
        const { optional: _optional, ...rest } = old
        void _optional
        return { ...rest, quantity }
      }
      return toLoggedFood(foodById.value.get(item.foodId) as FoodItem, quantity, createId('item'))
    })
    day.logs[slotId] = { ...logFor(day, slotId), items: logged, updatedAt: nowIso() }
    return { ok: true }
  }

  /** Back to the planned portions (status kept). */
  function resetMealItems(slotId: MealSlotId): void {
    const day = state.value.days[todayISO.value]
    const log = day?.logs[slotId]
    if (!day || !log) return
    if (log.status === 'pending') delete day.logs[slotId]
    else day.logs[slotId] = { ...log, items: null, updatedAt: nowIso() }
  }

  /** Swaps today's meal for another option ("change food items"); your log for it is reset. */
  function swapMeal(slotId: MealSlotId, templateId: string): ActionResult {
    const day = todayDay()
    const index = day?.meals.findIndex((m) => m.slotId === slotId) ?? -1
    const slot = state.value.slots.find((s) => s.id === slotId)
    const template = allowedOptions(slotId).find((t) => t.id === templateId)
    if (!day || index === -1 || !slot || !template) return fail('That option isn’t available.')
    day.meals[index] = { ...plannedMealFrom(slot, template, foodById.value), time: day.meals[index]?.time ?? slot.time }
    const status = day.logs[slotId]?.status ?? 'pending'
    // Logged (even as pending) so the swap sticks and isn't re-planned.
    day.logs[slotId] = { status, items: null, updatedAt: nowIso() }
    return { ok: true }
  }

  function addExtra(foodId: string, quantity: number): ActionResult {
    const day = todayDay()
    const food = foodById.value.get(foodId)
    if (foodId === WATER_FOOD_ID) return fail('Log water with the water tracker, so it is counted once.')
    if (!day || !food) return fail('Choose a food.')
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > FOOD_LIMITS.quantity.max) return fail('Enter an amount above 0.')
    if (day.extras.length >= 20) return fail('Up to 20 extra foods per day.')
    day.extras.push(toLoggedFood(food, Math.round(quantity * 10) / 10, createId('extra')))
    return { ok: true }
  }

  function removeExtra(id: string): void {
    const day = state.value.days[todayISO.value]
    if (day) day.extras = day.extras.filter((e) => e.id !== id)
  }

  // ── PG estimates ───────────────────────────────────────────────────────
  /** PG foods you can estimate, with the reference value and your estimate. */
  const pgFoods = computed(() =>
    [...FOODS, ...state.value.customFoods]
      .filter(isEstimablePgFood)
      // Foods with no reference value (dal, sabzi) first: those are the ones worth estimating.
      .sort((a, b) => Number(a.kcal !== null) - Number(b.kcal !== null))
      .map((reference) => ({ reference, estimate: state.value.pgEstimates[reference.id] ?? null })),
  )

  /**
   * Saves (or clears, with both values `null`) your estimate for a PG food
   * per portion. New and untouched meals use it from now on; today's ticked
   * meals and extras with that food are updated too. Earlier days keep the
   * values they were logged with.
   */
  function setPgEstimate(foodId: string, input: { kcal: number | null; proteinG: number | null }): ActionResult {
    const reference = [...FOODS, ...state.value.customFoods].find((f) => f.id === foodId)
    if (!reference || !isEstimablePgFood(reference)) return fail('Only PG foods can be estimated.')
    const { kcalPer, proteinPer } = FOOD_LIMITS
    if (input.kcal !== null && (!Number.isFinite(input.kcal) || input.kcal < 0 || input.kcal > kcalPer.max)) return fail(`Calories must be 0–${kcalPer.max} per portion, or empty.`)
    if (input.proteinG !== null && (!Number.isFinite(input.proteinG) || input.proteinG < 0 || input.proteinG > proteinPer.max)) return fail(`Protein must be 0–${proteinPer.max} g per portion, or empty.`)
    if (input.kcal === null && input.proteinG === null) delete state.value.pgEstimates[foodId]
    else state.value.pgEstimates[foodId] = { kcal: input.kcal === null ? null : Math.round(input.kcal), proteinG: input.proteinG === null ? null : Math.round(input.proteinG * 10) / 10, updatedAt: nowIso() }
    refreshTodayValues(foodId)
    return { ok: true }
  }

  /** Today's snapshots of one food take its current values (past days are left as logged). */
  function refreshTodayValues(foodId: string): void {
    const day = state.value.days[todayISO.value]
    const food = foodById.value.get(foodId)
    if (!day || !food) return
    const refresh = (item: LoggedFood): LoggedFood => {
      if (item.foodId !== foodId) return item
      const { userEstimate: _flag, ...rest } = item
      void _flag
      return { ...rest, kcal: food.kcal, proteinG: food.proteinG, ...(food.userEstimate ? { userEstimate: true } : {}) }
    }
    day.meals = day.meals.map((meal) => ({ ...meal, items: meal.items.map(refresh) }))
    for (const log of Object.values(day.logs)) if (log?.items) log.items = log.items.map(refresh)
    day.extras = day.extras.map(refresh)
  }

  // ── Water ──────────────────────────────────────────────────────────────
  const waterToday = computed<WaterSummary>(() => summarizeWater(today.value, preferences.nutritionGoal.waterTargetMl))
  const waterFor = (date: string): WaterSummary => summarizeWater(state.value.days[date] ?? null, preferences.goalsOn(date).goals.waterTargetMl)

  function validWaterMl(ml: number): string | null {
    const { min, max } = FOOD_LIMITS.waterEntryMl
    return Number.isFinite(ml) && ml >= min && ml <= max ? null : `Enter ${min}–${max} ml.`
  }

  function addWater(ml: number): ActionResult & { id?: string } {
    const error = validWaterMl(ml)
    if (error) return fail(error)
    const day = todayDay()
    if (!day) return fail('Today isn’t ready yet.')
    if (day.water.length >= FOOD_LIMITS.waterEntriesPerDay) return fail('That’s a lot of entries for one day — edit an existing one instead.')
    const id = createId('water')
    day.water.push({ id, ml: Math.round(ml), at: nowIso() })
    return { ok: true, id }
  }

  function updateWater(id: string, ml: number): ActionResult {
    const error = validWaterMl(ml)
    if (error) return fail(error)
    const entry = today.value?.water.find((w) => w.id === id)
    if (!entry) return fail('Entry not found.')
    entry.ml = Math.round(ml)
    return { ok: true }
  }

  function removeWater(id: string): void {
    const day = today.value
    if (day) day.water = day.water.filter((w) => w.id !== id)
  }

  /** Removes the most recent quick-add (the "Undo" button). */
  function undoLastWater(): void {
    const last = today.value?.water.at(-1)
    if (last) removeWater(last.id)
  }

  /** This week (Mon → today, from the start date): water per day. */
  const waterWeek = computed(() => {
    const dates = weekDates(parseISODate(todayISO.value))
    return dates.map((date) => {
      const tracked = date <= todayISO.value && date >= preferences.challenge.startDate && !!state.value.days[date]
      return { date, tracked, ...waterFor(date) }
    })
  })

  // ── Notes ──────────────────────────────────────────────────────────────
  /** Dates whose notes can still be edited: today and the last few days that have a record. */
  const editableNoteDates = computed(() =>
    Object.keys(state.value.days)
      .filter((d) => d <= todayISO.value && d >= addDaysISO(todayISO.value, -FOOD_LIMITS.noteEditDays))
      .sort()
      .reverse(),
  )

  function noteDay(date: string): DayNutrition | null {
    if (date === todayISO.value) return todayDay()
    return editableNoteDates.value.includes(date) ? (state.value.days[date] ?? null) : null
  }

  function setDayNote(date: string, field: keyof DayNotes, text: string): ActionResult {
    const day = noteDay(date)
    if (!day) return fail(`Notes can be added for today and the last ${FOOD_LIMITS.noteEditDays} days you used the app.`)
    day.notes[field] = text.slice(0, FOOD_LIMITS.note)
    return { ok: true }
  }

  function setMealNote(date: string, slotId: MealSlotId, text: string): ActionResult {
    const day = noteDay(date)
    if (!day) return fail(`Notes can be added for today and the last ${FOOD_LIMITS.noteEditDays} days you used the app.`)
    const value = text.slice(0, FOOD_LIMITS.note)
    if (value.trim()) day.mealNotes[slotId] = value
    else delete day.mealNotes[slotId]
    return { ok: true }
  }

  /** Every day with a note, newest first. */
  const notesHistory = computed(() =>
    Object.entries(state.value.days)
      .map(([date, day]) => ({
        date,
        digestion: day.notes.digestion.trim(),
        availability: day.notes.availability.trim(),
        meals: day.meals
          .map((meal) => ({ slotId: meal.slotId, label: meal.label, name: meal.name, note: (day.mealNotes[meal.slotId] ?? '').trim() }))
          .filter((m) => m.note),
      }))
      .filter((d) => d.digestion || d.availability || d.meals.length)
      .sort((a, b) => b.date.localeCompare(a.date)),
  )

  // ── Summaries ──────────────────────────────────────────────────────────
  const goal = computed(() => preferences.nutritionGoal)

  const todaySummary = computed<DayNutritionSummary | null>(() => (today.value ? summarizeDay(today.value) : null))

  const summaryFor = (date: string): DayNutritionSummary | null => {
    const day = state.value.days[date]
    return day ? summarizeDay(day) : null
  }

  /** Days this week (Mon → today, since the start date) with a nutrition record. */
  const weekConsistency = computed(() => {
    const dates = weekDates(parseISODate(todayISO.value)).filter((d) => d <= todayISO.value && d >= preferences.challenge.startDate)
    let tracked = 0
    let requiredMeals = 0
    let requiredDone = 0
    let proteinDays = 0
    const days = dates.map((date) => {
      const summary = summaryFor(date)
      if (summary) {
        tracked += 1
        requiredMeals += summary.requiredMeals
        requiredDone += summary.requiredDone
        // "Hit" = at least 90% of that day's protein target from logged food.
        if (summary.consumed.proteinG >= preferences.goalsOn(date).goals.proteinTargetG * 0.9) proteinDays += 1
      }
      return { date, summary }
    })
    return { days, tracked, mealPercent: percent(requiredDone, requiredMeals), proteinDays, requiredMeals, requiredDone }
  })

  // ── Grocery ────────────────────────────────────────────────────────────
  /** The week being shopped for. Sunday is the usual shopping day, so on Sundays it is the coming week. */
  const groceryWeekStart = computed(() => {
    const today = parseISODate(todayISO.value)
    const start = startOfWeek(today)
    return toISODate(today.getDay() === 0 ? addDays(start, 7) : start)
  })

  const groceryList = computed(() =>
    buildGroceryList(
      {
        slots: state.value.slots,
        templates: state.value.templates,
        weeklyPlan: state.value.weeklyPlan,
        foods: foodById.value,
        eggsEnabled: preferences.eggsEnabled,
        excludedFoodIds: preferences.excludedFoodIds,
        includeOptional: preferences.groceryIncludeOptional,
        // Weekday → gym day, from the workout schedule.
        isWorkoutDay: (weekday) => fitness.schedule.find((d) => d.weekday === weekday)?.kind === 'workout',
      },
      state.value.grocery[groceryWeekStart.value],
    ),
  )

  function groceryWeek() {
    const key = groceryWeekStart.value
    state.value.grocery[key] ??= { purchased: [], adjustments: {} }
    return state.value.grocery[key]
  }

  function setPurchased(foodId: string, purchased: boolean): void {
    const week = groceryWeek()
    const has = week.purchased.includes(foodId)
    if (purchased && !has) week.purchased.push(foodId)
    if (!purchased && has) week.purchased = week.purchased.filter((id) => id !== foodId)
  }

  function setGroceryQuantity(foodId: string, quantity: number | null): ActionResult {
    const week = groceryWeek()
    if (quantity === null) {
      delete week.adjustments[foodId]
      return { ok: true }
    }
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 100_000) return fail('Enter a quantity of 0 or more.')
    week.adjustments[foodId] = Math.round(quantity)
    return { ok: true }
  }

  function resetGrocery(): void {
    state.value.grocery[groceryWeekStart.value] = { purchased: [], adjustments: {} }
  }

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): NutritionState => JSON.parse(JSON.stringify(state.value)) as NutritionState

  return {
    exportState,
    status,
    persistError,
    init,
    // foods
    foods,
    foodById,
    availableFoods,
    extraFoods,
    customFoods: computed(() => state.value.customFoods),
    addCustomFood,
    updateCustomFood,
    deleteCustomFood,
    isFoodUsed,
    // plan
    slots,
    templates,
    weeklyPlan,
    allowedOptions,
    setWeeklyPlan,
    setSlotTime,
    saveTemplate,
    deleteTemplate,
    // today
    today,
    dayFor,
    todayMeals,
    setMealStatus,
    setMealCompleted,
    setMealItems,
    resetMealItems,
    swapMeal,
    addExtra,
    removeExtra,
    // PG estimates
    pgFoods,
    pgEstimatesCount: computed(() => Object.keys(state.value.pgEstimates).length),
    setPgEstimate,
    // water
    waterToday,
    waterFor,
    waterWeek,
    addWater,
    updateWater,
    removeWater,
    undoLastWater,
    // notes
    editableNoteDates,
    setDayNote,
    setMealNote,
    notesHistory,
    // summaries
    goal,
    todaySummary,
    summaryFor,
    weekConsistency,
    // grocery
    groceryWeekStart,
    groceryList,
    setPurchased,
    setGroceryQuantity,
    resetGrocery,
    portionsToLogged: (items: FoodPortion[]) => portionsToLogged(items, foodById.value, 'preview'),
  }
})
