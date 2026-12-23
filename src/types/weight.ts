/** Body-weight types. Maps to `weight_history` in `supabase/migrations`. */

export interface WeightEntry {
  id: string
  /** ISO date of the weigh-in (one per day). */
  date: string
  weightKg: number
  note: string
  createdAt: string
  updatedAt: string
}

export interface WeightState {
  entries: WeightEntry[]
}

export interface PeriodAverage {
  /** First day of the week (Monday) or month (`YYYY-MM-01`). */
  start: string
  label: string
  averageKg: number
  entries: number
  /** Change from the previous period's average, or null for the first one. */
  changeKg: number | null
}
