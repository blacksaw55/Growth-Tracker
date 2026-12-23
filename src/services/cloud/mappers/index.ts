import { dashboardMapper } from './dashboard'
import { fitnessMapper } from './fitness'
import { learningMapper } from './learning'
import { nutritionMapper } from './nutrition'
import { preferencesMapper } from './preferences'
import { weightMapper } from './weight'

/** One mapper per persisted store, keyed like the storage keys. */
export const MAPPERS = {
  preferences: preferencesMapper,
  learning: learningMapper,
  'daily-log': dashboardMapper,
  fitness: fitnessMapper,
  nutrition: nutritionMapper,
  weight: weightMapper,
} as const

export type StoreKey = keyof typeof MAPPERS

export { dashboardMapper, fitnessMapper, learningMapper, nutritionMapper, preferencesMapper, weightMapper }
