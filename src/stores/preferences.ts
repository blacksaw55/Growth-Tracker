import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { timeZone, todayISO, useNow } from '@/composables/useNow'
import { DEFAULT_WORKOUT_DAYS } from '@/data/dailyRoutine'
import { CORE_ROADMAP_DAYS } from '@/data/learningRoadmap'
import {
  createAutosave,
  describeStorageError,
  PREFERENCE_DEFAULTS_V2,
  preferencesRepository,
} from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import type { Challenge, ChallengePhase, UserProfile } from '@/types/dashboard'
import type { ChallengeSettings, NutritionTargets, Preferences } from '@/types/preferences'
import { addDaysISO, diffInDays, isISODate, isoDateInZone, isValidTimeZone } from '@/utils/date'
import { clamp, formatMinutes, percent } from '@/utils/progress'

export const NUTRITION_LIMITS = {
  calories: { min: 1200, max: 6000 },
  protein: { min: 30, max: 300 },
} as const

export const CHALLENGE_LIMITS = {
  /** The 16 core weeks must fit. */
  minDays: CORE_ROADMAP_DAYS,
  maxDays: 366,
  weeklyGoalMinutes: { min: 60, max: 40 * 60 },
  weeklyTopicGoal: { min: 1, max: 20 },
} as const

function createDefaultPreferences(): Preferences {
  return {
    profileName: 'Parakh',
    // The challenge starts the first time the app is opened in this browser.
    challengeStartDate: isoDateInZone(new Date(), PREFERENCE_DEFAULTS_V2.timeZone),
    challengeLengthDays: 120,
    startWeightKg: 71,
    currentWeightKg: 71,
    targetWeightKg: 75,
    calorieTarget: 2800,
    proteinTargetG: 115,
    workoutDays: [...DEFAULT_WORKOUT_DAYS],
    ...PREFERENCE_DEFAULTS_V2,
  }
}

/** User settings: profile, challenge dates, nutrition targets and gym days. */
export const usePreferencesStore = defineStore('preferences', () => {
  useNow()

  const preferences = ref<Preferences>(createDefaultPreferences())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let isFirstRun = false
    try {
      const stored = await preferencesRepository.load()
      if (stored) preferences.value = stored
      else isFirstRun = true
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }

    const autosave = createAutosave(
      preferencesRepository,
      () => preferences.value,
      (error) => (persistError.value = describeStorageError(error)),
    )
    watch(preferences, () => autosave.schedule(), { deep: true })
    // Write once after loading so upgraded (migrated) data and today's pinned plan are saved right away.
    if (status.value === 'ready') autosave.schedule()
    watch(() => preferences.value.timeZone, (zone) => (timeZone.value = zone), { immediate: true })
    preferencesRepository.subscribe(async () => {
      // Another tab saved settings: adopt them instead of overwriting them later.
      const stored = await preferencesRepository.load()
      if (stored) preferences.value = stored
    })
    if (isFirstRun) {
      // Pin the challenge start date immediately.
      autosave.schedule()
      autosave.flush()
    }
  }

  const profile = computed<UserProfile>(() => ({
    name: preferences.value.profileName,
    startWeightKg: preferences.value.startWeightKg,
    currentWeightKg: preferences.value.currentWeightKg,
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

  const workoutDays = computed(() => preferences.value.workoutDays)

  const nutritionTargets = computed<NutritionTargets>(() => ({
    calorieTarget: preferences.value.calorieTarget,
    proteinTargetG: preferences.value.proteinTargetG,
  }))

  function setNutritionTargets(targets: NutritionTargets): ActionResult {
    const { calories, protein } = NUTRITION_LIMITS
    if (!Number.isInteger(targets.calorieTarget) || targets.calorieTarget < calories.min || targets.calorieTarget > calories.max) {
      return { ok: false, error: `Calories must be a whole number between ${calories.min} and ${calories.max}.` }
    }
    if (!Number.isInteger(targets.proteinTargetG) || targets.proteinTargetG < protein.min || targets.proteinTargetG > protein.max) {
      return { ok: false, error: `Protein must be a whole number between ${protein.min} and ${protein.max} g.` }
    }
    preferences.value.calorieTarget = targets.calorieTarget
    preferences.value.proteinTargetG = targets.proteinTargetG
    return { ok: true }
  }

  return {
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
    workoutDays,
    nutritionTargets,
    setNutritionTargets,
  }
})
