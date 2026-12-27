/** Feeds the analytics service from the stores. Recomputed only when a record or the date changes. */
import { computed } from 'vue'
import { buildDays, type AnalyticsSource } from '@/services/analytics'
import { personalBestEvents } from '@/services/fitness'
import { todayISO } from '@/composables/useNow'
import { useDashboardStore } from '@/stores/dashboard'
import { useFitnessStore } from '@/stores/fitness'
import { useLearningStore } from '@/stores/learning'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import { useWeightStore } from '@/stores/weight'

export function useAnalytics() {
  const preferences = usePreferencesStore()
  const learning = useLearningStore()
  const fitness = useFitnessStore()
  const nutrition = useNutritionStore()
  const weight = useWeightStore()
  const dashboard = useDashboardStore()

  const source = computed<AnalyticsSource>(() => {
    const { startDate, endDate, totalDays } = preferences.challenge
    return {
      today: todayISO.value,
      challenge: { startDate, endDate, totalDays },
      goalsOn: preferences.goalsOn,
      topics: learning.topics,
      completedOn: learning.completedOn,
      dueOn: (t) => learning.weekDateRange(t.month, t.week).end,
      studySessions: learning.sessions,
      plannedStudyMinutes: learning.plannedMinutesOn,
      fitnessPlan: fitness.planFor,
      workouts: fitness.sessions,
      recoveryDone: fitness.isRecoveryDone,
      nutritionDay: nutrition.dayFor,
      weights: weight.entries,
      routine: dashboard.routineOn,
      hasChecklist: dashboard.hasChecklistOn,
    }
  })
  /** The challenge so far (never beyond its last day). */
  const days = computed(() => {
    const { today, challenge } = source.value
    return buildDays(source.value, { from: challenge.startDate, to: today < challenge.endDate ? today : challenge.endDate })
  })
  const pbEvents = computed(() => personalBestEvents(source.value.workouts))
  return { source, days, pbEvents }
}
