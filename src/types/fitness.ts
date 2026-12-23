/**
 * Fitness module types. Field names line up with `workout_templates`,
 * `workout_sessions`, `exercises` and `exercise_sets` in `supabase/migrations`.
 */

/** `reps` = sets × reps × kg (bench press); `time` = held for seconds (plank). */
export type ExerciseKind = 'reps' | 'time'

/** An exercise inside a workout template (the plan, not a performance). */
export interface Exercise {
  id: string
  name: string
  kind: ExerciseKind
  /** Planned number of sets. */
  sets: number
  /** Rep range for `reps` exercises (e.g. 8–12). */
  repMin: number
  repMax: number
  /** Target hold per set, in seconds, for `time` exercises. */
  durationSec: number
  notes: string
}

/** A reusable workout, e.g. "Upper Body A". Editing it never changes logged sessions. */
export interface WorkoutTemplate {
  id: string
  name: string
  /** Short description, e.g. "Chest, back, shoulders, arms". */
  focus: string
  exercises: Exercise[]
  updatedAt: string
}

/** What a weekday is for. Only `workout` days count towards gym consistency. */
export type DayKind = 'workout' | 'recovery' | 'rest'

/** One row of the editable weekly schedule. */
export interface ScheduleDay {
  /** `day-<weekday>` */
  id: string
  /** JS weekday: 0 = Sunday … 6 = Saturday. */
  weekday: number
  kind: DayKind
  /** Template used on `workout` days. */
  templateId: string | null
  /** Shown for recovery and rest days, e.g. "Recovery & walking". */
  title: string
}

/** The plan pinned for one calendar date, so later schedule edits don't rewrite history. */
export interface DayFitnessPlan {
  kind: DayKind
  templateId: string | null
  title: string
}

/** One performed set. Values are what you actually did; nothing is prescribed. */
export interface ExerciseSet {
  id: string
  reps: number | null
  weightKg: number | null
  durationSec: number | null
  done: boolean
}

/** An exercise as performed in one session (a copy of the template exercise at the time). */
export interface SessionExercise {
  id: string
  name: string
  kind: ExerciseKind
  targetSets: number
  repMin: number
  repMax: number
  targetDurationSec: number
  sets: ExerciseSet[]
  completed: boolean
  notes: string
}

export type WorkoutStatus = 'in_progress' | 'completed'

export interface WorkoutSession {
  id: string
  /** ISO date (challenge time zone) the workout counts towards: the day it was started. */
  date: string
  templateId: string | null
  title: string
  status: WorkoutStatus
  /** ISO timestamp. */
  startedAt: string
  finishedAt: string | null
  /** Epoch ms the clock last resumed; `null` while paused or finished. */
  runningSince: number | null
  /** Active (unpaused) time banked so far, in ms. */
  activeMs: number
  exercises: SessionExercise[]
  notes: string
  /** Ticked as done from the dashboard without logging sets. */
  quick: boolean
  updatedAt: string
}

export interface FitnessState {
  templates: WorkoutTemplate[]
  schedule: ScheduleDay[]
  sessions: WorkoutSession[]
  dayPlans: Record<string, DayFitnessPlan>
  /** Dates on which the recovery activity (walk / mobility) was done. */
  recoveryDone: string[]
}

export interface ExerciseInput {
  name: string
  kind: ExerciseKind
  sets: number
  repMin: number
  repMax: number
  durationSec: number
  notes: string
}

/** Best performance for one exercise across all finished workouts. */
export interface PersonalBest {
  key: string
  name: string
  kind: ExerciseKind
  /** Heaviest weight lifted (reps exercises), with the reps done at it. */
  weightKg: number | null
  repsAtWeight: number | null
  /** Most reps in one set. */
  maxReps: number | null
  /** Longest hold (time exercises). */
  durationSec: number | null
  date: string
}

export interface PreviousPerformance {
  date: string
  sets: ExerciseSet[]
}
