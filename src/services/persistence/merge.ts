/**
 * Three-way merges used when two tabs change the same data before either has
 * seen the other's save.
 *
 * Every merge takes `base` (the last state both sides agreed on), `local`
 * (this tab) and `remote` (the other tab's save). A value changed on only
 * one side keeps that change; a value changed on both sides keeps this tab's
 * version (the action the user just took here). So marking a topic complete
 * in one tab and starting the timer in another both survive.
 *
 * All inputs must be plain JSON data (no Vue proxies).
 */
import type { DailyLog, DailyLogMap } from '@/types/dashboard'
import type { FitnessState } from '@/types/fitness'
import type { JourneyState } from '@/types/journey'
import type { LearningState } from '@/types/learning'
import type { DayNutrition, GroceryWeek, NutritionState } from '@/types/nutrition'
import type { WeightState } from '@/types/weight'
import type { Preferences } from '@/types/preferences'

type Merge<T> = (base: T | undefined, local: T | undefined, remote: T | undefined) => T | undefined

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Treats the value as one unit: whichever side changed it wins (this tab on a tie). */
export function mergeValue<T>(base: T | undefined, local: T | undefined, remote: T | undefined): T | undefined {
  if (same(local, base)) return remote
  return local
}

/**
 * Merges an object key by key. A key deleted on one side and untouched on
 * the other stays deleted.
 */
export function mergeRecord<T>(
  base: Record<string, T> | undefined,
  local: Record<string, T> | undefined,
  remote: Record<string, T> | undefined,
  mergeEntry: Merge<T> = mergeValue,
): Record<string, T> {
  const b = base ?? {}
  const l = local ?? {}
  const r = remote ?? {}
  const result: Record<string, T> = {}
  for (const key of new Set([...Object.keys(l), ...Object.keys(r), ...Object.keys(b)])) {
    const merged = mergeEntry(b[key], l[key], r[key])
    if (merged !== undefined) result[key] = merged
  }
  return result
}

/** An item changed on both sides is merged field by field (e.g. completed here, notes edited there). */
export function mergeItem<T>(base: T | undefined, local: T | undefined, remote: T | undefined): T | undefined {
  if (same(local, base)) return remote
  if (same(remote, base)) return local
  if (isPlainObject(base) && isPlainObject(local) && isPlainObject(remote)) {
    return mergeRecord(base, local, remote) as T
  }
  return local
}

/** Merges lists of `{ id }` items by id; keeps this tab's order, then items new from the other tab. */
export function mergeById<T extends { id: string }>(base: T[], local: T[], remote: T[], mergeEntry: Merge<T> = mergeItem): T[] {
  const byId = (list: T[]) => Object.fromEntries(list.map((item) => [item.id, item]))
  const merged = mergeRecord(byId(base), byId(local), byId(remote), mergeEntry)
  const order = [...new Set([...local.map((i) => i.id), ...remote.map((i) => i.id)])]
  return order.flatMap((id) => (merged[id] ? [merged[id]] : []))
}

/** Merges lists used as sets: additions from both sides are kept, removals from either side apply. */
export function mergeSet(base: readonly string[], local: readonly string[], remote: readonly string[]): string[] {
  const b = new Set(base)
  const l = new Set(local)
  const r = new Set(remote)
  return [...new Set([...local, ...remote])].filter((v) => !(b.has(v) && (!l.has(v) || !r.has(v))))
}

export function mergeLearningState(base: LearningState, local: LearningState, remote: LearningState): LearningState {
  return {
    ...(mergeRecord(base as never, local as never, remote as never) as unknown as LearningState),
    topics: mergeById(base.topics, local.topics, remote.topics),
    sessions: mergeById(base.sessions, local.sessions, remote.sessions),
    // A study slot is edited as a whole in the schedule editor.
    schedule: mergeById(base.schedule, local.schedule, remote.schedule, mergeValue),
    // The timer is one unit: never mix one tab's status with the other's start time.
    timer: mergeValue(base.timer, local.timer, remote.timer) ?? local.timer,
    dailyPlans: mergeRecord(base.dailyPlans, local.dailyPlans, remote.dailyPlans),
    skippedDates: mergeSet(base.skippedDates, local.skippedDates, remote.skippedDates).sort(),
    deferrals: mergeRecord(base.deferrals, local.deferrals, remote.deferrals),
    // A recorded version is written once and never changed; keep every one.
    scheduleHistory: mergeRecord(base.scheduleHistory, local.scheduleHistory, remote.scheduleHistory),
  }
}

/** Settings are merged field by field (e.g. time zone changed here, calorie target there). */
export function mergePreferences(base: Preferences, local: Preferences, remote: Preferences): Preferences {
  return {
    ...(mergeRecord(base as never, local as never, remote as never) as unknown as Preferences),
    goalHistory: mergeRecord(base.goalHistory, local.goalHistory, remote.goalHistory, mergeItem),
  }
}

const mergeDailyLog: Merge<DailyLog> = (base, local, remote) => {
  if (!local || !remote) return mergeValue(base, local, remote)
  const empty: DailyLog = { completedItemIds: [], completedMealIds: [] }
  const b = base ?? empty
  return {
    completedItemIds: mergeSet(b.completedItemIds, local.completedItemIds, remote.completedItemIds),
    completedMealIds: mergeSet(b.completedMealIds, local.completedMealIds, remote.completedMealIds),
  }
}

/** Checklist ticks are merged per day and per item. */
export function mergeDailyLogs(base: DailyLogMap, local: DailyLogMap, remote: DailyLogMap): DailyLogMap {
  return mergeRecord(base, local, remote, mergeDailyLog)
}

export function mergeFitnessState(base: FitnessState, local: FitnessState, remote: FitnessState): FitnessState {
  return {
    templates: mergeById(base.templates, local.templates, remote.templates),
    // A schedule row is edited as a whole.
    schedule: mergeById(base.schedule, local.schedule, remote.schedule, mergeValue),
    // A session changed in both tabs is merged field by field (e.g. sets logged here, notes there).
    sessions: mergeById(base.sessions, local.sessions, remote.sessions),
    dayPlans: mergeRecord(base.dayPlans, local.dayPlans, remote.dayPlans),
    recoveryDone: mergeSet(base.recoveryDone, local.recoveryDone, remote.recoveryDone).sort(),
  }
}

const mergeDayNutrition: Merge<DayNutrition> = (base, local, remote) => {
  if (!base || !local || !remote) return mergeValue(base, local, remote)
  return {
    isWorkoutDay: mergeValue(base.isWorkoutDay, local.isWorkoutDay, remote.isWorkoutDay) ?? local.isWorkoutDay,
    // Planned meals are pinned per slot; a meal edited in one tab and ticked in the other keeps both.
    meals: mergeById(
      base.meals.map((m) => ({ ...m, id: m.slotId })),
      local.meals.map((m) => ({ ...m, id: m.slotId })),
      remote.meals.map((m) => ({ ...m, id: m.slotId })),
      mergeValue,
    )
      .map(({ id: _id, ...meal }) => (void _id, meal))
      .sort((a, b) => a.time.localeCompare(b.time)),
    logs: mergeRecord(base.logs, local.logs, remote.logs) as DayNutrition['logs'],
    extras: mergeById(base.extras, local.extras, remote.extras),
    // Water added in both tabs is kept (each drink has its own id); an undo in one tab removes it.
    water: mergeById(base.water, local.water, remote.water).sort((a, b) => a.at.localeCompare(b.at)),
    // Digestion written here and availability written there both survive.
    notes: mergeRecord(base.notes as never, local.notes as never, remote.notes as never) as unknown as DayNutrition['notes'],
    mealNotes: mergeRecord(base.mealNotes, local.mealNotes, remote.mealNotes) as DayNutrition['mealNotes'],
  }
}

const mergeGroceryWeek: Merge<GroceryWeek> = (base, local, remote) => {
  if (!local || !remote) return mergeValue(base, local, remote)
  const b = base ?? { purchased: [], adjustments: {} }
  return {
    purchased: mergeSet(b.purchased, local.purchased, remote.purchased),
    adjustments: mergeRecord(b.adjustments, local.adjustments, remote.adjustments),
  }
}

export function mergeNutritionState(base: NutritionState, local: NutritionState, remote: NutritionState): NutritionState {
  return {
    slots: mergeById(base.slots, local.slots, remote.slots, mergeValue),
    templates: mergeById(base.templates, local.templates, remote.templates),
    weeklyPlan: mergeRecord(base.weeklyPlan, local.weeklyPlan, remote.weeklyPlan, (b, l, r) =>
      l === undefined || r === undefined ? mergeValue(b, l, r) : mergeRecord(b ?? {}, l, r),
    ),
    customFoods: mergeById(base.customFoods, local.customFoods, remote.customFoods),
    days: mergeRecord(base.days, local.days, remote.days, mergeDayNutrition),
    grocery: mergeRecord(base.grocery, local.grocery, remote.grocery, mergeGroceryWeek),
    pgEstimates: mergeRecord(base.pgEstimates, local.pgEstimates, remote.pgEstimates),
  }
}

/** Like `mergeItem`, and the named fields are merged key by key (e.g. two answers written in two tabs). */
const mergeWith = <T extends { id: string }>(...nested: (keyof T)[]): Merge<T> => (base, local, remote) => {
  const merged = mergeItem(base, local, remote)
  if (!merged || !base || !local || !remote || merged === local || merged === remote) return merged
  const out = { ...merged }
  for (const key of nested) out[key] = mergeRecord(base[key] as never, local[key] as never, remote[key] as never) as T[keyof T]
  return out
}

export function mergeJourneyState(base: JourneyState, local: JourneyState, remote: JourneyState): JourneyState {
  return {
    goals: mergeById(base.goals, local.goals, remote.goals, mergeWith('history', 'progress')),
    reviews: mergeById(base.reviews, local.reviews, remote.reviews, mergeWith('answers')),
    measurements: mergeById(base.measurements, local.measurements, remote.measurements, mergeWith('values')),
    photos: mergeById(base.photos, local.photos, remote.photos),
    reflections: mergeById(base.reflections, local.reflections, remote.reflections, mergeWith('answers', 'ratings')),
  }
}

export function mergeWeightState(base: WeightState, local: WeightState, remote: WeightState): WeightState {
  return { entries: mergeById(base.entries, local.entries, remote.entries) }
}
