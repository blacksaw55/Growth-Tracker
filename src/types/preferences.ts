/** User-level settings. Maps to `public.profiles` in Supabase. */
export interface Preferences {
  profileName: string
  /** ISO date (YYYY-MM-DD) the 120-day challenge started. */
  challengeStartDate: string
  challengeLengthDays: number
  startWeightKg: number
  targetWeightKg: number
  /** Optional daily calorie target (kcal). `null` until maintenance calories are known. */
  calorieTarget: number | null
  /** Daily protein target (g). */
  proteinTargetG: number
  /** IANA time zone that decides what "today" is. Default `Asia/Kolkata`. */
  timeZone: string
  /** Weekly study-time goal in minutes (≤ the weekly study schedule). */
  weeklyGoalMinutes: number
  /** Roadmap topics to finish per week. */
  weeklyTopicGoal: number
  /** Vegetarian by default; eggs only when turned on. */
  eggsEnabled: boolean
  /** Foods you don't want in planned meals (they are swapped for an alternative). */
  excludedFoodIds: string[]
  /** Include optional meals (morning snack, 9:45 PM snack, dates) in the shopping list. */
  groceryIncludeOptional: boolean
  /** Daily water target (ml). */
  waterTargetMl: number
  /** Every set of goals, by the date it applied from. See `services/goals.ts`. */
  goalHistory: GoalHistory
}

/** The goals progress is measured against, as they were from one date on. */
export interface GoalVersion {
  proteinTargetG: number
  calorieTarget: number | null
  waterTargetMl: number
  weeklyGoalMinutes: number
  weeklyTopicGoal: number
  startWeightKg: number
  targetWeightKg: number
  challengeStartDate: string
  challengeLengthDays: number
}

/** ISO date the goals applied from → the goals. */
export type GoalHistory = Record<string, GoalVersion>

/** Stage 3.1 – 4 shape (storage version 4, before goal history). */
export type PreferencesV4 = Omit<Preferences, 'goalHistory'>

/** Stage 3 shape (before the water target). */
export type PreferencesV3 = Omit<PreferencesV4, 'waterTargetMl'>

/** Preferences saved by Stage 2 (storage version 1). */
export interface PreferencesV1 {
  profileName: string
  challengeStartDate: string
  challengeLengthDays: number
  startWeightKg: number
  currentWeightKg: number
  targetWeightKg: number
  calorieTarget: number
  proteinTargetG: number
  workoutDays: number[]
}

/** Preferences saved by Stage 2.1 (storage version 2). */
export interface PreferencesV2 extends PreferencesV1 {
  timeZone: string
  weeklyGoalMinutes: number
  weeklyTopicGoal: number
}

export interface ChallengeSettings {
  challengeStartDate: string
  challengeLengthDays: number
  timeZone: string
  weeklyGoalMinutes: number
  weeklyTopicGoal: number
}

/** Body and nutrition goals edited together in Settings. */
export interface GoalSettings {
  startWeightKg: number
  targetWeightKg: number
  proteinTargetG: number
  calorieTarget: number | null
  eggsEnabled: boolean
  excludedFoodIds: string[]
  groceryIncludeOptional: boolean
  waterTargetMl: number
}
