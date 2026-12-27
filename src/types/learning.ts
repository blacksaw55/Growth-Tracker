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
  /** Study guide written by the user (custom topics only; roadmap topics use the built-in guides). */
  guide?: TopicGuide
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

/** One block of planned study: part of a topic, inside a study slot. */
export interface PlanItem {
  topicId: string
  minutes: number
  /** Study slot it belongs to (null if the slot was removed later). */
  slotId: string | null
}

/** Everything the learning store persists (storage version 2). */
export interface LearningState {
  topics: LearningTopic[]
  sessions: StudySession[]
  schedule: StudySlot[]
  timer: StudyTimerState
  /**
   * ISO date → the plan pinned for that day. Today's plan is pinned when the
   * day starts so it doesn't shift while you study; past days are kept
   * (400 days) as history of what was planned, separate from actual sessions.
   */
  dailyPlans: Record<string, PlanItem[]>
  /** Days you chose to skip; their study time moves forward. */
  skippedDates: string[]
  /** Topic id → ISO date it may be scheduled from again ("postpone"). */
  deferrals: Record<string, string>
  /**
   * Earlier study schedules, keyed by the LAST date each one applied
   * (inclusive). A past date uses the first version whose key is on or after
   * it; dates after every key use the current `schedule`. So editing the
   * schedule never changes what past days had planned, even days the app
   * wasn't opened.
   */
  scheduleHistory: Record<string, StudySlot[]>
}

/** Learning store data saved by Stage 2.1 – 3.1 (storage version 2, before schedule history). */
export type LearningStateV2 = Omit<LearningState, 'scheduleHistory'>

/** Learning store data saved by Stage 2 (storage version 1). */
export interface LearningStateV1 extends Omit<LearningState, 'dailyPlans' | 'skippedDates' | 'deferrals' | 'scheduleHistory'> {
  dailyAssignments: Record<string, string>
}

export type SessionPart = 'concept' | 'practical' | 'interview' | 'revision'

/** How one block of study time is split. Minutes add up to the block length. */
export type SessionBreakdown = { part: SessionPart; minutes: number }[]

/** A planned block, with display details worked out by the planner. */
export interface PlannedChunk extends PlanItem {
  /** 1-based part number of this topic, and how many parts it takes in total. */
  part: number
  parts: number
  /** Earlier day on which this topic was planned but not studied, if any. */
  carriedFrom: string | null
  breakdown: SessionBreakdown
}

export type DayKind = 'before-start' | 'core' | 'buffer' | 'after-end'

/** The planner's view of one calendar day. */
export interface PlannedDay {
  date: string
  /** 1-based challenge day (may be ≤ 0 before the start or > total after the end). */
  challengeDay: number
  kind: DayKind
  skipped: boolean
  capacityMinutes: number
  plannedMinutes: number
  chunks: PlannedChunk[]
}

export interface TopicInput {
  title: string
  description: string
  month: number
  week: number
  estimatedMinutes: number
  priority: Priority
  /** Custom topics only; `undefined` removes the guide. Ignored for roadmap topics. */
  guide?: TopicGuide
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

// ── Study guides (static content for seeded topics) ───────────────────────

/** A learning resource. Only official / well-established documentation. */
export interface ResourceLink {
  title: string
  url: string
  /** Publisher, e.g. `MDN`, `TypeScript Handbook`, `React`, `Node.js`, `PostgreSQL`. */
  source: string
}

/** What to study for one roadmap topic and how to know it is done. */
export interface TopicGuide {
  objectives: string[]
  concepts: string[]
  resources: ResourceLink[]
  exercises: string[]
  interviewQuestions: string[]
  outcome: string
  completionCriteria: string[]
}

/** The small, progressive interview drill attached to each roadmap week. */
export interface InterviewDrill {
  /** One-line theme of the week's drill. */
  focus: string
  /** JavaScript or framework-specific questions to answer out loud. */
  questions: string[]
  /** A practical coding problem to implement without libraries. */
  codingProblem: string
  /** DSA fundamental of the week and one practice problem. */
  dsa: { topic: string; problem: ResourceLink }
  /** Project explanation practice prompt (STAR / 2-minute walkthrough). */
  projectPitch: string
}
