/**
 * Personal transformation records (Stage 5.2): goals you set yourself,
 * milestone and final reviews, body measurements, progress photo details and
 * weekly reflections. Maps to `challenge_goals`, `challenge_reviews`,
 * `body_measurements`, `progress_photos` and `weekly_reflections`.
 *
 * Weight, protein, calorie, water and study targets are NOT here: they stay
 * in Settings, with their own dated history (`Preferences.goalHistory`).
 */

export type GoalArea = 'learning' | 'fitness' | 'body' | 'nutrition' | 'personal'
/** How a goal is judged. */
export type GoalKind = 'increase' | 'decrease' | 'range' | 'complete' | 'consistency' | 'milestone'
/** Where its number comes from. `manual` = you log it; the rest is worked out from your records. */
export type GoalMeasure =
  | 'manual' | 'studyHours' | 'topics' | 'roadmap' | 'attendance' | 'workoutsPerWeek' | 'strength' | 'measurement' | 'meals'
export type GoalPriority = 'high' | 'medium' | 'low'

/** What a goal asked for from one date on. */
export interface GoalTarget {
  target: number | null
  /** Upper end, for "stay within a range". */
  targetMax: number | null
  deadline: string | null
}

export interface ChallengeGoal {
  id: string
  area: GoalArea
  kind: GoalKind
  measure: GoalMeasure
  /** Exercise name (`strength`) or body part (`measurement`). */
  ref: string
  title: string
  description: string
  unit: string
  /** Null = not known. Never filled in for you. */
  startValue: number | null
  /** The start value was typed in, not taken from a record. */
  startIsManual: boolean
  startDate: string
  priority: GoalPriority
  notes: string
  /** The target as first set. Never changes. */
  original: GoalTarget
  /** Date → the target from then on (includes the original). */
  history: Record<string, GoalTarget>
  /** Date → the value you logged. Consistency goals: 1 = done that day. */
  progress: Record<string, number>
  /** For completion goals and milestones: the day you ticked it. */
  completedOn: string | null
  /** You decided to stop working on it. */
  dropped: boolean
  createdAt: string
  updatedAt: string
}

export type ReviewKind = 'milestone' | 'final'
/** The numbers as they were when a review was saved. */
export interface ReviewSnapshot {
  takenAt: string
  from: string
  to: string
  metrics: Record<string, number | null>
  goalsAchieved: string[]
}

export interface ChallengeReview {
  /** `day-30` or `final`: one of each, on every device. */
  id: string
  kind: ReviewKind
  day: number
  answers: Record<string, string>
  /** Set only when you mark it reviewed. */
  reviewedAt: string | null
  snapshot: ReviewSnapshot | null
  createdAt: string
  updatedAt: string
}

export type LengthUnit = 'cm' | 'in'

export interface BodyMeasurement {
  id: string
  date: string
  /** HH:MM, optional. */
  time: string | null
  /** The unit these values were typed in; they are stored exactly as typed. */
  unit: LengthUnit
  /** Part → value. Only what was measured. `bodyFat` is a percentage. `custom:Name` = your own. */
  values: Record<string, number>
  conditions: string
  notes: string
  createdAt: string
  updatedAt: string
}

export type PhotoView = 'front' | 'side' | 'back' | 'custom'

/** Details only. The picture itself lives in private storage, never here. */
export interface ProgressPhoto {
  id: string
  date: string
  view: PhotoView
  /** Name of a custom view. */
  label: string
  caption: string
  notes: string
  measurementId: string | null
  /** The stored file; a replacement gets a new one. */
  fileId: string
  width: number
  height: number
  bytes: number
  /** SHA-256 of the processed picture, to spot the same photo added twice. */
  hash: string
  /** The file is confirmed in your private cloud storage. */
  uploaded: boolean
  createdAt: string
  updatedAt: string
}

export interface WeeklyReflection {
  /** `week-<Monday>`: one per week, on every device. */
  id: string
  weekStart: string
  answers: Record<string, string>
  /** 1–5. */
  ratings: Record<string, number>
  createdAt: string
  updatedAt: string
}

export interface JourneyState {
  goals: ChallengeGoal[]
  reviews: ChallengeReview[]
  measurements: BodyMeasurement[]
  photos: ProgressPhoto[]
  reflections: WeeklyReflection[]
}

export const emptyJourney = (): JourneyState => ({ goals: [], reviews: [], measurements: [], photos: [], reflections: [] })
