/**
 * Dashboard domain types.
 *
 * Union values deliberately mirror the CHECK constraints in
 * `supabase/migrations` so a later stage can map rows to these shapes 1:1.
 */
import type { MealSlotId } from './nutrition'

export type { ProgressSummary } from './common'

/** Matches `daily_habits.category`. */
export type ScheduleCategory = 'routine' | 'fitness' | 'nutrition' | 'work' | 'learning' | 'rest'

/**
 * A schedule entry whose completion lives in another store (single source of
 * truth): ticking it there or here is the same action.
 */
export type ScheduleLink =
  | { kind: 'meal'; slotId: MealSlotId }
  | { kind: 'workout' }
  | { kind: 'recovery' }

export interface UserProfile {
  name: string
  startWeightKg: number
  targetWeightKg: number
}

export type ChallengePhase = 'not-started' | 'core' | 'buffer' | 'finished'

export interface Challenge {
  /** ISO date (YYYY-MM-DD) the challenge started. */
  startDate: string
  /** ISO date of the last challenge day. */
  endDate: string
  /** Today's challenge day, clamped to 1…totalDays (for display). */
  currentDay: number
  /** Calendar days elapsed since the start, including today (0 before the start). Not task progress. */
  elapsedDays: number
  totalDays: number
  /** Days in the 16 core roadmap weeks (112). */
  coreDays: number
  /** Days after the core weeks for revision, catch-up and mock interviews. */
  bufferDays: number
  phase: ChallengePhase
}

export interface ScheduleItem {
  id: string
  /** 24-hour time, `HH:mm`. */
  time: string
  /** Optional end time (`HH:mm`) for blocks such as study slots. */
  until?: string
  title: string
  /** Secondary line, e.g. the topic planned in a study slot. */
  detail?: string
  category: ScheduleCategory
  completed: boolean
  link?: ScheduleLink
  /** Optional items (e.g. the 9:45 PM snack) never lower the completion percentage. */
  optional?: boolean
}

export type ScheduleTemplate = Omit<ScheduleItem, 'completed'>

/**
 * What was ticked on one day. Persisted per date. Meals and workouts are
 * tracked by the nutrition and fitness stores; `completedMealIds` only holds
 * ticks saved before Stage 3 (kept, not counted).
 */
export interface DailyLog {
  completedItemIds: string[]
  completedMealIds: string[]
}

export type DailyLogMap = Record<string, DailyLog>

/** One day of tracked activity — what the weekly overview aggregates. */
export interface DayActivity {
  /** ISO date (YYYY-MM-DD). */
  date: string
  learningMinutes: number
  workoutPlanned: boolean
  workoutCompleted: boolean
  mealsCompleted: number
  mealsPlanned: number
  tasksCompleted: number
  tasksPlanned: number
}

export interface WeekDay {
  /** ISO date (YYYY-MM-DD). */
  date: string
  /** Short weekday label, e.g. "Mon". */
  label: string
  isToday: boolean
  /** `null` for days outside the challenge so far (future, or before the start date). */
  activity: DayActivity | null
}

export interface WeeklySummary {
  learningMinutes: number
  learningTargetMinutes: number
  workouts: number
  workoutsPlanned: number
  dietConsistency: number
  completionPercent: number
  daysTracked: number
}

