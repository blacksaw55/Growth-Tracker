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
}

export type NutritionTargets = Pick<Preferences, 'calorieTarget' | 'proteinTargetG'>
