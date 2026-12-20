import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import { createDefaultStudySlots } from '@/data/defaultStudySchedule'
import { createSeedTopics, LEARNING_MONTHS, WEEKS_PER_MONTH } from '@/data/learningRoadmap'
import { createAutosave, describeStorageError, learningRepository } from '@/services/persistence'
import type { ActionResult, LoadStatus, ProgressSummary } from '@/types/common'
import type {
  LearningFilters,
  LearningMonth,
  LearningState,
  LearningTopic,
  StudySlot,
  StudyTimerState,
  TopicInput,
  TopicProgress,
  TopicStatus,
} from '@/types/learning'
import {
  addDays,
  formatWeekdayShort,
  isISODate,
  isTime,
  minutesBetween,
  parseISODate,
  toISODate,
  toMinutes,
  weekDates,
  weekdayName,
} from '@/utils/date'
import { createId } from '@/utils/id'
import { formatMinutes, percent, summarize } from '@/utils/progress'
import { usePreferencesStore } from './preferences'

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
  plannedMinutes: number
}

const idleTimer = (): StudyTimerState => ({
  status: 'idle',
  topicId: null,
  startedAt: null,
  runningSince: null,
  accumulatedMs: 0,
})

function createInitialState(): LearningState {
  return {
    topics: createSeedTopics(new Date().toISOString()),
    sessions: [],
    schedule: createDefaultStudySlots(),
    timer: idleTimer(),
    dailyAssignments: {},
  }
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
    try {
      const stored = await learningRepository.load()
      state.value = stored ? withMissingSeeds(stored) : createInitialState()
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    ensureTodayAssignment()

    const autosave = createAutosave(
      learningRepository,
      () => state.value,
      (error) => (persistError.value = describeStorageError(error)),
    )
    watch(state, () => autosave.schedule(), { deep: true })
    watch(todayISO, ensureTodayAssignment)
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

  /** Calendar position in the roadmap (30-day months, 7-day weeks; days 29–30 belong to week 4). */
  const currentMonth = computed(() => Math.min(months.length, Math.ceil(preferences.challenge.currentDay / 30)))
  const currentWeek = computed(() => {
    const dayInMonth = ((preferences.challenge.currentDay - 1) % 30) + 1
    return Math.min(WEEKS_PER_MONTH, Math.ceil(dayInMonth / 7))
  })
  const currentMonthInfo = computed(() => months[currentMonth.value - 1] ?? months[0]!)

  function filterTopics(filters: LearningFilters): LearningTopic[] {
    return topics.value.filter(
      (t) =>
        (filters.month === 'all' || t.month === filters.month) &&
        (filters.week === 'all' || t.week === filters.week) &&
        (filters.status === 'all' || topicStatus(t) === filters.status),
    )
  }

  // ── Today's task ───────────────────────────────────────────────────────
  /** Pins "today's task" for the day so completing it doesn't swap the card to the next topic. */
  function ensureTodayAssignment(): void {
    const assignments = state.value.dailyAssignments
    const today = todayISO.value
    const assigned = assignments[today]
    if (!assigned || !topicById.value.has(assigned)) {
      const next = topics.value.find((t) => !isDone(t))
      if (next) assignments[today] = next.id
      else delete assignments[today]
    }
    const cutoff = toISODate(addDays(parseISODate(today), -30))
    for (const date of Object.keys(assignments)) if (date < cutoff) delete assignments[date]
  }

  const todayTopic = computed<LearningTopic | null>(() => {
    const id = state.value.dailyAssignments[todayISO.value]
    return (id ? topicById.value.get(id) : undefined) ?? topics.value.find((t) => !isDone(t)) ?? null
  })
  const upNextTopic = computed(() => topics.value.find((t) => !isDone(t) && t.id !== todayTopic.value?.id) ?? null)

  // ── Schedule & time ────────────────────────────────────────────────────
  const schedule = computed(() =>
    [...state.value.schedule].sort((a, b) => a.weekday - b.weekday || toMinutes(a.start) - toMinutes(b.start)),
  )
  const slotMinutes = (slot: StudySlot) => minutesBetween(slot.start, slot.end)
  const weeklyCapacityMinutes = computed(() => state.value.schedule.reduce((sum, s) => sum + slotMinutes(s), 0))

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
        plannedMinutes: capacityForWeekday(day.getDay()),
      }
    }),
  )
  const weekStudySeconds = computed(() => studyWeek.value.reduce((sum, d) => sum + d.studiedSeconds, 0))

  const completedThisWeek = computed(() => {
    const days = new Set(studyWeek.value.map((d) => d.date))
    return completedTopics.value.filter((t) => t.completedAt && days.has(toISODate(new Date(t.completedAt)))).length
  })

  /** A day counts towards the streak if time was logged or a topic was completed. */
  const streak = computed(() => {
    const active = new Set<string>()
    for (const s of state.value.sessions) if (s.durationSeconds > 0) active.add(s.date)
    for (const t of state.value.topics) if (t.completedAt) active.add(toISODate(new Date(t.completedAt)))

    let cursor = parseISODate(todayISO.value)
    if (!active.has(toISODate(cursor))) cursor = addDays(cursor, -1)
    let current = 0
    while (active.has(toISODate(cursor))) {
      current += 1
      cursor = addDays(cursor, -1)
    }

    let best = 0
    let run = 0
    let previous: string | null = null
    for (const date of [...active].sort()) {
      run = previous && toISODate(addDays(parseISODate(previous), 1)) === date ? run + 1 : 1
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
      createdAt: now,
      updatedAt: now,
    })
    ensureTodayAssignment()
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
    ensureTodayAssignment()
    return { ok: true }
  }

  function setTopicCompleted(id: string, completed: boolean): void {
    const topic = state.value.topics.find((t) => t.id === id)
    if (!topic || isDone(topic) === completed) return
    const now = new Date().toISOString()
    topic.completedAt = completed ? now : null
    topic.updatedAt = now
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
    const seconds = Math.floor(timerElapsedMs() / 1000)
    if (seconds < 1) {
      state.value.timer = idleTimer()
      return fail('Nothing to save yet.')
    }
    state.value.sessions.push({
      id: createId('session'),
      topicId: t.topicId,
      date: toISODate(new Date(t.startedAt)),
      startedAt: t.startedAt,
      durationSeconds: seconds,
      source: 'timer',
    })
    state.value.timer = idleTimer()
    return { ok: true }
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
    state.value.schedule = slots.map((s) => ({ ...s, label: s.label.trim() }))
    return { ok: true }
  }

  function resetSchedule(): void {
    state.value.schedule = createDefaultStudySlots()
  }

  /** Weeks whose planned topics no longer fit the weekly capacity (after a schedule change). */
  const overCapacityWeeks = computed(() =>
    monthSummaries.value.flatMap((m) =>
      m.weeks
        .filter((w) => w.plannedMinutes > weeklyCapacityMinutes.value)
        .map((w) => ({ month: m.number, week: w.week, plannedMinutes: w.plannedMinutes })),
    ),
  )

  return {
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
    currentMonthInfo,
    completedThisWeek,
    topicStatus,
    topicProgress,
    sessionsForTopic,
    plannedMinutesForWeek,
    filterTopics,
    todayTopic,
    upNextTopic,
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
    capacityForWeekday,
    validateSlots,
    saveSchedule,
    resetSchedule,
    overCapacityWeeks,
  }
})
