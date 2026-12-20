import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import { buildDailySchedule } from '@/data/dailyRoutine'
import { mealsForDay } from '@/data/mealPlan'
import { createAutosave, dailyLogRepository, describeStorageError } from '@/services/persistence'
import type { LoadStatus } from '@/types/common'
import type {
  DailyLog,
  DailyLogMap,
  DayActivity,
  Meal,
  MealTemplate,
  NutritionSummary,
  ScheduleItem,
  ScheduleTemplate,
  WeekDay,
  WeeklySummary,
} from '@/types/dashboard'
import { addDays, formatWeekdayShort, parseISODate, toISODate, weekDates } from '@/utils/date'
import { percent, summarize } from '@/utils/progress'
import { useLearningStore } from './learning'
import { usePreferencesStore } from './preferences'

const LOG_RETENTION_DAYS = 400

const emptyLog = (): DailyLog => ({ completedItemIds: [], completedMealIds: [] })

function toggleIn(list: string[], id: string, on: boolean): void {
  const index = list.indexOf(id)
  if (on && index === -1) list.push(id)
  if (!on && index !== -1) list.splice(index, 1)
}

/**
 * Today's dashboard: the daily schedule and meal checklists (persisted per
 * date) plus weekly aggregates built only from tracked data.
 */
export const useDashboardStore = defineStore('dashboard', () => {
  useNow()
  const preferences = usePreferencesStore()
  const learning = useLearningStore()

  const logs = ref<DailyLogMap>({})
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  /** No sign-in yet: data is stored in this browser only. Turns off with Supabase auth. */
  const isPreviewMode = true

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    try {
      logs.value = (await dailyLogRepository.load()) ?? {}
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    const cutoff = toISODate(addDays(parseISODate(todayISO.value), -LOG_RETENTION_DAYS))
    for (const date of Object.keys(logs.value)) if (date < cutoff) delete logs.value[date]

    const autosave = createAutosave(
      dailyLogRepository,
      () => logs.value,
      (error) => (persistError.value = describeStorageError(error)),
    )
    watch(logs, () => autosave.schedule(), { deep: true })
  }

  // ── Templates for any day ──────────────────────────────────────────────
  function templatesFor(iso: string): { schedule: ScheduleTemplate[]; meals: MealTemplate[]; isWorkoutDay: boolean } {
    const date = parseISODate(iso)
    const isWorkoutDay = preferences.workoutDays.includes(date.getDay())
    return {
      schedule: buildDailySchedule(date, { workoutDays: preferences.workoutDays, studySlots: learning.schedule }),
      meals: mealsForDay(isWorkoutDay),
      isWorkoutDay,
    }
  }

  const logFor = (iso: string): DailyLog => logs.value[iso] ?? emptyLog()

  const todayTemplates = computed(() => templatesFor(todayISO.value))
  const isWorkoutDay = computed(() => todayTemplates.value.isWorkoutDay)

  /** Study slots show what the planner scheduled in them today. */
  const studyDetails = computed(() => {
    const map = new Map<string, string>()
    for (const { chunk, topic } of learning.todayChunks) {
      if (!chunk.slotId) continue
      const key = `study-${chunk.slotId}`
      const part = chunk.parts > 1 ? ` (${chunk.part}/${chunk.parts})` : ''
      const text = `${topic.title}${part}`
      map.set(key, map.has(key) ? `${map.get(key)} · ${text}` : text)
    }
    return map
  })

  function studyDetailFor(itemId: string): string | undefined {
    const planned = studyDetails.value.get(itemId)
    if (planned) return planned
    if (preferences.challenge.phase === 'not-started') return undefined
    return learning.isSkipped(todayISO.value) ? 'Skipped today' : 'Flex time · revision & interview drill'
  }

  const schedule = computed<ScheduleItem[]>(() => {
    const done = new Set(logFor(todayISO.value).completedItemIds)
    return todayTemplates.value.schedule.map((item) => {
      const detail = item.category === 'learning' ? studyDetailFor(item.id) : undefined
      return { ...item, completed: done.has(item.id), ...(detail ? { detail } : {}) }
    })
  })

  const meals = computed<Meal[]>(() => {
    const done = new Set(logFor(todayISO.value).completedMealIds)
    return todayTemplates.value.meals.map((meal) => ({ ...meal, completed: done.has(meal.id) }))
  })

  const scheduleProgress = computed(() => summarize(schedule.value, (i) => i.completed))
  const mealProgress = computed(() => summarize(meals.value, (m) => m.completed))

  // ── Actions ────────────────────────────────────────────────────────────
  function updateTodayLog(mutate: (log: DailyLog) => void): void {
    const iso = todayISO.value
    const current = logFor(iso)
    const next: DailyLog = {
      completedItemIds: [...current.completedItemIds],
      completedMealIds: [...current.completedMealIds],
    }
    mutate(next)
    logs.value[iso] = next
  }

  /** Ticking a meal in the schedule also ticks its meal card, and vice versa. */
  function setScheduleItemCompleted(id: string, completed: boolean): void {
    const item = todayTemplates.value.schedule.find((entry) => entry.id === id)
    if (!item) return
    updateTodayLog((log) => {
      toggleIn(log.completedItemIds, id, completed)
      if (item.link) toggleIn(log.completedMealIds, item.link.mealId, completed)
    })
  }

  function setMealCompleted(id: string, completed: boolean): void {
    if (!todayTemplates.value.meals.some((meal) => meal.id === id)) return
    updateTodayLog((log) => {
      toggleIn(log.completedMealIds, id, completed)
      for (const item of todayTemplates.value.schedule) {
        if (item.link?.mealId === id) toggleIn(log.completedItemIds, item.id, completed)
      }
    })
  }

  // ── Derived ────────────────────────────────────────────────────────────
  const nutrition = computed<NutritionSummary>(() => {
    const summary: NutritionSummary = {
      caloriesConsumed: 0,
      calorieTarget: preferences.nutritionTargets.calorieTarget,
      caloriesPlanned: 0,
      proteinConsumed: 0,
      proteinTarget: preferences.nutritionTargets.proteinTargetG,
      proteinPlanned: 0,
    }
    for (const meal of meals.value) {
      summary.caloriesPlanned += meal.calories
      summary.proteinPlanned += meal.proteinG
      if (meal.completed) {
        summary.caloriesConsumed += meal.calories
        summary.proteinConsumed += meal.proteinG
      }
    }
    return summary
  })

  const weightProgress = computed(() => {
    const { startWeightKg, currentWeightKg, targetWeightKg } = preferences.profile
    const span = targetWeightKg - startWeightKg
    return {
      percent: span === 0 ? 100 : percent(currentWeightKg - startWeightKg, span),
      remainingKg: Math.round((targetWeightKg - currentWeightKg) * 10) / 10,
    }
  })

  /** Real activity for one date, from the saved checklist and study sessions. */
  function activityFor(iso: string): DayActivity {
    const templates = templatesFor(iso)
    const log = logFor(iso)
    const itemIds = new Set(log.completedItemIds)
    const mealIds = new Set(log.completedMealIds)
    const studied = learning.studyWeek.find((d) => d.date === iso)?.studiedSeconds ?? 0
    return {
      date: iso,
      learningMinutes: Math.round(studied / 60),
      workoutPlanned: templates.isWorkoutDay,
      workoutCompleted: itemIds.has('gym'),
      mealsCompleted: templates.meals.filter((m) => mealIds.has(m.id)).length,
      mealsPlanned: templates.meals.length,
      tasksCompleted: templates.schedule.filter((i) => itemIds.has(i.id)).length,
      tasksPlanned: templates.schedule.length,
    }
  }

  /** Mon → Sun. Days before the challenge started or still ahead have no activity. */
  const week = computed<WeekDay[]>(() =>
    weekDates(parseISODate(todayISO.value)).map((date) => ({
      date,
      label: formatWeekdayShort(parseISODate(date)),
      isToday: date === todayISO.value,
      activity: date > todayISO.value || date < preferences.challenge.startDate ? null : activityFor(date),
    })),
  )

  const weeklySummary = computed<WeeklySummary>(() => {
    const tracked = week.value.flatMap((day) => (day.activity ? [day.activity] : []))
    const sum = (pick: (day: DayActivity) => number) => tracked.reduce((total, day) => total + pick(day), 0)
    const workoutsPlanned = week.value.filter((d) => preferences.workoutDays.includes(parseISODate(d.date).getDay())).length
    return {
      learningMinutes: Math.round(learning.weekStudySeconds / 60),
      learningTargetMinutes: preferences.weeklyGoalMinutes,
      workouts: tracked.filter((day) => day.workoutCompleted).length,
      workoutsPlanned,
      dietConsistency: percent(sum((d) => d.mealsCompleted), sum((d) => d.mealsPlanned)),
      completionPercent: percent(sum((d) => d.tasksCompleted), sum((d) => d.tasksPlanned)),
      daysTracked: tracked.length,
    }
  })

  return {
    status,
    persistError,
    init,
    isPreviewMode,
    profile: computed(() => preferences.profile),
    challenge: computed(() => preferences.challenge),
    challengeProgress: computed(() => preferences.challengeProgress),
    isWorkoutDay,
    schedule,
    meals,
    scheduleProgress,
    mealProgress,
    nutrition,
    weightProgress,
    week,
    weeklySummary,
    setScheduleItemCompleted,
    setMealCompleted,
  }
})
