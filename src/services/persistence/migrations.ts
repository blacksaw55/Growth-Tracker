/**
 * Upgrades for data saved by earlier versions of the app. Each function
 * receives the stored `data` and returns the current shape (or `null`).
 * Nothing is dropped that the user created: topics, notes, sessions,
 * schedule and timer carry over unchanged.
 */
import type { LearningState } from '@/types/learning'
import type { NutritionState } from '@/types/nutrition'
import type { Preferences, PreferencesV2, PreferencesV3, PreferencesV4 } from '@/types/preferences'
import { DEFAULT_TIME_ZONE } from '@/utils/date'
import { isLearningStateV1, isLearningStateV2, isNutritionStateV1, isPreferencesV1, isPreferencesV2, isPreferencesV3, isPreferencesV4 } from './validators'

/** Defaults for the settings added in Stage 2.1. */
export const PREFERENCE_DEFAULTS_V2 = {
  timeZone: DEFAULT_TIME_ZONE,
  weeklyGoalMinutes: 600,
  weeklyTopicGoal: 4,
} as const

/** Defaults for the settings added in Stage 3. */
export const PREFERENCE_DEFAULTS_V3 = {
  proteinTargetG: 120,
  eggsEnabled: false,
  excludedFoodIds: [] as string[],
  groceryIncludeOptional: true,
}

/** Stage 2 shipped these as built-in defaults; a value you changed is kept. */
const OLD_DEFAULT_CALORIES = 2800
const OLD_DEFAULT_PROTEIN = 115

/**
 * v2 → v3 (Stage 3):
 * - The calorie target becomes optional: the old built-in 2,800 kcal default
 *   is cleared (maintenance calories are not established); a value you set is kept.
 * - The old built-in 115 g protein default becomes 120 g; a value you set is kept.
 * - `workoutDays` moves to the editable workout schedule (fitness store) and
 *   `currentWeightKg` is now the latest weigh-in (weight store).
 */
/** Default added in Stage 3.1 (about 3 L for a gym day in Indian weather; editable). */
export const PREFERENCE_DEFAULTS_V4 = { waterTargetMl: 3000 } as const

function v2ToV3(data: PreferencesV2): PreferencesV3 {
  const { currentWeightKg: _weight, workoutDays: _days, ...rest } = data
  void _weight
  void _days
  return {
    ...rest,
    calorieTarget: data.calorieTarget === OLD_DEFAULT_CALORIES ? null : data.calorieTarget,
    proteinTargetG: data.proteinTargetG === OLD_DEFAULT_PROTEIN ? PREFERENCE_DEFAULTS_V3.proteinTargetG : data.proteinTargetG,
    eggsEnabled: PREFERENCE_DEFAULTS_V3.eggsEnabled,
    excludedFoodIds: [],
    groceryIncludeOptional: PREFERENCE_DEFAULTS_V3.groceryIncludeOptional,
  }
}

/** v3 → v4 (Stage 3.1): adds the daily water target. */
const v3ToV4 = (data: PreferencesV3): PreferencesV4 => ({ ...data, ...PREFERENCE_DEFAULTS_V4 })

/**
 * v4 → v5 (Stage 5): goal history starts empty. When the current goals were
 * set isn't known, so nothing is claimed about earlier days; the store
 * records today's goals once it has loaded.
 */
const v4ToV5 = (data: PreferencesV4): Preferences => ({ ...data, goalHistory: {} })

export function migratePreferences(data: unknown, fromVersion: number): Preferences | null {
  if (fromVersion === 1 && isPreferencesV1(data)) return v4ToV5(v3ToV4(v2ToV3({ ...data, ...PREFERENCE_DEFAULTS_V2 })))
  if (fromVersion === 2 && isPreferencesV2(data)) return v4ToV5(v3ToV4(v2ToV3(data)))
  if (fromVersion === 3 && isPreferencesV3(data)) return v4ToV5(v3ToV4(data))
  if (fromVersion === 4 && isPreferencesV4(data)) return v4ToV5(data)
  return null
}

/**
 * Nutrition v1 → v2 (Stage 3.1): every saved day gets an empty water log and
 * empty notes, and there are no PG estimates yet. Meals, logs and extras are
 * kept exactly as they were.
 */
export function migrateNutrition(data: unknown, fromVersion: number): NutritionState | null {
  if (fromVersion !== 1 || !isNutritionStateV1(data)) return null
  const days = Object.fromEntries(
    Object.entries(data.days).map(([date, day]) => [date, { ...day, water: [], notes: { digestion: '', availability: '' }, mealNotes: {} }]),
  )
  return { ...data, days, pgEstimates: {} }
}

export function migrateLearning(data: unknown, fromVersion: number): LearningState | null {
  if (fromVersion === 1 && isLearningStateV1(data)) {
    // v1 only pinned a topic id per day (no planned minutes), so plans are
    // rebuilt by the planner; everything the user entered is kept.
    const { dailyAssignments: _dropped, ...rest } = data
    void _dropped
    return { ...rest, dailyPlans: {}, skippedDates: [], deferrals: {}, scheduleHistory: {} }
  }
  // v2 → v3 (Stage 3.1 final): schedule history starts empty — the current
  // schedule is what every earlier day had, since edits weren't recorded before.
  if (fromVersion === 2 && isLearningStateV2(data)) return { ...data, scheduleHistory: {} }
  return null
}
