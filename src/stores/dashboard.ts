import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import { buildDailySchedule } from '@/data/dailyRoutine'
import {
  createSyncedAutosave,
  dailyLogRepository,
  describeStorageError,
  mergeDailyLogs,
  type StoredEntry,
} from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import type { DailyLog, DailyLogMap, DayActivity, ScheduleItem, ScheduleTemplate, WeekDay, WeeklySummary } from '@/types/dashboard'
import { addDays, formatWeekdayShort, parseISODate, toISODate, weekDates } from '@/utils/date'
import { percent, summarize } from '@/utils/progress'
import { useAuthStore } from './auth'
import { useFitnessStore } from './fitness'
import { useLearningStore } from './learning'
import { useNutritionStore } from './nutrition'
import { usePreferencesStore } from './preferences'
import { useWeightStore } from './weight'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

const LOG_RETENTION_DAYS = 400

const emptyLog = (): DailyLog => ({ completedItemIds: [], completedMealIds: [] })

function toggleIn(list: string[], id: string, on: boolean): void {
  const index = list.indexOf(id)
  if (on && index === -1) list.push(id)
  if (!on && index !== -1) list.splice(index, 1)
}

/**
 * Today's dashboard: the daily schedule plus weekly aggregates built only from
 * tracked data. Routine ticks (wake up, office, study, sleep) are persisted
 * here per date; meals, workouts and recovery read and write their own
 * stores, so a tick on any page is the same tick everywhere.
 */
export const useDashboardStore = defineStore('dashboard', () => {
  useNow()
  const preferences = usePreferencesStore()
  const learning = useLearningStore()
  const fitness = useFitnessStore()
  const nutrition = useNutritionStore()
  const weight = useWeightStore()

  const logs = ref<DailyLogMap>({})
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  /** Not signed in: data is stored in this browser only. Off when signed in to an account. */
  const isPreviewMode = computed(() => useAuthStore().mode === 'preview')

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<DailyLogMap> | null = null
    try {
      loaded = await dailyLogRepository.loadEntry()
      logs.value = loaded ? structuredClone(loaded.value) : {}
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    // Saves, and merges checklist ticks made in other open tabs.
    const autosave = createSyncedAutosave({
      repository: dailyLogRepository,
      loaded,
      snapshot: () => logs.value,
      apply: (merged) => (logs.value = merged),
      merge: mergeDailyLogs,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(logs, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<DailyLogMap>('daily-log', {
          getState: () => logs.value,
          applyState: (next) => (logs.value = structuredClone(next)),
          hasLocalCopy: loaded !== null,
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }
    const cutoff = toISODate(addDays(parseISODate(todayISO.value), -LOG_RETENTION_DAYS))
    for (const date of Object.keys(logs.value)) if (date < cutoff) delete logs.value[date]

    // Old days pruned above are saved right away.
    autosave.schedule()
  }

  // ── Schedule for any day ───────────────────────────────────────────────
  function templatesFor(iso: string): ScheduleTemplate[] {
    return buildDailySchedule(parseISODate(iso), {
      fitness: fitness.planFor(iso),
      // Days before the nutrition record started have no meals to show.
      meals: nutrition.dayFor(iso)?.meals ?? [],
      // The study schedule that applied on that date, so later edits never change past days.
      studySlots: learning.scheduleOn(iso),
    })
  }

  const logFor = (iso: string): DailyLog => logs.value[iso] ?? emptyLog()

  /** Completion of one schedule item on a date, from whichever store owns it. */
  function isItemDone(iso: string, item: ScheduleTemplate, routineDone: ReadonlySet<string>): boolean {
    switch (item.link?.kind) {
      case 'meal': {
        const slotId = item.link.slotId
        return nutrition.dayFor(iso)?.logs[slotId]?.status === 'done'
      }
      case 'workout':
        return fitness.isWorkoutDoneOn(iso)
      case 'recovery':
        return fitness.isRecoveryDone(iso)
      default:
        return routineDone.has(item.id)
    }
  }

  const todayTemplates = computed(() => templatesFor(todayISO.value))
  const isWorkoutDay = computed(() => fitness.todayPlan.kind === 'workout')
  const dayKind = computed(() => fitness.todayPlan.kind)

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
    const iso = todayISO.value
    const done = new Set(logFor(iso).completedItemIds)
    return todayTemplates.value.map((item) => {
      const detail = item.category === 'learning' ? studyDetailFor(item.id) : item.detail
      return { ...item, completed: isItemDone(iso, item, done), ...(detail ? { detail } : {}) }
    })
  })

  /** Optional items count only once done, so skipping them never lowers the percentage. */
  const scheduleProgress = computed(() => summarize(schedule.value.filter((i) => !i.optional || i.completed), (i) => i.completed))

  // ── Actions ────────────────────────────────────────────────────────────
  /** Ticks a schedule item. Meals, the gym and recovery are written to their own stores. */
  function setScheduleItemCompleted(id: string, completed: boolean): ActionResult {
    const item = todayTemplates.value.find((entry) => entry.id === id)
    if (!item) return { ok: false, error: 'This item isn’t on today’s schedule.' }
    switch (item.link?.kind) {
      case 'meal':
        return nutrition.setMealCompleted(item.link.slotId, completed)
      case 'workout':
        return fitness.setTodayWorkoutDone(completed)
      case 'recovery':
        fitness.setRecoveryDone(todayISO.value, completed)
        return { ok: true }
    }
    const iso = todayISO.value
    const current = logFor(iso)
    const next: DailyLog = { completedItemIds: [...current.completedItemIds], completedMealIds: [...current.completedMealIds] }
    toggleIn(next.completedItemIds, id, completed)
    logs.value[iso] = next
    return { ok: true }
  }

  /** Latest weigh-in, or the starting weight as a baseline before the first one. */
  const weightStatus = computed(() => {
    const p = weight.progress
    return { ...p, hasEntries: p.currentKg !== null, displayKg: p.currentKg ?? p.startKg, latestDate: weight.latest?.date ?? null }
  })

  /** Checklist items done / planned on a date. Optional items count only when done. */
  function routineOn(iso: string): { done: number; total: number } {
    const routineDone = new Set(logFor(iso).completedItemIds)
    const items = templatesFor(iso).map((item) => ({ optional: item.optional, done: isItemDone(iso, item, routineDone) }))
    const counted = items.filter((i) => !i.optional || i.done)
    return { done: counted.filter((i) => i.done).length, total: counted.length }
  }
  const hasChecklistOn = (iso: string): boolean => (logs.value[iso]?.completedItemIds.length ?? 0) > 0

  /** Real activity for one date, from the saved checklist and study sessions. */
  function activityFor(iso: string): DayActivity {
    const studied = learning.studyWeek.find((d) => d.date === iso)?.studiedSeconds ?? 0
    const meals = nutrition.summaryFor(iso)
    const routine = routineOn(iso)
    return {
      date: iso,
      learningMinutes: Math.round(studied / 60),
      workoutPlanned: fitness.planFor(iso).kind === 'workout',
      workoutCompleted: fitness.isWorkoutDoneOn(iso),
      mealsCompleted: meals?.requiredDone ?? 0,
      mealsPlanned: meals?.requiredMeals ?? 0,
      tasksCompleted: routine.done,
      tasksPlanned: routine.total,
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
    const gym = fitness.weekAttendance
    return {
      learningMinutes: Math.round(learning.weekStudySeconds / 60),
      learningTargetMinutes: preferences.weeklyGoalMinutes,
      workouts: gym.completed,
      workoutsPlanned: gym.planned,
      dietConsistency: nutrition.weekConsistency.mealPercent,
      completionPercent: percent(sum((d) => d.tasksCompleted), sum((d) => d.tasksPlanned)),
      daysTracked: tracked.length,
    }
  })

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): DailyLogMap => JSON.parse(JSON.stringify(logs.value)) as DailyLogMap

  return {
    exportState,
    status,
    persistError,
    init,
    isPreviewMode,
    profile: computed(() => preferences.profile),
    challenge: computed(() => preferences.challenge),
    challengeProgress: computed(() => preferences.challengeProgress),
    isWorkoutDay,
    dayKind,
    schedule,
    scheduleProgress,
    weightStatus,
    week,
    weeklySummary,
    routineOn,
    hasChecklistOn,
    setScheduleItemCompleted,
  }
})
