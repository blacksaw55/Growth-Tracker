/**
 * The app's repositories. This is the only file that decides *where* data
 * lives — replace these with Supabase-backed repositories later.
 */
import type { DailyLogMap } from '@/types/dashboard'
import type { FitnessState } from '@/types/fitness'
import type { LearningState } from '@/types/learning'
import type { NutritionState } from '@/types/nutrition'
import type { Preferences } from '@/types/preferences'
import type { WeightState } from '@/types/weight'
import { createLocalStorageRepository } from './localStorageRepository'
export { accountNamespace, KEY_PREFIX, readFromNamespace, setStorageNamespace, storageNamespace } from './localStorageRepository'
import { migrateLearning, migrateNutrition, migratePreferences } from './migrations'
import { isDailyLogMap, isFitnessState, isLearningState, isNutritionState, isPreferences, isWeightState } from './validators'

export type { Repository } from './repository'
export { createSyncedAutosave, describeStorageError, type Autosave } from './autosave'
export {
  mergeDailyLogs,
  mergeFitnessState,
  mergeLearningState,
  mergeNutritionState,
  mergePreferences,
  mergeWeightState,
} from './merge'
export type { StoredEntry } from './repository'
export { PREFERENCE_DEFAULTS_V2, PREFERENCE_DEFAULTS_V3, PREFERENCE_DEFAULTS_V4 } from './migrations'

export const preferencesRepository = createLocalStorageRepository<Preferences>({
  key: 'preferences',
  version: 4,
  validate: isPreferences,
  migrate: migratePreferences,
})

export const learningRepository = createLocalStorageRepository<LearningState>({
  key: 'learning',
  version: 3,
  validate: isLearningState,
  migrate: migrateLearning,
})

export const dailyLogRepository = createLocalStorageRepository<DailyLogMap>({
  key: 'daily-log',
  version: 1,
  validate: isDailyLogMap,
})

export const fitnessRepository = createLocalStorageRepository<FitnessState>({
  key: 'fitness',
  version: 1,
  validate: isFitnessState,
})

export const nutritionRepository = createLocalStorageRepository<NutritionState>({
  key: 'nutrition',
  version: 2,
  validate: isNutritionState,
  migrate: migrateNutrition,
})

export const weightRepository = createLocalStorageRepository<WeightState>({
  key: 'weight',
  version: 1,
  validate: isWeightState,
})
