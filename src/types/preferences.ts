/** User-level settings. Maps to `public.profiles` in Supabase (Stage 3). */
export interface Preferences {
  profileName: string
  /** ISO date (YYYY-MM-DD) the 120-day challenge started. */
  challengeStartDate: string
  challengeLengthDays: number
  startWeightKg: number
  currentWeightKg: number
  targetWeightKg: number
  /** Daily calorie target (kcal). */
  calorieTarget: number
  /** Daily protein target (g). */
  proteinTargetG: number
  /** Gym days as JS weekday numbers (0 = Sunday … 6 = Saturday). */
  workoutDays: number[]
  /** IANA time zone that decides what "today" is. Default `Asia/Kolkata`. */
  timeZone: string
  /** Weekly study-time goal in minutes (≤ the weekly study schedule). */
  weeklyGoalMinutes: number
  /** Roadmap topics to finish per week. */
  weeklyTopicGoal: number
}

/** Preferences saved by Stage 2 (storage version 1). */
export type PreferencesV1 = Omit<Preferences, 'timeZone' | 'weeklyGoalMinutes' | 'weeklyTopicGoal'>

export interface ChallengeSettings {
  challengeStartDate: string
  challengeLengthDays: number
  timeZone: string
  weeklyGoalMinutes: number
  weeklyTopicGoal: number
}

export type NutritionTargets = Pick<Preferences, 'calorieTarget' | 'proteinTargetG'>
