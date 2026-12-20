/**
 * Upgrades for data saved by earlier versions of the app. Each function
 * receives the stored `data` and returns the current shape (or `null`).
 * Nothing is dropped that the user created: topics, notes, sessions,
 * schedule and timer carry over unchanged.
 */
import type { LearningState } from '@/types/learning'
import type { Preferences } from '@/types/preferences'
import { DEFAULT_TIME_ZONE } from '@/utils/date'
import { isLearningStateV1, isPreferencesV1 } from './validators'

/** Defaults for the settings added in Stage 2.1. */
export const PREFERENCE_DEFAULTS_V2 = {
  timeZone: DEFAULT_TIME_ZONE,
  weeklyGoalMinutes: 600,
  weeklyTopicGoal: 4,
} as const

export function migratePreferences(data: unknown, fromVersion: number): Preferences | null {
  if (fromVersion === 1 && isPreferencesV1(data)) return { ...data, ...PREFERENCE_DEFAULTS_V2 }
  return null
}

export function migrateLearning(data: unknown, fromVersion: number): LearningState | null {
  if (fromVersion === 1 && isLearningStateV1(data)) {
    // v1 only pinned a topic id per day (no planned minutes), so plans are
    // rebuilt by the planner; everything the user entered is kept.
    const { dailyAssignments: _dropped, ...rest } = data
    void _dropped
    return { ...rest, dailyPlans: {}, skippedDates: [], deferrals: {} }
  }
  return null
}
