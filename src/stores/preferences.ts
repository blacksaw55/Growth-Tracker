import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import { DEFAULT_WORKOUT_DAYS } from '@/data/dailyRoutine'
import { createAutosave, describeStorageError, preferencesRepository } from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import type { Challenge, UserProfile } from '@/types/dashboard'
import type { NutritionTargets, Preferences } from '@/types/preferences'
import { diffInDays, toISODate } from '@/utils/date'
import { clamp, percent } from '@/utils/progress'

export const NUTRITION_LIMITS = {
  calories: { min: 1200, max: 6000 },
  protein: { min: 30, max: 300 },
} as const

function createDefaultPreferences(): Preferences {
  return {
    profileName: 'Parakh',
    // The challenge starts the first time the app is opened in this browser.
    challengeStartDate: toISODate(new Date()),
    challengeLengthDays: 120,
    startWeightKg: 71,
    currentWeightKg: 71,
    targetWeightKg: 75,
    calorieTarget: 2800,
    proteinTargetG: 115,
    workoutDays: [...DEFAULT_WORKOUT_DAYS],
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
    return { startDate: challengeStartDate, currentDay: clamp(day, 1, challengeLengthDays), totalDays: challengeLengthDays }
  })

  const challengeProgress = computed(() => ({
    percent: percent(challenge.value.currentDay, challenge.value.totalDays),
    daysRemaining: Math.max(0, challenge.value.totalDays - challenge.value.currentDay),
  }))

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
    workoutDays,
    nutritionTargets,
    setNutritionTargets,
  }
})
