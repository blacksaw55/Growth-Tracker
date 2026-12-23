import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { dateInChallengeZone, todayISO, useNow } from '@/composables/useNow'
import { createDefaultSchedule, createDefaultTemplates } from '@/data/workoutPlan'
import {
  attendance,
  createSession,
  emptySet,
  MAX_WORKOUT_MS,
  monthOf,
  monthWorkoutStats,
  personalBestEvents,
  personalBests,
  previousMonth,
  strengthProgression,
  planFromSchedule,
  previousPerformance,
  resolveActiveWorkoutClash,
  sessionElapsedMs,
  sessionExerciseFrom,
} from '@/services/fitness'
import {
  createSyncedAutosave,
  describeStorageError,
  fitnessRepository,
  mergeFitnessState,
  type StoredEntry,
} from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import type {
  DayFitnessPlan,
  DayKind,
  Exercise,
  ExerciseInput,
  ExerciseSet,
  FitnessState,
  SessionExercise,
  WorkoutSession,
} from '@/types/fitness'
import { addDaysISO, diffInDays, parseISODate, startOfWeek, toISODate, weekDates, weekdayOf } from '@/utils/date'
import { createId } from '@/utils/id'
import { usePreferencesStore } from './preferences'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

export const EXERCISE_LIMITS = {
  name: 80,
  sets: { min: 1, max: 10 },
  reps: { min: 1, max: 50 },
  durationSec: { min: 5, max: 600 },
  weightKg: { min: 0, max: 500 },
  maxExercises: 15,
  notes: 500,
} as const

/** Pinned day plans older than this are pruned. */
const PLAN_HISTORY_DAYS = 400

export function createInitialState(): FitnessState {
  return { templates: createDefaultTemplates(), schedule: createDefaultSchedule(), sessions: [], dayPlans: {}, recoveryDone: [] }
}

const fail = (error: string): ActionResult => ({ ok: false, error })
const nowIso = () => new Date().toISOString()

function validateExercise(input: ExerciseInput): string | null {
  const name = input.name.trim()
  if (!name) return 'Give the exercise a name.'
  if (name.length > EXERCISE_LIMITS.name) return `Keep the name under ${EXERCISE_LIMITS.name} characters.`
  const { sets, reps, durationSec } = EXERCISE_LIMITS
  if (!Number.isInteger(input.sets) || input.sets < sets.min || input.sets > sets.max) return `Sets must be ${sets.min}–${sets.max}.`
  if (input.kind === 'reps') {
    if (!Number.isInteger(input.repMin) || !Number.isInteger(input.repMax) || input.repMin < reps.min || input.repMax > reps.max || input.repMin > input.repMax) {
      return `Reps must be a range between ${reps.min} and ${reps.max} (e.g. 8–12).`
    }
  } else if (!Number.isInteger(input.durationSec) || input.durationSec < durationSec.min || input.durationSec > durationSec.max) {
    return `Hold time must be ${durationSec.min}–${durationSec.max} seconds.`
  }
  return null
}

function toExercise(input: ExerciseInput, id: string): Exercise {
  return {
    id,
    name: input.name.trim(),
    kind: input.kind,
    sets: input.sets,
    repMin: input.kind === 'reps' ? input.repMin : 0,
    repMax: input.kind === 'reps' ? input.repMax : 0,
    durationSec: input.kind === 'time' ? input.durationSec : 0,
    notes: input.notes.trim().slice(0, EXERCISE_LIMITS.notes),
  }
}

/**
 * Workouts: the editable weekly schedule and templates, workout sessions
 * (sets, reps, kg), history and personal bests. Persisted through
 * `fitnessRepository`. The single source of truth for "did I train today".
 */
export const useFitnessStore = defineStore('fitness', () => {
  useNow()
  const preferences = usePreferencesStore()

  const state = ref<FitnessState>(createInitialState())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<FitnessState> | null = null
    try {
      loaded = await fitnessRepository.loadEntry()
      state.value = loaded ? structuredClone(loaded.value) : createInitialState()
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    const autosave = createSyncedAutosave({
      repository: fitnessRepository,
      loaded,
      snapshot: () => state.value,
      apply: (merged) => (state.value = merged),
      merge: mergeFitnessState,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(state, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<FitnessState>('fitness', {
          getState: () => state.value,
          applyState: (next) => (state.value = structuredClone(next)),
          hasLocalCopy: loaded !== null,
          // Two devices started a workout: the synced one stays active, this one is saved as finished.
          resolveUnique: (constraint, isSynced) =>
            constraint === 'workout_sessions_one_in_progress_idx' &&
            resolveActiveWorkoutClash(state.value.sessions, (id) => isSynced('workout_sessions', id), Date.now(), nowIso()),
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }
    pruneHistory()
    pinToday()

    if (status.value === 'ready') {
      autosave.schedule()
      cloud?.pushSoon()
    }
    // A new day gets its own pinned plan; yesterday's record is never touched.
    watch(todayISO, pinToday)
  }

  function pruneHistory(): void {
    const cutoff = addDaysISO(todayISO.value, -PLAN_HISTORY_DAYS)
    for (const date of Object.keys(state.value.dayPlans)) if (date < cutoff) delete state.value.dayPlans[date]
  }

  // ── Schedule & day plans ───────────────────────────────────────────────
  const templates = computed(() => state.value.templates)
  const templateById = computed(() => new Map(state.value.templates.map((t) => [t.id, t])))
  /** Monday first. */
  const schedule = computed(() => [...state.value.schedule].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7)))

  /** Pins today's plan so a later schedule change doesn't rewrite what today (and the past) was. */
  function pinToday(): void {
    const today = todayISO.value
    const fresh = planFromSchedule(state.value.schedule, weekdayOf(today))
    const pinned = state.value.dayPlans[today]
    // Today follows schedule edits until a workout is logged for it.
    if (!pinned || (!hasWorkoutOn(today) && JSON.stringify(pinned) !== JSON.stringify(fresh))) {
      state.value.dayPlans[today] = fresh
    }
  }

  /**
   * Before the weekly schedule changes, every past day that has no pinned
   * plan yet is pinned with the schedule it actually had. So editing the
   * schedule only changes today (if nothing is logged) and the future —
   * past attendance and expectations are never recalculated.
   */
  function pinPastDays(): void {
    const today = todayISO.value
    const weekStart = toISODate(startOfWeek(parseISODate(today)))
    const earliest = [preferences.challenge.startDate, weekStart].sort()[0] as string
    const from = [earliest, addDaysISO(today, -PLAN_HISTORY_DAYS)].sort().at(-1) as string
    for (let date = from; date < today; date = addDaysISO(date, 1)) {
      state.value.dayPlans[date] ??= planFromSchedule(state.value.schedule, weekdayOf(date))
    }
  }

  /** The plan for any date: pinned (always for days before a schedule change), otherwise from the current schedule. */
  function planFor(date: string): DayFitnessPlan {
    return state.value.dayPlans[date] ?? planFromSchedule(state.value.schedule, weekdayOf(date))
  }

  const todayPlan = computed(() => planFor(todayISO.value))
  const isWorkoutDay = (date: string) => planFor(date).kind === 'workout'
  const todayTemplate = computed(() => (todayPlan.value.templateId ? (templateById.value.get(todayPlan.value.templateId) ?? null) : null))

  function setScheduleDay(weekday: number, input: { kind: DayKind; templateId: string | null; title: string }): ActionResult {
    const day = state.value.schedule.find((d) => d.weekday === weekday)
    if (!day) return fail('Unknown day.')
    if (input.kind === 'workout' && (!input.templateId || !templateById.value.has(input.templateId))) {
      return fail('Choose a workout for this day.')
    }
    const template = input.templateId ? templateById.value.get(input.templateId) : undefined
    const title = input.kind === 'workout' ? (template?.name ?? 'Workout') : input.title.trim() || (input.kind === 'rest' ? 'Rest' : 'Recovery')
    pinPastDays()
    Object.assign(day, { kind: input.kind, templateId: input.kind === 'workout' ? input.templateId : null, title: title.slice(0, 60) })
    pinToday()
    return { ok: true }
  }

  // ── Templates ──────────────────────────────────────────────────────────
  function templateOrFail(templateId: string) {
    return state.value.templates.find((t) => t.id === templateId)
  }

  function addTemplateExercise(templateId: string, input: ExerciseInput): ActionResult {
    const template = templateOrFail(templateId)
    if (!template) return fail('Workout not found.')
    if (template.exercises.length >= EXERCISE_LIMITS.maxExercises) return fail(`A workout can have up to ${EXERCISE_LIMITS.maxExercises} exercises.`)
    const error = validateExercise(input)
    if (error) return fail(error)
    template.exercises.push(toExercise(input, createId('ex')))
    template.updatedAt = nowIso()
    return { ok: true }
  }

  function updateTemplateExercise(templateId: string, exerciseId: string, input: ExerciseInput): ActionResult {
    const template = templateOrFail(templateId)
    const index = template?.exercises.findIndex((e) => e.id === exerciseId) ?? -1
    if (!template || index === -1) return fail('Exercise not found.')
    const error = validateExercise(input)
    if (error) return fail(error)
    template.exercises[index] = toExercise(input, exerciseId)
    template.updatedAt = nowIso()
    return { ok: true }
  }

  function removeTemplateExercise(templateId: string, exerciseId: string): void {
    const template = templateOrFail(templateId)
    if (!template) return
    template.exercises = template.exercises.filter((e) => e.id !== exerciseId)
    template.updatedAt = nowIso()
  }

  function moveTemplateExercise(templateId: string, exerciseId: string, offset: -1 | 1): void {
    const template = templateOrFail(templateId)
    if (!template) return
    const from = template.exercises.findIndex((e) => e.id === exerciseId)
    const to = from + offset
    if (from === -1 || to < 0 || to >= template.exercises.length) return
    const [moved] = template.exercises.splice(from, 1)
    if (moved) template.exercises.splice(to, 0, moved)
    template.updatedAt = nowIso()
  }

  function renameTemplate(templateId: string, name: string, focus: string): ActionResult {
    const template = templateOrFail(templateId)
    if (!template) return fail('Workout not found.')
    if (!name.trim()) return fail('Give the workout a name.')
    template.name = name.trim().slice(0, 60)
    template.focus = focus.trim().slice(0, 80)
    template.updatedAt = nowIso()
    for (const day of state.value.schedule) if (day.templateId === templateId) day.title = template.name
    pinToday()
    return { ok: true }
  }

  // ── Sessions ───────────────────────────────────────────────────────────
  const sessions = computed(() => state.value.sessions)
  const sessionById = (id: string) => state.value.sessions.find((s) => s.id === id)
  /** The unfinished workout, if any (it survives a refresh and even a date change). */
  const activeSession = computed(() => state.value.sessions.find((s) => s.status === 'in_progress') ?? null)
  const history = computed(() =>
    state.value.sessions.filter((s) => s.status === 'completed').sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
  )
  /** Dates with a finished workout. */
  const workoutDates = computed(() => new Set(state.value.sessions.filter((s) => s.status === 'completed').map((s) => s.date)))
  function hasWorkoutOn(date: string): boolean {
    return state.value.sessions.some((s) => s.date === date)
  }
  const isWorkoutDoneOn = (date: string) => workoutDates.value.has(date)

  const todaySession = computed(() => {
    const today = todayISO.value
    const forToday = state.value.sessions.filter((s) => s.date === today).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    return forToday.find((s) => s.status === 'in_progress') ?? forToday[0] ?? null
  })

  function touch(session: WorkoutSession): void {
    session.updatedAt = nowIso()
  }

  /** Starts today's workout (or another template). Only one workout can be in progress. */
  function startWorkout(templateId: string | null = todayPlan.value.templateId): ActionResult {
    if (activeSession.value) return fail('Finish or discard the workout in progress first.')
    const template = templateId ? (templateById.value.get(templateId) ?? null) : null
    const session = createSession({
      id: createId('workout'),
      date: todayISO.value,
      template,
      title: template?.name ?? 'Extra workout',
      nowIso: nowIso(),
      nowMs: Date.now(),
      newId: createId,
    })
    state.value.sessions.push(session)
    return { ok: true }
  }

  function pauseWorkout(id: string): void {
    const s = sessionById(id)
    if (!s || s.status !== 'in_progress' || s.runningSince === null) return
    s.activeMs = sessionElapsedMs(s, Date.now())
    s.runningSince = null
    touch(s)
  }

  function resumeWorkout(id: string): void {
    const s = sessionById(id)
    if (!s || s.status !== 'in_progress' || s.runningSince !== null) return
    s.runningSince = Date.now()
    touch(s)
  }

  function finishWorkout(id: string): ActionResult {
    const s = sessionById(id)
    if (!s || s.status !== 'in_progress') return fail('This workout is not in progress.')
    const elapsed = sessionElapsedMs(s, Date.now())
    s.activeMs = Math.min(elapsed, MAX_WORKOUT_MS)
    s.runningSince = null
    s.status = 'completed'
    s.finishedAt = nowIso()
    touch(s)
    return elapsed > MAX_WORKOUT_MS ? fail('Saved as 4 h — the maximum. Was the workout left running? You can edit the duration in history.') : { ok: true }
  }

  /** Reopens a finished workout to log more (paused, duration kept). */
  function reopenWorkout(id: string): ActionResult {
    const s = sessionById(id)
    if (!s || s.status !== 'completed') return fail('This workout is not finished.')
    if (activeSession.value) return fail('Finish the workout in progress first.')
    s.status = 'in_progress'
    s.finishedAt = null
    s.runningSince = null
    touch(s)
    return { ok: true }
  }

  function deleteSession(id: string): void {
    state.value.sessions = state.value.sessions.filter((s) => s.id !== id)
  }

  /**
   * The dashboard's "Gym" tick. Ticking without a logged workout records a
   * quick "done" (no sets). Unticking removes a quick record, or reopens a
   * detailed one so nothing you logged is lost.
   */
  function setTodayWorkoutDone(done: boolean): ActionResult {
    const today = todayISO.value
    const session = todaySession.value
    if (done) {
      if (session?.status === 'completed') return { ok: true }
      if (session) return finishWorkout(session.id)
      if (activeSession.value) return fail('Finish the workout in progress first.')
      const template = todayTemplate.value
      state.value.sessions.push({
        ...createSession({ id: createId('workout'), date: today, template, title: template?.name ?? 'Workout', nowIso: nowIso(), nowMs: Date.now(), newId: createId }),
        status: 'completed',
        runningSince: null,
        finishedAt: nowIso(),
        quick: true,
      })
      return { ok: true }
    }
    if (!session || session.status !== 'completed') return { ok: true }
    if (session.quick) {
      deleteSession(session.id)
      return { ok: true }
    }
    return reopenWorkout(session.id)
  }

  function setSessionNotes(id: string, notes: string): void {
    const s = sessionById(id)
    if (!s) return
    s.notes = notes.slice(0, EXERCISE_LIMITS.notes)
    touch(s)
  }

  /** Edits the duration of a finished workout (minutes). */
  function setSessionDuration(id: string, minutes: number): ActionResult {
    const s = sessionById(id)
    if (!s || s.status !== 'completed') return fail('Only a finished workout’s duration can be edited.')
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) return fail('Duration must be 1–240 minutes.')
    s.activeMs = Math.round(minutes) * 60_000
    touch(s)
    return { ok: true }
  }

  function exerciseIn(sessionId: string, exerciseId: string): { session: WorkoutSession; exercise: SessionExercise } | null {
    const session = sessionById(sessionId)
    const exercise = session?.exercises.find((e) => e.id === exerciseId)
    return session && exercise ? { session, exercise } : null
  }

  /** Records one set. Numbers are validated; empty fields are stored as `null`. */
  function updateSet(sessionId: string, exerciseId: string, setId: string, patch: Partial<Omit<ExerciseSet, 'id'>>): ActionResult {
    const found = exerciseIn(sessionId, exerciseId)
    const set = found?.exercise.sets.find((x) => x.id === setId)
    if (!found || !set) return fail('Set not found.')
    const { reps, weightKg, durationSec } = EXERCISE_LIMITS
    const inRange = (v: number | null | undefined, min: number, max: number) => v === undefined || v === null || (Number.isFinite(v) && v >= min && v <= max)
    if (!inRange(patch.reps, 0, reps.max * 4)) return fail('Reps look wrong — enter 0–200.')
    if (!inRange(patch.weightKg, weightKg.min, weightKg.max)) return fail(`Weight must be ${weightKg.min}–${weightKg.max} kg.`)
    if (!inRange(patch.durationSec, 0, durationSec.max * 6)) return fail('Time must be 0–3600 seconds.')
    Object.assign(set, patch)
    // An exercise is complete once every set is ticked.
    found.exercise.completed = found.exercise.sets.length > 0 && found.exercise.sets.every((x) => x.done)
    touch(found.session)
    return { ok: true }
  }

  function addSet(sessionId: string, exerciseId: string): void {
    const found = exerciseIn(sessionId, exerciseId)
    if (!found || found.exercise.sets.length >= 20) return
    const last = found.exercise.sets.at(-1)
    // Pre-fill with the previous set's values to save typing (not ticked).
    found.exercise.sets.push({ ...emptySet(createId('set')), reps: last?.reps ?? null, weightKg: last?.weightKg ?? null, durationSec: last?.durationSec ?? null })
    found.exercise.completed = false
    touch(found.session)
  }

  function removeSet(sessionId: string, exerciseId: string, setId: string): void {
    const found = exerciseIn(sessionId, exerciseId)
    if (!found) return
    found.exercise.sets = found.exercise.sets.filter((x) => x.id !== setId)
    found.exercise.completed = found.exercise.sets.length > 0 && found.exercise.sets.every((x) => x.done)
    touch(found.session)
  }

  function setExerciseCompleted(sessionId: string, exerciseId: string, completed: boolean): void {
    const found = exerciseIn(sessionId, exerciseId)
    if (!found) return
    found.exercise.completed = completed
    touch(found.session)
  }

  function setExerciseNotes(sessionId: string, exerciseId: string, notes: string): void {
    const found = exerciseIn(sessionId, exerciseId)
    if (!found) return
    found.exercise.notes = notes.slice(0, EXERCISE_LIMITS.notes)
    touch(found.session)
  }

  function addSessionExercise(sessionId: string, input: ExerciseInput): ActionResult {
    const session = sessionById(sessionId)
    if (!session) return fail('Workout not found.')
    if (session.exercises.length >= EXERCISE_LIMITS.maxExercises) return fail(`A workout can have up to ${EXERCISE_LIMITS.maxExercises} exercises.`)
    const error = validateExercise(input)
    if (error) return fail(error)
    session.exercises.push(sessionExerciseFrom(toExercise(input, 'new'), createId('sx'), createId))
    touch(session)
    return { ok: true }
  }

  /** Edits an exercise's name and targets inside one session (logged sets are kept). */
  function updateSessionExercise(sessionId: string, exerciseId: string, input: ExerciseInput): ActionResult {
    const found = exerciseIn(sessionId, exerciseId)
    if (!found) return fail('Exercise not found.')
    const error = validateExercise(input)
    if (error) return fail(error)
    const ex = toExercise(input, exerciseId)
    Object.assign(found.exercise, {
      name: ex.name,
      kind: ex.kind,
      targetSets: ex.sets,
      repMin: ex.repMin,
      repMax: ex.repMax,
      targetDurationSec: ex.durationSec,
    })
    touch(found.session)
    return { ok: true }
  }

  function removeSessionExercise(sessionId: string, exerciseId: string): void {
    const session = sessionById(sessionId)
    if (!session) return
    session.exercises = session.exercises.filter((e) => e.id !== exerciseId)
    touch(session)
  }

  function previousFor(session: WorkoutSession, exerciseName: string) {
    return previousPerformance(state.value.sessions, exerciseName, session)
  }

  const bests = computed(() => personalBests(state.value.sessions))

  // ── Recovery days ──────────────────────────────────────────────────────
  const isRecoveryDone = (date: string) => state.value.recoveryDone.includes(date)
  function setRecoveryDone(date: string, done: boolean): void {
    const has = state.value.recoveryDone.includes(date)
    if (done && !has) state.value.recoveryDone = [...state.value.recoveryDone, date].sort()
    if (!done && has) state.value.recoveryDone = state.value.recoveryDone.filter((d) => d !== date)
  }

  // ── Consistency ────────────────────────────────────────────────────────
  /** This week (Mon → Sun): finished workouts against the planned workout days. */
  const weekAttendance = computed(() => {
    // Planned = the week's gym days (normally 4); only workouts since the start date count as done.
    const start = preferences.challenge.startDate
    const done = new Set([...workoutDates.value].filter((d) => d >= start))
    return attendance(weekDates(parseISODate(todayISO.value)), planFor, done)
  })

  /** Since the challenge started, up to today. */
  const challengeAttendance = computed(() => {
    const start = preferences.challenge.startDate
    const days = Math.max(0, diffInDays(start, todayISO.value) + 1)
    const dates = Array.from({ length: days }, (_, i) => addDaysISO(start, i))
    return attendance(dates, planFor, workoutDates.value)
  })

  // ── Monthly analytics ──────────────────────────────────────────────────
  const statsFor = (month: string) =>
    monthWorkoutStats({ month, startDate: preferences.challenge.startDate, today: todayISO.value, planFor, sessions: state.value.sessions })
  const thisMonth = computed(() => statsFor(monthOf(todayISO.value)))
  const lastMonth = computed(() => statsFor(previousMonth(monthOf(todayISO.value))))
  const strength = computed(() => strengthProgression(state.value.sessions))
  const pbEvents = computed(() => personalBestEvents(state.value.sessions))

  /** Live duration helper for components (ms). */
  const elapsedMs = (session: WorkoutSession, nowMs = Date.now()) => sessionElapsedMs(session, nowMs)

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): FitnessState => JSON.parse(JSON.stringify(state.value)) as FitnessState

  return {
    exportState,
    status,
    persistError,
    init,
    // plan
    templates,
    templateById,
    schedule,
    planFor,
    todayPlan,
    todayTemplate,
    isWorkoutDay,
    setScheduleDay,
    addTemplateExercise,
    updateTemplateExercise,
    removeTemplateExercise,
    moveTemplateExercise,
    renameTemplate,
    // sessions
    sessions,
    activeSession,
    todaySession,
    history,
    isWorkoutDoneOn,
    startWorkout,
    pauseWorkout,
    resumeWorkout,
    finishWorkout,
    reopenWorkout,
    deleteSession,
    setTodayWorkoutDone,
    setSessionNotes,
    setSessionDuration,
    updateSet,
    addSet,
    removeSet,
    setExerciseCompleted,
    setExerciseNotes,
    addSessionExercise,
    updateSessionExercise,
    removeSessionExercise,
    previousFor,
    bests,
    elapsedMs,
    // recovery
    isRecoveryDone,
    setRecoveryDone,
    // consistency
    weekAttendance,
    challengeAttendance,
    // analytics
    thisMonth,
    lastMonth,
    strength,
    pbEvents,
    dateOf: dateInChallengeZone,
  }
})
