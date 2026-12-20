/**
 * The app's repositories. This is the only file that decides *where* data
 * lives — replace these three with Supabase-backed repositories later.
 */
import type { DailyLogMap } from '@/types/dashboard'
import type { LearningState } from '@/types/learning'
import type { Preferences } from '@/types/preferences'
import { createLocalStorageRepository } from './localStorageRepository'
import { isDailyLogMap, isLearningState, isPreferences } from './validators'

export type { Repository } from './repository'
export { createAutosave, describeStorageError, type Autosave } from './autosave'

export const preferencesRepository = createLocalStorageRepository<Preferences>({
  key: 'preferences',
  version: 1,
  validate: isPreferences,
})

export const learningRepository = createLocalStorageRepository<LearningState>({
  key: 'learning',
  version: 1,
  validate: isLearningState,
})

export const dailyLogRepository = createLocalStorageRepository<DailyLogMap>({
  key: 'daily-log',
  version: 1,
  validate: isDailyLogMap,
})
