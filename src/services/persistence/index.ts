/**
 * The app's repositories: one per store, kept on this device (IndexedDB).
 * Signed in, the sync engine keeps them in step with Supabase.
 */
import type { DailyLogMap } from '@/types/dashboard'
import type { FitnessState } from '@/types/fitness'
import type { JourneyState } from '@/types/journey'
import type { LearningState } from '@/types/learning'
import type { NutritionState } from '@/types/nutrition'
import type { Preferences } from '@/types/preferences'
import type { WeightState } from '@/types/weight'
import { createDeviceRepository } from './deviceRepository'
export { accountNamespace, KEY_PREFIX, readFromNamespace, setStorageNamespace, storageNamespace } from './deviceRepository'
import { migrateLearning, migrateNutrition, migratePreferences } from './migrations'
import { isDailyLogMap, isFitnessState, isJourneyState, isLearningState, isNutritionState, isPreferences, isWeightState } from './validators'

export type { Repository } from './repository'
export { deviceStorage } from './deviceStorage'
export { migrationState, openDeviceStorage, rawBackup } from './storageMigration'
export { createSyncedAutosave, describeStorageError, type Autosave } from './autosave'
export {
  mergeDailyLogs,
  mergeFitnessState,
  mergeJourneyState,
  mergeLearningState,
  mergeNutritionState,
  mergePreferences,
  mergeWeightState,
} from './merge'
export type { StoredEntry } from './repository'
export { PREFERENCE_DEFAULTS_V2, PREFERENCE_DEFAULTS_V3, PREFERENCE_DEFAULTS_V4 } from './migrations'

export const preferencesRepository = createDeviceRepository<Preferences>({
  key: 'preferences',
  version: 5,
  validate: isPreferences,
  migrate: migratePreferences,
})

export const learningRepository = createDeviceRepository<LearningState>({
  key: 'learning',
  version: 3,
  validate: isLearningState,
  migrate: migrateLearning,
})

export const dailyLogRepository = createDeviceRepository<DailyLogMap>({
  key: 'daily-log',
  version: 1,
  validate: isDailyLogMap,
})

export const fitnessRepository = createDeviceRepository<FitnessState>({
  key: 'fitness',
  version: 1,
  validate: isFitnessState,
})

export const nutritionRepository = createDeviceRepository<NutritionState>({
  key: 'nutrition',
  version: 2,
  validate: isNutritionState,
  migrate: migrateNutrition,
})

export const journeyRepository = createDeviceRepository<JourneyState>({
  key: 'journey',
  version: 1,
  validate: isJourneyState,
})

export const weightRepository = createDeviceRepository<WeightState>({
  key: 'weight',
  version: 1,
  validate: isWeightState,
})
