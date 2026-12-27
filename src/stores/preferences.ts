import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { timeZone, todayISO, useNow } from '@/composables/useNow'
import { CORE_ROADMAP_DAYS } from '@/data/learningRoadmap'
import {
  createSyncedAutosave,
  mergePreferences,
  type StoredEntry,
  describeStorageError,
  PREFERENCE_DEFAULTS_V2,
  PREFERENCE_DEFAULTS_V3,
  PREFERENCE_DEFAULTS_V4,
  preferencesRepository,
} from '@/services/persistence'
import { currentGoals, goalsOn, recordGoals } from '@/services/goals'
import type { ActionResult, LoadStatus } from '@/types/common'
import type { Challenge, ChallengePhase, UserProfile } from '@/types/dashboard'
import type { ChallengeSettings, GoalSettings, Preferences } from '@/types/preferences'
import { addDaysISO, diffInDays, isISODate, isoDateInZone, isValidTimeZone } from '@/utils/date'
import { clamp, formatMinutes, percent } from '@/utils/progress'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

export const NUTRITION_LIMITS = {
  calories: { min: 1200, max: 6000 },
  protein: { min: 30, max: 300 },
  waterMl: { min: 500, max: 8000 },
} as const

export const BODY_LIMITS = { weightKg: { min: 30, max: 250 } } as const

export const CHALLENGE_LIMITS = {
  /** The 16 core weeks must fit. */
  minDays: CORE_ROADMAP_DAYS,
  maxDays: 366,
  weeklyGoalMinutes: { min: 60, max: 40 * 60 },
  weeklyTopicGoal: { min: 1, max: 20 },
} as const

export function createDefaultPreferences(): Preferences {
  return {
    profileName: 'Parakh',
    // The challenge starts the first time the app is opened in this browser.
    challengeStartDate: isoDateInZone(new Date(), PREFERENCE_DEFAULTS_V2.timeZone),
    challengeLengthDays: 120,
    startWeightKg: 71,
    targetWeightKg: 75,
    // Not set until maintenance calories are established.
    calorieTarget: null,
    ...PREFERENCE_DEFAULTS_V2,
    ...PREFERENCE_DEFAULTS_V3,
    ...PREFERENCE_DEFAULTS_V4,
    excludedFoodIds: [],
    goalHistory: {},
  }
}

/** User settings: profile, challenge dates, body and nutrition goals. */
export const usePreferencesStore = defineStore('preferences', () => {
  useNow()

  const preferences = ref<Preferences>(createDefaultPreferences())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let isFirstRun = false
    let loaded: StoredEntry<Preferences> | null = null
    try {
      loaded = await preferencesRepository.loadEntry()
      if (loaded) preferences.value = structuredClone(loaded.value)
      else isFirstRun = true
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    // Saves, and merges settings saved in other open tabs field by field.
    const autosave = createSyncedAutosave({
      repository: preferencesRepository,
      loaded,
      snapshot: () => preferences.value,
      apply: (merged) => (preferences.value = merged),
      merge: mergePreferences,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(preferences, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<Preferences>('preferences', {
          getState: () => preferences.value,
          applyState: (next) => (preferences.value = structuredClone(next)),
          hasLocalCopy: loaded !== null,
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }

    // Write once after loading so upgraded (migrated) data and today's pinned plan are saved right away.
    if (status.value === 'ready') autosave.schedule()
    watch(() => preferences.value.timeZone, (zone) => (timeZone.value = zone), { immediate: true })
    // Every change of goals (here, in another tab or on another device) is dated, so past days keep the goals they had.
    if (status.value === 'ready') {
      watch(() => JSON.stringify(currentGoals(preferences.value)), () => {
        const next = recordGoals(preferences.value.goalHistory, currentGoals(preferences.value), todayISO.value)
        if (next !== preferences.value.goalHistory) preferences.value.goalHistory = next
      }, { immediate: true })
    }
    if (isFirstRun) {
      // Pin the challenge start date immediately.
      autosave.schedule()
      autosave.flush()
    }
  }

  const profile = computed<UserProfile>(() => ({
    name: preferences.value.profileName,
    startWeightKg: preferences.value.startWeightKg,
    targetWeightKg: preferences.value.targetWeightKg,
  }))

  const challenge = computed<Challenge>(() => {
    const { challengeStartDate, challengeLengthDays } = preferences.value
    const day = diffInDays(challengeStartDate, todayISO.value) + 1
    const coreDays = Math.min(CORE_ROADMAP_DAYS, challengeLengthDays)
    const phase: ChallengePhase =
      day < 1 ? 'not-started' : day <= coreDays ? 'core' : day <= challengeLengthDays ? 'buffer' : 'finished'
    return {
      startDate: challengeStartDate,
      endDate: addDaysISO(challengeStartDate, challengeLengthDays - 1),
      currentDay: clamp(day, 1, challengeLengthDays),
      elapsedDays: clamp(day, 0, challengeLengthDays),
      totalDays: challengeLengthDays,
      coreDays,
      bufferDays: challengeLengthDays - coreDays,
      phase,
    }
  })

  /** Calendar time elapsed — not task completion. */
  const challengeProgress = computed(() => ({
    percent: percent(challenge.value.elapsedDays, challenge.value.totalDays),
    daysRemaining: Math.max(0, challenge.value.totalDays - challenge.value.elapsedDays),
  }))

  const challengeSettings = computed<ChallengeSettings>(() => ({
    challengeStartDate: preferences.value.challengeStartDate,
    challengeLengthDays: preferences.value.challengeLengthDays,
    timeZone: preferences.value.timeZone,
    weeklyGoalMinutes: preferences.value.weeklyGoalMinutes,
    weeklyTopicGoal: preferences.value.weeklyTopicGoal,
  }))

  /**
   * Validates and saves the challenge settings. `weeklyCapacityMinutes` (the
   * study schedule) caps the weekly goal so it is never more than you have time for.
   */
  function setChallengeSettings(input: ChallengeSettings, weeklyCapacityMinutes: number): ActionResult {
    const fail = (error: string): ActionResult => ({ ok: false, error })
    if (!isISODate(input.challengeStartDate)) return fail('Choose a valid start date.')
    const { minDays, maxDays, weeklyGoalMinutes: goal, weeklyTopicGoal: topics } = CHALLENGE_LIMITS
    if (!Number.isInteger(input.challengeLengthDays) || input.challengeLengthDays < minDays || input.challengeLengthDays > maxDays) {
      return fail(`The challenge must last between ${minDays} and ${maxDays} days (the 16 core weeks need ${minDays}).`)
    }
    if (!isValidTimeZone(input.timeZone)) return fail('Choose a valid time zone.')
    if (!Number.isInteger(input.weeklyGoalMinutes) || input.weeklyGoalMinutes < goal.min || input.weeklyGoalMinutes > goal.max) {
      return fail('Weekly study goal must be between 1 h and 40 h.')
    }
    if (input.weeklyGoalMinutes > weeklyCapacityMinutes) {
      return fail(`Your study schedule only has ${formatMinutes(weeklyCapacityMinutes)} per week. Lower the goal or add study slots first.`)
    }
    if (!Number.isInteger(input.weeklyTopicGoal) || input.weeklyTopicGoal < topics.min || input.weeklyTopicGoal > topics.max) {
      return fail(`Weekly topic goal must be between ${topics.min} and ${topics.max}.`)
    }
    Object.assign(preferences.value, input)
    return { ok: true }
  }

  const goals = computed<GoalSettings>(() => ({
    startWeightKg: preferences.value.startWeightKg,
    targetWeightKg: preferences.value.targetWeightKg,
    proteinTargetG: preferences.value.proteinTargetG,
    calorieTarget: preferences.value.calorieTarget,
    eggsEnabled: preferences.value.eggsEnabled,
    excludedFoodIds: [...preferences.value.excludedFoodIds],
    groceryIncludeOptional: preferences.value.groceryIncludeOptional,
    waterTargetMl: preferences.value.waterTargetMl,
  }))

  /** The name shown in the app (synced with the account). */
  function setProfileName(name: string): ActionResult {
    const clean = name.trim()
    if (!clean) return { ok: false, error: 'Enter a name.' }
    if (clean.length > 60) return { ok: false, error: 'Keep the name under 60 characters.' }
    preferences.value.profileName = clean
    return { ok: true }
  }

  /** Validates and saves body weight, nutrition and food preferences. */
  function setGoals(input: GoalSettings): ActionResult {
    const fail = (error: string): ActionResult => ({ ok: false, error })
    const { weightKg } = BODY_LIMITS
    const isWeight = (n: number) => Number.isFinite(n) && n >= weightKg.min && n <= weightKg.max
    if (!isWeight(input.startWeightKg) || !isWeight(input.targetWeightKg)) {
      return fail(`Weights must be between ${weightKg.min} and ${weightKg.max} kg.`)
    }
    const { calories, protein, waterMl } = NUTRITION_LIMITS
    if (!Number.isInteger(input.waterTargetMl) || input.waterTargetMl < waterMl.min || input.waterTargetMl > waterMl.max) {
      return fail(`Water target must be ${waterMl.min}–${waterMl.max} ml.`)
    }
    if (!Number.isInteger(input.proteinTargetG) || input.proteinTargetG < protein.min || input.proteinTargetG > protein.max) {
      return fail(`Protein must be a whole number between ${protein.min} and ${protein.max} g.`)
    }
    if (
      input.calorieTarget !== null &&
      (!Number.isInteger(input.calorieTarget) || input.calorieTarget < calories.min || input.calorieTarget > calories.max)
    ) {
      return fail(`Calories must be empty, or a whole number between ${calories.min} and ${calories.max}.`)
    }
    Object.assign(preferences.value, {
      ...input,
      startWeightKg: Math.round(input.startWeightKg * 10) / 10,
      targetWeightKg: Math.round(input.targetWeightKg * 10) / 10,
      excludedFoodIds: [...new Set(input.excludedFoodIds)],
    })
    return { ok: true }
  }

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): Preferences => JSON.parse(JSON.stringify(preferences.value)) as Preferences

  return {
    exportState,
    status,
    persistError,
    init,
    profile,
    challenge,
    challengeProgress,
    challengeSettings,
    setChallengeSettings,
    timeZone: computed(() => preferences.value.timeZone),
    weeklyGoalMinutes: computed(() => preferences.value.weeklyGoalMinutes),
    weeklyTopicGoal: computed(() => preferences.value.weeklyTopicGoal),
    goals,
    /** The goals that applied on a date (`known: false` before goals were recorded). */
    goalsOn: (date: string) => goalsOn(preferences.value.goalHistory, date, currentGoals(preferences.value)),
    /** Dates from which each recorded set of goals applied. */
    goalHistory: computed(() => preferences.value.goalHistory),
    goalChangeDates: computed(() => Object.keys(preferences.value.goalHistory).sort()),
    setGoals,
    setProfileName,
    nutritionGoal: computed(() => ({
      proteinTargetG: preferences.value.proteinTargetG,
      calorieTarget: preferences.value.calorieTarget,
      waterTargetMl: preferences.value.waterTargetMl,
    })),
    eggsEnabled: computed(() => preferences.value.eggsEnabled),
    excludedFoodIds: computed(() => preferences.value.excludedFoodIds),
    groceryIncludeOptional: computed(() => preferences.value.groceryIncludeOptional),
  }
})
