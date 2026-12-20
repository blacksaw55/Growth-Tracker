/**
 * Dashboard domain types.
 *
 * Union values deliberately mirror the CHECK constraints in
 * `supabase/migrations` so a later stage can map rows to these shapes 1:1.
 */
export type { ProgressSummary } from './common'

/** Matches `daily_habits.category`. */
export type ScheduleCategory = 'routine' | 'fitness' | 'nutrition' | 'work' | 'learning' | 'rest'

/** Matches `meals.meal_type` (minus the free-form `other`). */
export type MealType = 'pre_workout' | 'breakfast' | 'lunch' | 'evening_snack' | 'dinner' | 'before_bed'

/** A schedule entry that mirrors a meal card, so ticking one ticks both. */
export interface ScheduleLink {
  kind: 'meal'
  mealId: string
}

export interface UserProfile {
  name: string
  startWeightKg: number
  currentWeightKg: number
  targetWeightKg: number
}

export interface Challenge {
  /** ISO date (YYYY-MM-DD) the challenge started. */
  startDate: string
  currentDay: number
  totalDays: number
}

export interface ScheduleItem {
  id: string
  /** 24-hour time, `HH:mm`. */
  time: string
  /** Optional end time (`HH:mm`) for blocks such as study slots. */
  until?: string
  title: string
  category: ScheduleCategory
  completed: boolean
  link?: ScheduleLink
}

export type ScheduleTemplate = Omit<ScheduleItem, 'completed'>

export interface Meal {
  id: string
  type: MealType
  label: string
  /** 24-hour time, `HH:mm`. */
  time: string
  items: string[]
  calories: number
  proteinG: number
  completed: boolean
}

export type MealTemplate = Omit<Meal, 'completed'>

/** What was ticked on one day. Persisted per date. */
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

export interface NutritionSummary {
  caloriesConsumed: number
  calorieTarget: number
  caloriesPlanned: number
  proteinConsumed: number
  proteinTarget: number
  proteinPlanned: number
}
