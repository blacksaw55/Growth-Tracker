/**
 * Pure workout logic: sessions from templates, timing, previous performance,
 * personal bests and attendance. No Vue, no storage — unit-tested in
 * `fitness.test.ts`.
 */
import type {
  DayFitnessPlan,
  Exercise,
  ExerciseSet,
  PersonalBest,
  PreviousPerformance,
  ScheduleDay,
  SessionExercise,
  WorkoutSession,
  WorkoutTemplate,
} from '@/types/fitness'

/** A workout left running longer than this is capped when finished. */
export const MAX_WORKOUT_MS = 4 * 60 * 60 * 1000

/** Exercises are matched across sessions by name, case- and space-insensitive. */
export const exerciseKey = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ')

export function emptySet(id: string): ExerciseSet {
  return { id, reps: null, weightKg: null, durationSec: null, done: false }
}

export function sessionExerciseFrom(exercise: Exercise, id: string, newId: (prefix: string) => string): SessionExercise {
  const base: SessionExercise = {
    id,
    name: exercise.name,
    kind: exercise.kind,
    targetSets: exercise.sets,
    repMin: exercise.repMin,
    repMax: exercise.repMax,
    targetDurationSec: exercise.durationSec,
    sets: [],
    completed: false,
    notes: exercise.notes,
  }
  base.sets = Array.from({ length: Math.max(1, exercise.sets) }, () => emptySet(newId('set')))
  return base
}

/** A new session copies the template's exercises, so editing the template later never changes it. */
export function createSession(input: {
  id: string
  date: string
  template: WorkoutTemplate | null
  title: string
  nowIso: string
  nowMs: number
  newId: (prefix: string) => string
}): WorkoutSession {
  return {
    id: input.id,
    date: input.date,
    templateId: input.template?.id ?? null,
    title: input.title,
    status: 'in_progress',
    startedAt: input.nowIso,
    finishedAt: null,
    runningSince: input.nowMs,
    activeMs: 0,
    exercises: (input.template?.exercises ?? []).map((ex) => sessionExerciseFrom(ex, input.newId('sx'), input.newId)),
    notes: '',
    quick: false,
    updatedAt: input.nowIso,
  }
}

/** Active (unpaused) workout time in ms. */
export function sessionElapsedMs(session: Pick<WorkoutSession, 'activeMs' | 'runningSince'>, nowMs: number): number {
  const running = session.runningSince !== null ? Math.max(0, nowMs - session.runningSince) : 0
  return session.activeMs + running
}

export const isPaused = (session: WorkoutSession): boolean => session.status === 'in_progress' && session.runningSince === null

/** A set counts when it is ticked done and has something recorded. */
export function setHasData(set: ExerciseSet): boolean {
  return set.done && (set.reps !== null || set.weightKg !== null || set.durationSec !== null)
}

/** `40 kg × 10`, `× 12` (bodyweight), `45 s`. */
export function formatSet(set: ExerciseSet): string {
  if (set.durationSec !== null) return `${set.durationSec} s`
  const weight = set.weightKg !== null && set.weightKg > 0 ? `${set.weightKg} kg` : ''
  const reps = set.reps !== null ? `× ${set.reps}` : ''
  return [weight, reps].filter(Boolean).join(' ') || '—'
}

/**
 * The last time this exercise was done (any template), before `session`
 * started: the sets you recorded, for safe progressive overload.
 */
export function previousPerformance(
  sessions: readonly WorkoutSession[],
  exerciseName: string,
  before: Pick<WorkoutSession, 'id' | 'startedAt'>,
): PreviousPerformance | null {
  const key = exerciseKey(exerciseName)
  const earlier = sessions
    .filter((s) => s.id !== before.id && s.status === 'completed' && s.startedAt < before.startedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  for (const session of earlier) {
    const match = session.exercises.find((ex) => exerciseKey(ex.name) === key && ex.sets.some(setHasData))
    if (match) return { date: session.date, sets: match.sets.filter(setHasData) }
  }
  return null
}

/** Heaviest weight, most reps and longest hold per exercise, from finished workouts. */
export function personalBests(sessions: readonly WorkoutSession[]): PersonalBest[] {
  const bests = new Map<string, PersonalBest>()
  const chronological = sessions.filter((s) => s.status === 'completed').sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const session of chronological) {
    for (const exercise of session.exercises) {
      const key = exerciseKey(exercise.name)
      for (const set of exercise.sets.filter(setHasData)) {
        const best = bests.get(key) ?? {
          key,
          name: exercise.name,
          kind: exercise.kind,
          weightKg: null,
          repsAtWeight: null,
          maxReps: null,
          durationSec: null,
          date: session.date,
        }
        let improved = false
        if (set.weightKg !== null && set.weightKg > 0) {
          const heavier = best.weightKg === null || set.weightKg > best.weightKg
          const moreReps = set.weightKg === best.weightKg && (set.reps ?? 0) > (best.repsAtWeight ?? 0)
          if (heavier || moreReps) {
            best.weightKg = set.weightKg
            best.repsAtWeight = set.reps
            improved = true
          }
        }
        if (set.reps !== null && (best.maxReps === null || set.reps > best.maxReps)) {
          best.maxReps = set.reps
          improved = true
        }
        if (set.durationSec !== null && (best.durationSec === null || set.durationSec > best.durationSec)) {
          best.durationSec = set.durationSec
          improved = true
        }
        if (improved) best.date = session.date
        best.name = exercise.name
        bests.set(key, best)
      }
    }
  }
  return [...bests.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** The plan for a weekday from the editable schedule. */
export function planFromSchedule(schedule: readonly ScheduleDay[], weekday: number): DayFitnessPlan {
  const day = schedule.find((d) => d.weekday === weekday)
  if (!day) return { kind: 'rest', templateId: null, title: 'Rest' }
  return { kind: day.kind, templateId: day.kind === 'workout' ? day.templateId : null, title: day.title }
}

export interface Attendance {
  /** Planned workout days that had a finished workout. */
  completed: number
  /** Workout days in the plan (recovery and rest days are never counted). */
  planned: number
  /** Finished workouts on recovery or rest days (shown, but not needed). */
  extra: number
  percent: number
}

/**
 * Gym consistency over `dates`: finished workouts on planned workout days.
 * Recovery and rest days are left out, so they can never lower it. A
 * workout done on another day still counts towards that week's total, up to
 * the number planned.
 */
export function attendance(
  dates: readonly string[],
  planFor: (date: string) => DayFitnessPlan,
  workoutDates: ReadonlySet<string>,
): Attendance {
  let planned = 0
  let onPlan = 0
  let offPlan = 0
  for (const date of dates) {
    const isWorkout = planFor(date).kind === 'workout'
    if (isWorkout) planned += 1
    if (!workoutDates.has(date)) continue
    if (isWorkout) onPlan += 1
    else offPlan += 1
  }
  const completed = Math.min(planned, onPlan + offPlan)
  return { completed, planned, extra: Math.max(0, onPlan + offPlan - planned), percent: planned ? Math.round((completed / planned) * 100) : 0 }
}

// ── Finishing ───────────────────────────────────────────────────────────────

/** Sets that count (ticked done with something recorded), and sets with numbers that were never ticked. */
export function setCounts(session: Pick<WorkoutSession, 'exercises'>): { logged: number; unticked: number } {
  let logged = 0
  let unticked = 0
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      if (setHasData(set)) logged += 1
      else if (!set.done && (set.reps !== null || set.weightKg !== null || set.durationSec !== null)) unticked += 1
    }
  }
  return { logged, unticked }
}

// ── Monthly analytics ───────────────────────────────────────────────────────

/** `2026-12` for a date. */
export const monthOf = (date: string): string => date.slice(0, 7)

/** The month before `YYYY-MM`. */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

function daysInMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
}

export interface MonthWorkoutStats extends Attendance {
  month: string
  /** Days of the month counted: from the challenge start to today. */
  daysCounted: number
  /** Finished workouts in the month (planned or extra). */
  workouts: number
  setsLogged: number
  /** Sum of kg × reps over logged sets. */
  volumeKg: number
}

/**
 * Attendance and training volume for a calendar month, counting only days
 * from the challenge start up to today. Uses the plan each day actually had
 * (`planFor`), so a later schedule change doesn't rewrite past months.
 */
export function monthWorkoutStats(input: {
  month: string
  startDate: string
  today: string
  planFor: (date: string) => DayFitnessPlan
  sessions: readonly WorkoutSession[]
}): MonthWorkoutStats {
  const dates = daysInMonth(input.month).filter((d) => d >= input.startDate && d <= input.today)
  const inRange = new Set(dates)
  const finished = input.sessions.filter((s) => s.status === 'completed' && inRange.has(s.date))
  let setsLogged = 0
  let volumeKg = 0
  for (const session of finished) {
    for (const exercise of session.exercises) {
      for (const set of exercise.sets.filter(setHasData)) {
        setsLogged += 1
        volumeKg += (set.weightKg ?? 0) * (set.reps ?? 0)
      }
    }
  }
  return {
    ...attendance(dates, input.planFor, new Set(finished.map((s) => s.date))),
    month: input.month,
    daysCounted: dates.length,
    workouts: finished.length,
    setsLogged,
    volumeKg: Math.round(volumeKg),
  }
}

export interface StrengthPoint {
  date: string
  /** The heaviest logged set of that workout. */
  weightKg: number
  reps: number | null
}

export interface StrengthProgress {
  key: string
  name: string
  points: StrengthPoint[]
  first: StrengthPoint
  latest: StrengthPoint
  /** Latest top set − first top set (kg). */
  changeKg: number
  /** Heaviest top set per month, `YYYY-MM` → kg. */
  bestByMonth: Record<string, number>
}

/** Top set per workout for every weighted exercise, oldest first. Bodyweight and timed exercises are left out. */
export function strengthProgression(sessions: readonly WorkoutSession[]): StrengthProgress[] {
  const byKey = new Map<string, { name: string; points: StrengthPoint[] }>()
  const chronological = sessions.filter((s) => s.status === 'completed').sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const session of chronological) {
    for (const exercise of session.exercises) {
      const weighted = exercise.sets.filter((set) => setHasData(set) && set.weightKg !== null && set.weightKg > 0)
      if (!weighted.length) continue
      const top = weighted.reduce((best, set) =>
        (set.weightKg ?? 0) > (best.weightKg ?? 0) || ((set.weightKg ?? 0) === (best.weightKg ?? 0) && (set.reps ?? 0) > (best.reps ?? 0)) ? set : best,
      )
      const key = exerciseKey(exercise.name)
      const entry = byKey.get(key) ?? { name: exercise.name, points: [] }
      entry.name = exercise.name
      entry.points.push({ date: session.date, weightKg: top.weightKg ?? 0, reps: top.reps })
      byKey.set(key, entry)
    }
  }
  return [...byKey.entries()]
    .map(([key, { name, points }]) => {
      const first = points[0] as StrengthPoint
      const latest = points.at(-1) as StrengthPoint
      const bestByMonth: Record<string, number> = {}
      for (const p of points) bestByMonth[monthOf(p.date)] = Math.max(bestByMonth[monthOf(p.date)] ?? 0, p.weightKg)
      return { key, name, points, first, latest, changeKg: Math.round((latest.weightKg - first.weightKg) * 100) / 100, bestByMonth }
    })
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name))
}

export interface PersonalBestEvent {
  date: string
  key: string
  name: string
  metric: 'weight' | 'reps' | 'time'
  previous: number
  value: number
  /** Reps done at the new heaviest weight. */
  reps: number | null
}

/**
 * Every time a personal best was beaten, newest first. The first time an
 * exercise is logged sets the baseline and is not an improvement.
 */
export function personalBestEvents(sessions: readonly WorkoutSession[]): PersonalBestEvent[] {
  const best = new Map<string, { weight: number | null; reps: number | null; time: number | null }>()
  const events: PersonalBestEvent[] = []
  const chronological = sessions.filter((s) => s.status === 'completed').sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const session of chronological) {
    for (const exercise of session.exercises) {
      const sets = exercise.sets.filter(setHasData)
      if (!sets.length) continue
      const key = exerciseKey(exercise.name)
      const before = best.get(key)
      const top = Math.max(0, ...sets.map((s) => s.weightKg ?? 0))
      const topReps = Math.max(0, ...sets.filter((s) => (s.weightKg ?? 0) === top).map((s) => s.reps ?? 0))
      const maxReps = Math.max(0, ...sets.map((s) => s.reps ?? 0))
      const maxTime = Math.max(0, ...sets.map((s) => s.durationSec ?? 0))
      const next = {
        weight: top > 0 ? Math.max(top, before?.weight ?? 0) : (before?.weight ?? null),
        reps: maxReps > 0 ? Math.max(maxReps, before?.reps ?? 0) : (before?.reps ?? null),
        time: maxTime > 0 ? Math.max(maxTime, before?.time ?? 0) : (before?.time ?? null),
      }
      if (before) {
        const base = { date: session.date, key, name: exercise.name }
        if (top > 0 && before.weight !== null && top > before.weight) events.push({ ...base, metric: 'weight', previous: before.weight, value: top, reps: topReps || null })
        else if (maxReps > 0 && before.reps !== null && maxReps > before.reps) events.push({ ...base, metric: 'reps', previous: before.reps, value: maxReps, reps: null })
        if (maxTime > 0 && before.time !== null && maxTime > before.time) events.push({ ...base, metric: 'time', previous: before.time, value: maxTime, reps: null })
      }
      best.set(key, next)
    }
  }
  return events.reverse()
}

// ── Cross-device clashes ────────────────────────────────────────────────────

/**
 * Two devices started a workout at the same time (only one may be in
 * progress). The workout already on the server stays active; this device's
 * unsynced one is saved as finished — with everything logged in it — so
 * nothing is lost. Returns true when the state changed.
 */
export function resolveActiveWorkoutClash(
  sessions: WorkoutSession[],
  isSynced: (sessionId: string) => boolean,
  nowMs: number,
  nowIso: string,
): boolean {
  const active = sessions.filter((s) => s.status === 'in_progress')
  if (active.length < 2) return false
  const keep = active.find((s) => isSynced(s.id))
  if (!keep) return false
  let changed = false
  for (const s of active) {
    if (s.id === keep.id || isSynced(s.id)) continue
    s.activeMs = Math.min(sessionElapsedMs(s, nowMs), MAX_WORKOUT_MS)
    s.runningSince = null
    s.status = 'completed'
    s.finishedAt = nowIso
    s.notes = [s.notes, 'Saved as finished: another device already had a workout in progress.'].filter(Boolean).join('\n')
    s.updatedAt = nowIso
    changed = true
  }
  return changed
}
