import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw, watch } from 'vue'
import { dateInChallengeZone, todayISO, useNow } from '@/composables/useNow'
import { createDefaultStudySlots } from '@/data/defaultStudySchedule'
import {
  BUFFER_ACTIVITIES,
  createSeedTopics,
  LEARNING_MONTHS,
  roadmapWeekIndex,
  WEEKS_PER_MONTH,
} from '@/data/learningRoadmap'
import {
  createSyncedAutosave,
  describeStorageError,
  learningRepository,
  mergeLearningState,
  type StoredEntry,
} from '@/services/persistence'
import { buildPlan } from '@/services/planner'
import type { ActionResult, LoadStatus, ProgressSummary } from '@/types/common'
import type {
  LearningFilters,
  LearningMonth,
  LearningState,
  LearningTopic,
  PlannedChunk,
  PlannedDay,
  StudySlot,
  StudyTimerState,
  TopicGuide,
  TopicInput,
  TopicProgress,
  TopicStatus,
} from '@/types/learning'
import {
  addDaysISO,
  diffInDays,
  formatWeekdayShort,
  isISODate,
  isTime,
  minutesBetween,
  parseISODate,
  toMinutes,
  weekDates,
  weekdayName,
} from '@/utils/date'
import { createId } from '@/utils/id'
import { formatMinutes, percent, summarize } from '@/utils/progress'
import { usePreferencesStore } from './preferences'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

export const TOPIC_LIMITS = {
  title: 120,
  description: 600,
  notes: 5000,
  minMinutes: 15,
  maxMinutes: 720,
  maxLoggedMinutes: 600,
  slotLabel: 40,
} as const

export interface WeekPlan {
  week: number
  progress: ProgressSummary
  plannedMinutes: number
}

export interface MonthSummary extends LearningMonth {
  progress: ProgressSummary
  weeks: WeekPlan[]
}

export interface StudyDay {
  date: string
  label: string
  isToday: boolean
  isFuture: boolean
  studiedSeconds: number
  /** Planned study (pinned plan for past days and today, projected plan for later days). */
  plannedMinutes: number
}

/** Whether the roadmap fits the challenge, judged from the projected plan. */
export type PlanHealth = 'done' | 'on-track' | 'uses-buffer' | 'behind'

export interface PlanOutlook {
  health: PlanHealth
  /** Challenge day the last planned block falls on (null when nothing is pending). */
  finishDay: number | null
  finishDate: string | null
  /** Planned minutes that fall after the last challenge day. */
  overflowMinutes: number
}

/** Days of plan history (pinned plans, skipped days) that are kept: longer than any challenge, so Progress can compare all of it. */
const PLAN_HISTORY_DAYS = 400

const idleTimer = (): StudyTimerState => ({
  status: 'idle',
  topicId: null,
  startedAt: null,
  runningSince: null,
  accumulatedMs: 0,
})

export function createInitialState(): LearningState {
  return {
    topics: createSeedTopics(new Date().toISOString()),
    sessions: [],
    schedule: createDefaultStudySlots(),
    timer: idleTimer(),
    dailyPlans: {},
    skippedDates: [],
    deferrals: {},
    scheduleHistory: {},
  }
}

/** Removes duplicate sessions (same id, e.g. after a double save) so time is never counted twice. */
function withUniqueSessions(state: LearningState): LearningState {
  const seen = new Set<string>()
  const sessions = state.sessions.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
  return sessions.length === state.sessions.length ? state : { ...state, sessions }
}

/** Adds seed topics introduced after the data was first saved (seeds cannot be deleted). */
function withMissingSeeds(state: LearningState): LearningState {
  const known = new Set(state.topics.map((t) => t.id))
  const missing = createSeedTopics(new Date().toISOString()).filter((t) => !known.has(t.id))
  return missing.length ? { ...state, topics: [...state.topics, ...missing] } : state
}

const compareTopics = (a: LearningTopic, b: LearningTopic): number =>
  a.month - b.month || a.week - b.week || a.order - b.order || a.createdAt.localeCompare(b.createdAt)

const isDone = (topic: LearningTopic): boolean => topic.completedAt !== null
const fail = (error: string): ActionResult => ({ ok: false, error })

/**
 * Learning module state: roadmap topics, study sessions, the weekly study
 * schedule and the study timer. Persisted through `learningRepository`.
 */
export const useLearningStore = defineStore('learning', () => {
  useNow()
  const preferences = usePreferencesStore()

  const state = ref<LearningState>(createInitialState())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<LearningState> | null = null
    try {
      loaded = await learningRepository.loadEntry()
      // A copy: `loaded.value` stays the untouched base that later saves and merges compare against.
      state.value = loaded ? withUniqueSessions(withMissingSeeds(structuredClone(loaded.value))) : createInitialState()
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    // Saves, and merges saves from other open tabs with this tab's own
    // changes, so an action taken in each tab at nearly the same time both survive.
    const autosave = createSyncedAutosave({
      repository: learningRepository,
      loaded,
      snapshot: () => state.value,
      apply: (merged) => (state.value = withUniqueSessions(withMissingSeeds(merged))),
      merge: mergeLearningState,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(state, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<LearningState>('learning', {
          getState: () => state.value,
          applyState: (next) => (state.value = withUniqueSessions(withMissingSeeds(structuredClone(next)))),
          hasLocalCopy: loaded !== null,
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }
    void loadGuides()
    ensureTodayPlan()

    // Write once after loading so upgraded (migrated) data and today's pinned plan are saved right away.
    if (status.value === 'ready') {
      autosave.schedule()
      cloud?.pushSoon()
    }
    watch(todayISO, ensureTodayPlan)
    // A new start date, length or time zone changes which roadmap week today is in.
    watch(
      () => [preferences.challenge.startDate, preferences.challenge.totalDays, preferences.timeZone],
      () => replanToday(),
    )
  }

  // ── Topics ─────────────────────────────────────────────────────────────
  const topics = computed(() => [...state.value.topics].sort(compareTopics))
  const topicById = computed(() => new Map(state.value.topics.map((t) => [t.id, t])))
  const months = LEARNING_MONTHS

  const secondsByTopic = computed(() => {
    const map = new Map<string, number>()
    for (const s of state.value.sessions) {
      if (s.topicId) map.set(s.topicId, (map.get(s.topicId) ?? 0) + s.durationSeconds)
    }
    return map
  })

  const secondsByDate = computed(() => {
    const map = new Map<string, number>()
    for (const s of state.value.sessions) map.set(s.date, (map.get(s.date) ?? 0) + s.durationSeconds)
    return map
  })

  function topicStatus(topic: LearningTopic): TopicStatus {
    if (isDone(topic)) return 'completed'
    return (secondsByTopic.value.get(topic.id) ?? 0) > 0 ? 'in_progress' : 'not_started'
  }

  function topicProgress(topic: LearningTopic): TopicProgress {
    const studiedSeconds = secondsByTopic.value.get(topic.id) ?? 0
    const status = topicStatus(topic)
    const pct = status === 'completed' ? 100 : Math.min(99, percent(studiedSeconds, topic.estimatedMinutes * 60))
    return { status, studiedSeconds, percent: pct }
  }

  function sessionsForTopic(topicId: string) {
    return state.value.sessions
      .filter((s) => s.topicId === topicId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  }

  /** Calendar date (challenge time zone) a topic was completed on. */
  const completedOn = (topic: LearningTopic): string | null =>
    topic.completedAt ? dateInChallengeZone(topic.completedAt) : null

  const completedTopics = computed(() => topics.value.filter(isDone))
  const pendingTopics = computed(() => topics.value.filter((t) => !isDone(t)))
  const overallProgress = computed(() => summarize(topics.value, isDone))

  function plannedMinutesForWeek(month: number, week: number, excludeId?: string): number {
    return state.value.topics
      .filter((t) => t.month === month && t.week === week && t.id !== excludeId)
      .reduce((sum, t) => sum + t.estimatedMinutes, 0)
  }

  const monthSummaries = computed<MonthSummary[]>(() =>
    months.map((month) => {
      const list = topics.value.filter((t) => t.month === month.number)
      return {
        ...month,
        progress: summarize(list, isDone),
        weeks: Array.from({ length: WEEKS_PER_MONTH }, (_, i) => {
          const weekTopics = list.filter((t) => t.week === i + 1)
          return {
            week: i + 1,
            progress: summarize(weekTopics, isDone),
            plannedMinutes: weekTopics.reduce((sum, t) => sum + t.estimatedMinutes, 0),
          }
        }),
      }
    }),
  )

  /**
   * Calendar position in the roadmap: 16 core weeks of 7 days from the start
   * date. During the buffer days (after day 112) this stays on the last week
   * and `inBuffer` is true. This is elapsed time, not task progress.
   */
  const roadmapWeek = computed(() => {
    const coreWeeks = months.length * WEEKS_PER_MONTH
    return Math.min(coreWeeks, Math.max(1, Math.ceil(preferences.challenge.currentDay / 7)))
  })
  const currentMonth = computed(() => Math.ceil(roadmapWeek.value / WEEKS_PER_MONTH))
  const currentWeek = computed(() => ((roadmapWeek.value - 1) % WEEKS_PER_MONTH) + 1)
  const currentMonthInfo = computed(() => months[currentMonth.value - 1] ?? months[0]!)
  const inBuffer = computed(() => preferences.challenge.phase === 'buffer' || preferences.challenge.phase === 'finished')

  /** First and last date of a roadmap week. */
  function weekDateRange(month: number, week: number): { start: string; end: string } {
    const start = addDaysISO(preferences.challenge.startDate, roadmapWeekIndex(month, week) * 7)
    return { start, end: addDaysISO(start, 6) }
  }

  /** Built-in guide for roadmap topics; the user's own guide for custom topics. */
  // The guide content (~110 KB) is its own chunk, fetched in the background
  // after start-up; guides appear as soon as it arrives.
  const guides = shallowRef<typeof import('@/data/guides') | null>(null)
  let guidesLoading: Promise<void> | null = null
  function loadGuides(): Promise<void> {
    guidesLoading ??= import('@/data/guides').then((m) => void (guides.value = m))
    return guidesLoading
  }
  const guidesReady = computed(() => guides.value !== null)
  const guideForTopic = (topic: LearningTopic): TopicGuide | null => guides.value?.guideFor(topic.id) ?? topic.guide ?? null
  const drillForWeek = (month: number, week: number) => guides.value?.drillFor(month, week) ?? null

  function filterTopics(filters: LearningFilters): LearningTopic[] {
    return topics.value.filter(
      (t) =>
        (filters.month === 'all' || t.month === filters.month) &&
        (filters.week === 'all' || t.week === filters.week) &&
        (filters.status === 'all' || topicStatus(t) === filters.status),
    )
  }

  // ── Plan ───────────────────────────────────────────────────────────────
  const skippedDates = computed(() => new Set(state.value.skippedDates))

  const plan = computed(() =>
    buildPlan({
      topics: topics.value,
      sessions: state.value.sessions,
      slots: state.value.schedule,
      startDate: preferences.challenge.startDate,
      totalDays: preferences.challenge.totalDays,
      coreDays: preferences.challenge.coreDays,
      today: todayISO.value,
      pinnedPlans: state.value.dailyPlans,
      skippedDates: skippedDates.value,
      deferrals: state.value.deferrals,
      completedOn,
      weekIndex: (t) => roadmapWeekIndex(t.month, t.week),
    }),
  )

  /** Pins today's plan (once per day) and prunes old plan history. */
  function ensureTodayPlan(): void {
    if (status.value !== 'ready') return
    const today = todayISO.value
    if (!state.value.dailyPlans[today]) state.value.dailyPlans[today] = plan.value.todayItems
    const cutoff = addDaysISO(today, -PLAN_HISTORY_DAYS)
    for (const date of Object.keys(state.value.dailyPlans)) if (date < cutoff) delete state.value.dailyPlans[date]
    state.value.skippedDates = state.value.skippedDates.filter((d) => d >= cutoff)
    for (const [topicId, until] of Object.entries(state.value.deferrals)) {
      if (until <= today || !topicById.value.has(topicId)) delete state.value.deferrals[topicId]
    }
  }

  /** Re-plans today after a change to the plan's inputs (schedule, skips, postponing, topics). */
  function replanToday(): void {
    if (status.value !== 'ready') return
    delete state.value.dailyPlans[todayISO.value]
    ensureTodayPlan()
  }

  const planDays = computed(() => plan.value.days)
  const todayPlan = computed<PlannedDay | null>(() => planDays.value[0] ?? null)
  const tomorrowPlan = computed<PlannedDay | null>(() => planDays.value[1] ?? null)
  /** The next day after today that has study planned (may be later than tomorrow). */
  const nextStudyDay = computed<PlannedDay | null>(() => planDays.value.slice(1).find((d) => d.chunks.length > 0) ?? null)

  /** Today's blocks with their topics; completed ones stay listed for the day. */
  const todayChunks = computed(() =>
    (todayPlan.value?.chunks ?? []).flatMap((chunk) => {
      const topic = topicById.value.get(chunk.topicId)
      return topic ? [{ chunk, topic }] : []
    }),
  )

  /** Today's task: the first planned topic not yet completed, else the first one planned today. */
  const todayTopic = computed<LearningTopic | null>(
    () => todayChunks.value.find((c) => !isDone(c.topic))?.topic ?? todayChunks.value[0]?.topic ?? null,
  )
  const todayChunkFor = (topicId: string): PlannedChunk | null =>
    todayChunks.value.find((c) => c.chunk.topicId === topicId)?.chunk ?? null

  /** The first topic planned after today. */
  const upNextTopic = computed<LearningTopic | null>(() => {
    const chunk = nextStudyDay.value?.chunks.find((c) => c.topicId !== todayTopic.value?.id) ?? nextStudyDay.value?.chunks[0]
    return chunk ? (topicById.value.get(chunk.topicId) ?? null) : null
  })

  /** The next topic in roadmap order that isn't done — for "study ahead" when today is finished or free. */
  const nextPendingTopic = computed(() => topics.value.find((t) => !isDone(t) && !todayChunks.value.some((c) => c.topic.id === t.id)) ?? null)

  /** Next planned block of a topic (today or later). */
  function nextPlannedFor(topicId: string): { date: string; chunk: PlannedChunk } | null {
    for (const day of planDays.value) {
      const chunk = day.chunks.find((c) => c.topicId === topicId)
      if (chunk) return { date: day.date, chunk }
    }
    return null
  }

  const plannedTodayMinutes = computed(() => todayPlan.value?.plannedMinutes ?? 0)

  /** The buffer activity for a buffer day (by its position after the core weeks). */
  function bufferActivityFor(challengeDay: number) {
    const index = challengeDay - preferences.challenge.coreDays - 1
    return index >= 0 ? (BUFFER_ACTIVITIES[index % BUFFER_ACTIVITIES.length] ?? null) : null
  }

  const outlook = computed<PlanOutlook>(() => {
    const { finishDate } = plan.value
    const { startDate, coreDays, totalDays } = preferences.challenge
    if (!finishDate) return { health: 'done', finishDay: null, finishDate: null, overflowMinutes: 0 }
    const finishDay = diffInDays(startDate, finishDate) + 1
    const overflowMinutes =
      planDays.value.filter((d) => d.challengeDay > totalDays).reduce((sum, d) => sum + d.plannedMinutes, 0) +
      plan.value.unplannedMinutes
    const health: PlanHealth = finishDay > totalDays || overflowMinutes > 0 ? 'behind' : finishDay > coreDays ? 'uses-buffer' : 'on-track'
    return { health, finishDay, finishDate, overflowMinutes }
  })

  // ── Rescheduling ───────────────────────────────────────────────────────
  /** Moves a topic to a later date. Its planned time moves with it; nothing is marked done. */
  function postponeTopic(topicId: string, untilDate: string): ActionResult {
    const topic = topicById.value.get(topicId)
    if (!topic) return fail('This topic no longer exists.')
    if (isDone(topic)) return fail('This topic is already completed.')
    if (!isISODate(untilDate) || untilDate <= todayISO.value) return fail('Choose a date after today.')
    state.value.deferrals[topicId] = untilDate
    replanToday()
    return { ok: true }
  }

  function clearPostpone(topicId: string): void {
    if (!(topicId in state.value.deferrals)) return
    delete state.value.deferrals[topicId]
    replanToday()
  }

  const postponedUntil = (topicId: string): string | null => state.value.deferrals[topicId] ?? null

  /** Skip a day (rest, travel, sick): its study moves forward. Undo with `unskipDay`. */
  function skipDay(date: string): ActionResult {
    if (!isISODate(date) || date < todayISO.value) return fail('You can only skip today or a future day.')
    if (!state.value.skippedDates.includes(date)) state.value.skippedDates.push(date)
    if (date === todayISO.value) replanToday()
    return { ok: true }
  }

  function unskipDay(date: string): void {
    state.value.skippedDates = state.value.skippedDates.filter((d) => d !== date)
    if (date === todayISO.value) replanToday()
  }

  const isSkipped = (date: string) => skippedDates.value.has(date)

  /** Planned minutes per date: pinned plans for past days and today, the projection after that. */
  const plannedMinutesByDate = computed(() => {
    const map = new Map<string, number>()
    for (const [date, items] of Object.entries(state.value.dailyPlans)) {
      map.set(date, items.reduce((sum, i) => sum + i.minutes, 0))
    }
    for (const day of planDays.value) map.set(day.date, day.plannedMinutes)
    return map
  })

  /**
   * Study planned for a past day or today: the plan pinned that day, or the
   * study schedule it had if the app wasn't opened. Skipped days have none.
   */
  function plannedMinutesOn(date: string): number {
    if (skippedDates.value.has(date)) return 0
    const pinned = state.value.dailyPlans[date]
    if (pinned) return pinned.reduce((sum, i) => sum + i.minutes, 0)
    const weekday = parseISODate(date).getDay()
    return scheduleOn(date).filter((s) => s.weekday === weekday).reduce((sum, s) => sum + slotMinutes(s), 0)
  }

  // ── Schedule & time ────────────────────────────────────────────────────
  const schedule = computed(() =>
    [...state.value.schedule].sort((a, b) => a.weekday - b.weekday || toMinutes(a.start) - toMinutes(b.start)),
  )
  const slotMinutes = (slot: StudySlot) => minutesBetween(slot.start, slot.end)
  const weeklyCapacityMinutes = computed(() => state.value.schedule.reduce((sum, s) => sum + slotMinutes(s), 0))

  /**
   * The study schedule that applied on a date. Past dates use the version in
   * effect then (see `scheduleHistory`); today and later use the current one.
   */
  function scheduleOn(date: string): StudySlot[] {
    const until = Object.keys(state.value.scheduleHistory)
      .filter((d) => d >= date)
      .sort()[0]
    return until ? (state.value.scheduleHistory[until] ?? state.value.schedule) : state.value.schedule
  }

  /** Before the schedule changes, keep the current version for every day up to yesterday. */
  function recordScheduleVersion(): void {
    const yesterday = addDaysISO(todayISO.value, -1)
    // Several edits on one day: the version that applied up to yesterday is the first one, so keep it.
    state.value.scheduleHistory[yesterday] ??= structuredClone(toRaw(state.value.schedule))
  }

  function slotsForWeekday(weekday: number): StudySlot[] {
    return schedule.value.filter((s) => s.weekday === weekday)
  }
  function capacityForWeekday(weekday: number): number {
    return slotsForWeekday(weekday).reduce((sum, s) => sum + slotMinutes(s), 0)
  }

  const todaySlots = computed(() => slotsForWeekday(parseISODate(todayISO.value).getDay()))
  const todayCapacityMinutes = computed(() => todaySlots.value.reduce((sum, s) => sum + slotMinutes(s), 0))

  const totalStudySeconds = computed(() => state.value.sessions.reduce((sum, s) => sum + s.durationSeconds, 0))
  const todayStudySeconds = computed(() => secondsByDate.value.get(todayISO.value) ?? 0)

  const studyWeek = computed<StudyDay[]>(() =>
    weekDates(parseISODate(todayISO.value)).map((date) => {
      const day = parseISODate(date)
      return {
        date,
        label: formatWeekdayShort(day),
        isToday: date === todayISO.value,
        isFuture: date > todayISO.value,
        studiedSeconds: secondsByDate.value.get(date) ?? 0,
        plannedMinutes: plannedMinutesByDate.value.get(date) ?? 0,
      }
    }),
  )
  const weekStudySeconds = computed(() => studyWeek.value.reduce((sum, d) => sum + d.studiedSeconds, 0))

  /** This week's study time against the weekly goal from Settings. */
  const weeklyGoal = computed(() => ({
    goalMinutes: preferences.weeklyGoalMinutes,
    studiedMinutes: Math.floor(weekStudySeconds.value / 60),
    percent: percent(weekStudySeconds.value, preferences.weeklyGoalMinutes * 60),
    topicGoal: preferences.weeklyTopicGoal,
  }))

  const completedThisWeek = computed(() => {
    const days = new Set(studyWeek.value.map((d) => d.date))
    return completedTopics.value.filter((t) => days.has(completedOn(t) ?? '')).length
  })

  /** A day counts towards the streak if time was logged or a topic was completed. */
  const streak = computed(() => {
    const active = new Set<string>()
    for (const s of state.value.sessions) if (s.durationSeconds > 0) active.add(s.date)
    for (const t of state.value.topics) {
      const done = completedOn(t)
      if (done) active.add(done)
    }

    let cursor = todayISO.value
    if (!active.has(cursor)) cursor = addDaysISO(cursor, -1)
    let current = 0
    while (active.has(cursor)) {
      current += 1
      cursor = addDaysISO(cursor, -1)
    }

    let best = 0
    let run = 0
    let previous: string | null = null
    for (const date of [...active].sort()) {
      run = previous && addDaysISO(previous, 1) === date ? run + 1 : 1
      best = Math.max(best, run)
      previous = date
    }
    return { current, best }
  })

  // ── Topic actions ──────────────────────────────────────────────────────
  function validateTopicInput(input: TopicInput, excludeId?: string): ActionResult {
    const title = input.title.trim()
    if (!title) return fail('Give the topic a title.')
    if (title.length > TOPIC_LIMITS.title) return fail(`Keep the title under ${TOPIC_LIMITS.title} characters.`)
    if (input.description.length > TOPIC_LIMITS.description) {
      return fail(`Keep the description under ${TOPIC_LIMITS.description} characters.`)
    }
    if (!Number.isInteger(input.month) || input.month < 1 || input.month > months.length) return fail('Choose a month from 1 to 4.')
    if (!Number.isInteger(input.week) || input.week < 1 || input.week > WEEKS_PER_MONTH) return fail('Choose a week from 1 to 4.')
    const { minMinutes, maxMinutes } = TOPIC_LIMITS
    if (!Number.isInteger(input.estimatedMinutes) || input.estimatedMinutes < minMinutes || input.estimatedMinutes > maxMinutes) {
      return fail(`Estimated duration must be between ${minMinutes} and ${maxMinutes} minutes.`)
    }

    const capacity = weeklyCapacityMinutes.value
    if (capacity === 0) return fail('Your study schedule has no slots. Add study slots before planning topics.')
    const planned = plannedMinutesForWeek(input.month, input.week, excludeId) + input.estimatedMinutes
    if (planned > capacity) {
      return fail(
        `Month ${input.month}, week ${input.week} would need ${formatMinutes(planned)}, but your schedule has ${formatMinutes(capacity)} per week. ` +
          `Shorten the estimate (up to ${formatMinutes(Math.max(0, capacity - planned + input.estimatedMinutes))}) or add study slots.`,
      )
    }
    return { ok: true }
  }

  function addTopic(input: TopicInput): ActionResult {
    const check = validateTopicInput(input)
    if (!check.ok) return check
    const now = new Date().toISOString()
    const siblings = state.value.topics.filter((t) => t.month === input.month && t.week === input.week)
    state.value.topics.push({
      id: createId('topic'),
      month: input.month,
      week: input.week,
      order: siblings.reduce((max, t) => Math.max(max, t.order), -1) + 1,
      title: input.title.trim(),
      description: input.description.trim(),
      estimatedMinutes: input.estimatedMinutes,
      priority: input.priority,
      completedAt: null,
      notes: '',
      isCustom: true,
      ...(input.guide ? { guide: input.guide } : {}),
      createdAt: now,
      updatedAt: now,
    })
    replanToday()
    return { ok: true }
  }

  function updateTopic(id: string, input: TopicInput): ActionResult {
    const topic = state.value.topics.find((t) => t.id === id)
    if (!topic) return fail('This topic no longer exists.')
    const check = validateTopicInput(input, id)
    if (!check.ok) return check
    const moved = topic.month !== input.month || topic.week !== input.week
    if (moved) {
      const siblings = state.value.topics.filter((t) => t.month === input.month && t.week === input.week)
      topic.order = siblings.reduce((max, t) => Math.max(max, t.order), -1) + 1
    }
    Object.assign(topic, {
      title: input.title.trim(),
      description: input.description.trim(),
      month: input.month,
      week: input.week,
      estimatedMinutes: input.estimatedMinutes,
      priority: input.priority,
      updatedAt: new Date().toISOString(),
    })
    if (topic.isCustom) {
      if (input.guide) topic.guide = input.guide
      else delete topic.guide
    }
    replanToday()
    return { ok: true }
  }

  function deleteTopic(id: string): ActionResult {
    const topic = state.value.topics.find((t) => t.id === id)
    if (!topic) return fail('This topic no longer exists.')
    if (!topic.isCustom) return fail('Roadmap topics can be edited but not deleted.')
    state.value.topics = state.value.topics.filter((t) => t.id !== id)
    // Keep the study time (it really happened) but detach it from the topic.
    for (const s of state.value.sessions) if (s.topicId === id) s.topicId = null
    if (state.value.timer.topicId === id) state.value.timer.topicId = null
    delete state.value.deferrals[id]
    replanToday()
    return { ok: true }
  }

  function setTopicCompleted(id: string, completed: boolean): void {
    const topic = state.value.topics.find((t) => t.id === id)
    if (!topic || isDone(topic) === completed) return
    const now = new Date().toISOString()
    topic.completedAt = completed ? now : null
    topic.updatedAt = now
    if (completed) delete state.value.deferrals[id]
  }

  function setTopicNotes(id: string, notes: string): ActionResult {
    const topic = state.value.topics.find((t) => t.id === id)
    if (!topic) return fail('This topic no longer exists.')
    if (notes.length > TOPIC_LIMITS.notes) return fail(`Notes are limited to ${TOPIC_LIMITS.notes} characters.`)
    if (topic.notes === notes) return { ok: true }
    topic.notes = notes
    topic.updatedAt = new Date().toISOString()
    return { ok: true }
  }

  // ── Study time ─────────────────────────────────────────────────────────
  function logStudyTime(topicId: string, minutes: number, date: string): ActionResult {
    if (!topicById.value.has(topicId)) return fail('Choose a topic.')
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > TOPIC_LIMITS.maxLoggedMinutes) {
      return fail(`Enter between 1 and ${TOPIC_LIMITS.maxLoggedMinutes} minutes.`)
    }
    if (!isISODate(date)) return fail('Choose a valid date.')
    if (date > todayISO.value) return fail('You can’t log time for a future date.')
    if (date < preferences.challenge.startDate) return fail('That date is before your challenge started.')
    // Guard against a double click saving the same entry twice.
    const recent = Date.now() - 10_000
    const duplicate = state.value.sessions.some(
      (s) =>
        s.source === 'manual' &&
        s.topicId === topicId &&
        s.date === date &&
        s.durationSeconds === minutes * 60 &&
        Date.parse(s.startedAt) >= recent,
    )
    if (duplicate) return fail('That time was just logged. Remove it from “Recent sessions” if it was a mistake.')
    state.value.sessions.push({
      id: createId('session'),
      topicId,
      date,
      startedAt: new Date().toISOString(),
      durationSeconds: minutes * 60,
      source: 'manual',
    })
    return { ok: true }
  }

  function deleteSession(id: string): void {
    state.value.sessions = state.value.sessions.filter((s) => s.id !== id)
  }

  // ── Timer ──────────────────────────────────────────────────────────────
  const timer = computed(() => state.value.timer)

  function timerElapsedMs(nowMs: number = Date.now()): number {
    const t = state.value.timer
    const running = t.status === 'running' && t.runningSince !== null ? Math.max(0, nowMs - t.runningSince) : 0
    return t.accumulatedMs + running
  }

  function setTimerTopic(topicId: string | null): void {
    state.value.timer.topicId = topicId
  }

  function startTimer(topicId: string): ActionResult {
    if (state.value.timer.status !== 'idle') return fail('A timer is already running.')
    if (!topicById.value.has(topicId)) return fail('Choose a topic to study.')
    state.value.timer = {
      status: 'running',
      topicId,
      startedAt: new Date().toISOString(),
      runningSince: Date.now(),
      accumulatedMs: 0,
    }
    return { ok: true }
  }

  function pauseTimer(): void {
    const t = state.value.timer
    if (t.status !== 'running') return
    t.accumulatedMs = timerElapsedMs()
    t.runningSince = null
    t.status = 'paused'
  }

  function resumeTimer(): void {
    const t = state.value.timer
    if (t.status !== 'paused') return
    t.runningSince = Date.now()
    t.status = 'running'
  }

  /** Stops the timer and saves the session against its topic. */
  function stopTimer(): ActionResult {
    const t = state.value.timer
    if (t.status === 'idle' || !t.startedAt) return fail('The timer is not running.')
    if (!t.topicId || !topicById.value.has(t.topicId)) return fail('Choose a topic before saving this session.')
    const elapsed = Math.floor(timerElapsedMs() / 1000)
    if (elapsed < 1) {
      state.value.timer = idleTimer()
      return fail('Nothing to save yet.')
    }
    // A timer left running for hours is capped so it can't inflate progress.
    const seconds = Math.min(elapsed, TOPIC_LIMITS.maxLoggedMinutes * 60)
    // One timer run = one session: the id comes from the start time, so a
    // second save (double click, another tab) can't add it twice.
    const id = `timer-${t.startedAt}`
    if (!state.value.sessions.some((s) => s.id === id)) {
      state.value.sessions.push({
        id,
        topicId: t.topicId,
        date: dateInChallengeZone(t.startedAt),
        startedAt: t.startedAt,
        durationSeconds: seconds,
        source: 'timer',
      })
    }
    state.value.timer = idleTimer()
    return seconds < elapsed
      ? fail(`Saved ${formatMinutes(TOPIC_LIMITS.maxLoggedMinutes)} — the maximum for one session. Was the timer left running?`)
      : { ok: true }
  }

  function discardTimer(): void {
    state.value.timer = idleTimer()
  }

  // ── Study schedule ─────────────────────────────────────────────────────
  function validateSlots(slots: readonly StudySlot[]): ActionResult {
    for (const slot of slots) {
      const day = weekdayName(slot.weekday)
      if (!isTime(slot.start) || !isTime(slot.end)) return fail(`${day}: enter a start and end time.`)
      if (toMinutes(slot.end) <= toMinutes(slot.start)) return fail(`${day}: the end time must be after the start time.`)
      const label = slot.label.trim()
      if (!label) return fail(`${day}: give the slot a name.`)
      if (label.length > TOPIC_LIMITS.slotLabel) return fail(`${day}: keep slot names under ${TOPIC_LIMITS.slotLabel} characters.`)
    }
    for (let weekday = 0; weekday < 7; weekday++) {
      const day = slots.filter((s) => s.weekday === weekday).sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
      for (let i = 1; i < day.length; i++) {
        if (toMinutes(day[i]!.start) < toMinutes(day[i - 1]!.end)) return fail(`${weekdayName(weekday)}: two slots overlap.`)
      }
    }
    return { ok: true }
  }

  function saveSchedule(slots: readonly StudySlot[]): ActionResult {
    const check = validateSlots(slots)
    if (!check.ok) return check
    recordScheduleVersion()
    state.value.schedule = slots.map((s) => ({ ...s, label: s.label.trim() }))
    replanToday()
    return { ok: true }
  }

  function resetSchedule(): void {
    recordScheduleVersion()
    state.value.schedule = createDefaultStudySlots()
    replanToday()
  }

  /** Weeks whose planned topics no longer fit the weekly capacity (after a schedule change). */
  const overCapacityWeeks = computed(() =>
    monthSummaries.value.flatMap((m) =>
      m.weeks
        .filter((w) => w.plannedMinutes > weeklyCapacityMinutes.value)
        .map((w) => ({ month: m.number, week: w.week, plannedMinutes: w.plannedMinutes })),
    ),
  )

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): LearningState => JSON.parse(JSON.stringify(state.value)) as LearningState

  return {
    exportState,
    status,
    persistError,
    init,
    // topics
    /** Exposed as a computed so `storeToRefs` includes it. */
    months: computed(() => months),
    topics,
    topicById,
    completedTopics,
    pendingTopics,
    overallProgress,
    monthSummaries,
    currentMonth,
    currentWeek,
    roadmapWeek,
    inBuffer,
    currentMonthInfo,
    weekDateRange,
    guideForTopic,
    drillForWeek,
    guidesReady,
    loadGuides,
    completedThisWeek,
    completedOn,
    topicStatus,
    topicProgress,
    sessionsForTopic,
    sessions: computed(() => state.value.sessions),
    plannedMinutesOn,
    plannedMinutesForWeek,
    filterTopics,
    // plan
    planDays,
    todayPlan,
    tomorrowPlan,
    nextStudyDay,
    todayChunks,
    todayTopic,
    todayChunkFor,
    upNextTopic,
    nextPendingTopic,
    nextPlannedFor,
    plannedTodayMinutes,
    bufferActivityFor,
    outlook,
    postponeTopic,
    clearPostpone,
    postponedUntil,
    skipDay,
    unskipDay,
    isSkipped,
    replanToday,
    addTopic,
    updateTopic,
    deleteTopic,
    setTopicCompleted,
    setTopicNotes,
    // time
    totalStudySeconds,
    todayStudySeconds,
    weekStudySeconds,
    studyWeek,
    weeklyGoal,
    streak,
    logStudyTime,
    deleteSession,
    // timer
    timer,
    timerElapsedMs,
    setTimerTopic,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
    discardTimer,
    // schedule
    schedule,
    weeklyCapacityMinutes,
    todaySlots,
    todayCapacityMinutes,
    slotsForWeekday,
    scheduleOn,
    capacityForWeekday,
    validateSlots,
    saveSchedule,
    resetSchedule,
    overCapacityWeeks,
  }
})
