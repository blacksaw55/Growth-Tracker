/**
 * Learning module types. Field names line up with `learning_topics`,
 * `learning_sessions` and `study_slots` in `supabase/migrations`.
 */

export type Priority = 'high' | 'medium' | 'low'
export type TopicStatus = 'not_started' | 'in_progress' | 'completed'

export interface LearningMonth {
  number: number
  title: string
  summary: string
}

/** A roadmap task. Seeded topics come from `data/learningRoadmap.ts`; custom ones are user-created. */
export interface LearningTopic {
  id: string
  /** 1–4 */
  month: number
  /** 1–4 */
  week: number
  /** Position inside its week. */
  order: number
  title: string
  description: string
  estimatedMinutes: number
  priority: Priority
  /** ISO timestamp, or null while not completed. */
  completedAt: string | null
  notes: string
  isCustom: boolean
  createdAt: string
  updatedAt: string
}

export type SessionSource = 'timer' | 'manual'

/** Actual time studied. Recorded by the timer or logged manually. */
export interface StudySession {
  id: string
  topicId: string | null
  /** ISO date (YYYY-MM-DD) the session counts towards. */
  date: string
  /** ISO timestamp. */
  startedAt: string
  durationSeconds: number
  source: SessionSource
}

export type StudySlotKind = 'study' | 'revision' | 'project' | 'review'

/** A recurring weekly study window. */
export interface StudySlot {
  id: string
  /** JS weekday: 0 = Sunday … 6 = Saturday. */
  weekday: number
  /** `HH:mm`, 24-hour. */
  start: string
  /** `HH:mm`, 24-hour, after `start`. */
  end: string
  kind: StudySlotKind
  label: string
}

export type TimerStatus = 'idle' | 'running' | 'paused'

export interface StudyTimerState {
  status: TimerStatus
  topicId: string | null
  /** ISO timestamp of the first start. */
  startedAt: string | null
  /** Epoch ms when the current running stretch began (null unless running). */
  runningSince: number | null
  /** Time banked from earlier running stretches. */
  accumulatedMs: number
}

/** Everything the learning store persists. */
export interface LearningState {
  topics: LearningTopic[]
  sessions: StudySession[]
  schedule: StudySlot[]
  timer: StudyTimerState
  /** ISO date → topic id: which topic was "today's task" on that day. */
  dailyAssignments: Record<string, string>
}

export interface TopicInput {
  title: string
  description: string
  month: number
  week: number
  estimatedMinutes: number
  priority: Priority
}

export interface LearningFilters {
  month: number | 'all'
  week: number | 'all'
  status: TopicStatus | 'all'
}

export interface TopicProgress {
  status: TopicStatus
  studiedSeconds: number
  /** 100 when completed; otherwise studied time vs. estimate, capped at 99. */
  percent: number
}
