/**
 * Study planner: turns the roadmap, your study slots and what you have
 * actually studied into a day-by-day plan. Pure functions only — no Vue, no
 * storage — so the same logic can later run on the server.
 *
 * Rules
 * - A topic is never planned before its roadmap week starts (or before a
 *   date you postponed it to). Weeks fit the weekly schedule, so free slot
 *   time inside a week is flex time for catch-up, revision and interview drills.
 * - Each day is filled slot by slot, in roadmap order, and never beyond the
 *   day's slots. Large topics are split across days; fragments shorter than
 *   15 minutes are not created.
 * - Planned time and actual time are separate: plans come from estimates,
 *   progress comes from recorded sessions. Unfinished work simply stays in the
 *   queue and is carried forward; nothing is ever marked complete for you.
 * - Today's plan is pinned when the day starts (see the learning store), so
 *   studying or completing a topic doesn't reshuffle today. Tomorrow onwards
 *   assumes today's plan gets done; if it doesn't, tomorrow's re-plan carries it.
 */
import type {
  DayKind,
  LearningTopic,
  PlanItem,
  PlannedChunk,
  PlannedDay,
  SessionBreakdown,
  SessionPart,
  StudySession,
  StudySlot,
  StudySlotKind,
} from '@/types/learning'
import { addDaysISO, diffInDays, minutesBetween, weekdayOf } from '@/utils/date'

export const MIN_CHUNK_MINUTES = 15
/** How far ahead the planner looks when the roadmap is behind. */
const MAX_HORIZON_DAYS = 400
/** A planned block counts as missed if less than this share of it was studied that day. */
const MISSED_THRESHOLD = 0.5
const CARRY_LOOKBACK_DAYS = 21

// ── Session breakdown ───────────────────────────────────────────────────────

export const SESSION_PART_LABEL: Record<SessionPart, string> = {
  concept: 'Concept learning',
  practical: 'Practical coding',
  interview: 'Interview preparation',
  revision: 'Revision & notes',
}

/**
 * Relative weights per slot kind. `study` is the default 90-minute split:
 * 25 concept · 35 practical · 20 interview · 10 revision.
 */
const PART_WEIGHTS: Record<StudySlotKind, Record<SessionPart, number>> = {
  study: { concept: 25, practical: 35, interview: 20, revision: 10 },
  project: { concept: 15, practical: 50, interview: 15, revision: 10 },
  revision: { concept: 15, practical: 20, interview: 25, revision: 30 },
  review: { concept: 10, practical: 20, interview: 25, revision: 35 },
}
const PART_ORDER: readonly SessionPart[] = ['concept', 'practical', 'interview', 'revision']

/**
 * Splits a block of study time into parts, scaled from the 90-minute default
 * and rounded to 5 minutes. Short blocks drop interview prep (< 30 min) and
 * become concept + practical only (< 20 min).
 */
export function sessionBreakdown(minutes: number, kind: StudySlotKind = 'study'): SessionBreakdown {
  const total = Math.max(0, Math.round(minutes))
  if (total === 0) return []
  if (total < 20) {
    const concept = Math.floor(total / 2)
    return [
      ...(concept > 0 ? [{ part: 'concept' as const, minutes: concept }] : []),
      { part: 'practical', minutes: total - concept },
    ]
  }

  const parts = PART_ORDER.filter((p) => total >= 30 || p !== 'interview')
  const weights = PART_WEIGHTS[kind]
  const weightSum = parts.reduce((sum, p) => sum + weights[p], 0)
  const split = parts.map((part) => ({
    part,
    minutes: Math.max(5, Math.round((total * weights[part]) / weightSum / 5) * 5),
  }))

  // Rounding drift goes to (or comes from) the largest part.
  const drift = total - split.reduce((sum, s) => sum + s.minutes, 0)
  const largest = split.reduce((a, b) => (b.minutes > a.minutes ? b : a))
  largest.minutes += drift
  return split.filter((s) => s.minutes > 0)
}

// ── Planner ─────────────────────────────────────────────────────────────────

export interface PlannerInput {
  /** Roadmap order (month → week → order). */
  topics: readonly LearningTopic[]
  sessions: readonly StudySession[]
  slots: readonly StudySlot[]
  startDate: string
  totalDays: number
  coreDays: number
  today: string
  /** Plans pinned for earlier days and today (date → items). */
  pinnedPlans: Readonly<Record<string, readonly PlanItem[]>>
  skippedDates: ReadonlySet<string>
  /** Topic id → first date it may be planned again. */
  deferrals: Readonly<Record<string, string>>
  /** Date (in the challenge time zone) a topic was completed, or null. */
  completedOn: (topic: LearningTopic) => string | null
  /** 0-based roadmap week of a topic, used for its earliest start date. */
  weekIndex: (topic: LearningTopic) => number
}

export interface PlannerResult {
  /** Today's blocks: the pinned plan, or a fresh plan if none is pinned yet. */
  todayItems: PlanItem[]
  /** Today, then every following day up to the challenge end (and further while work remains). */
  days: PlannedDay[]
  /** Last date with planned work, or null when nothing is pending. */
  finishDate: string | null
  /** Minutes that do not fit within the planning horizon. */
  unplannedMinutes: number
}

interface QueueEntry {
  topic: LearningTopic
  remaining: number
  earliest: string
  completedToday: boolean
}

function dayKind(challengeDay: number, coreDays: number, totalDays: number): DayKind {
  if (challengeDay < 1) return 'before-start'
  if (challengeDay <= coreDays) return 'core'
  if (challengeDay <= totalDays) return 'buffer'
  return 'after-end'
}

export function buildPlan(input: PlannerInput): PlannerResult {
  const { today } = input
  const slotsByWeekday: StudySlot[][] = Array.from({ length: 7 }, () => [])
  for (const slot of [...input.slots].sort((a, b) => a.start.localeCompare(b.start))) slotsByWeekday[slot.weekday]?.push(slot)
  const slotById = new Map(input.slots.map((s) => [s.id, s]))
  const capacityOf = (date: string) =>
    (slotsByWeekday[weekdayOf(date)] ?? []).reduce((sum, s) => sum + minutesBetween(s.start, s.end), 0)

  // Actual time, split into "before today" and "today".
  const secondsBefore = new Map<string, number>()
  const secondsToday = new Map<string, number>()
  const studiedDates = new Map<string, Set<string>>()
  const studiedOn = new Map<string, number>() // `${topicId}|${date}` → seconds
  for (const s of input.sessions) {
    if (!s.topicId) continue
    const bucket = s.date < today ? secondsBefore : s.date === today ? secondsToday : null
    bucket?.set(s.topicId, (bucket.get(s.topicId) ?? 0) + s.durationSeconds)
    if (s.date < today) {
      const dates = studiedDates.get(s.topicId) ?? new Set<string>()
      dates.add(s.date)
      studiedDates.set(s.topicId, dates)
    }
    const key = `${s.topicId}|${s.date}`
    studiedOn.set(key, (studiedOn.get(key) ?? 0) + s.durationSeconds)
  }

  // Queue of work still to plan, in roadmap order.
  const queue: QueueEntry[] = []
  for (const topic of input.topics) {
    const done = input.completedOn(topic)
    if (done !== null && done < today) continue
    const studied = Math.floor((secondsBefore.get(topic.id) ?? 0) / 60)
    const left = topic.estimatedMinutes - studied
    const roadmapStart = addDaysISO(input.startDate, input.weekIndex(topic) * 7)
    const deferred = input.deferrals[topic.id]
    queue.push({
      topic,
      // Studied past the estimate but not completed: plan a short wrap-up.
      remaining: left >= MIN_CHUNK_MINUTES ? left : Math.min(topic.estimatedMinutes, MIN_CHUNK_MINUTES),
      earliest: deferred && deferred > roadmapStart ? deferred : roadmapStart,
      completedToday: done === today,
    })
  }

  function fillDay(date: string, allowCompletedToday = false): PlanItem[] {
    const items: PlanItem[] = []
    for (const slot of slotsByWeekday[weekdayOf(date)] ?? []) {
      let capacity = minutesBetween(slot.start, slot.end)
      while (capacity > 0) {
        const entry = queue.find(
          (e) => e.remaining > 0 && e.earliest <= date && (allowCompletedToday || !e.completedToday),
        )
        if (!entry) break
        const minutes = Math.min(capacity, entry.remaining)
        if (minutes < MIN_CHUNK_MINUTES && entry.remaining > minutes) break
        items.push({ topicId: entry.topic.id, minutes, slotId: slot.id })
        entry.remaining -= minutes
        capacity -= minutes
      }
    }
    return items
  }

  // ── Today ──
  const pinned = input.pinnedPlans[today]
  const known = new Set(queue.map((e) => e.topic.id))
  let todayItems: PlanItem[]
  if (input.skippedDates.has(today)) {
    todayItems = []
  } else if (pinned) {
    todayItems = pinned.filter((i) => known.has(i.topicId) && i.minutes > 0).map((i) => ({ ...i }))
  } else {
    // A fresh plan never picks topics already completed today (they stay
    // listed only when they were part of today's pinned plan).
    const before = new Map(queue.map((e) => [e, e.remaining]))
    todayItems = fillDay(today, false)
    for (const [entry, remaining] of before) entry.remaining = remaining // restored; consumed below
  }

  // After today: assume today's plan is done (or what was actually studied, if more).
  const plannedToday = new Map<string, number>()
  for (const item of todayItems) plannedToday.set(item.topicId, (plannedToday.get(item.topicId) ?? 0) + item.minutes)
  for (const entry of queue) {
    if (entry.completedToday) {
      entry.remaining = 0
      continue
    }
    const usedToday = Math.max(plannedToday.get(entry.topic.id) ?? 0, Math.floor((secondsToday.get(entry.topic.id) ?? 0) / 60))
    const left = entry.remaining - usedToday
    entry.remaining = left <= 0 ? 0 : Math.max(left, MIN_CHUNK_MINUTES)
  }

  // ── Future days ──
  const planByDate = new Map<string, PlanItem[]>([[today, todayItems]])
  const endDate = addDaysISO(input.startDate, input.totalDays - 1)
  let date = today
  for (let i = 1; i <= MAX_HORIZON_DAYS; i++) {
    date = addDaysISO(today, i)
    const pending = queue.some((e) => e.remaining > 0)
    if (!pending && date > endDate) break
    planByDate.set(date, input.skippedDates.has(date) ? [] : fillDay(date, false))
  }

  // ── Display details ──
  const planDatesByTopic = new Map<string, string[]>()
  for (const [d, items] of planByDate) {
    for (const item of items) {
      const dates = planDatesByTopic.get(item.topicId) ?? []
      if (dates.at(-1) !== d) dates.push(d)
      planDatesByTopic.set(item.topicId, dates)
    }
  }

  const lookbackFrom = addDaysISO(today, -CARRY_LOOKBACK_DAYS)
  const carriedFrom = new Map<string, string>()
  for (const [d, items] of Object.entries(input.pinnedPlans).sort(([a], [b]) => a.localeCompare(b))) {
    if (d >= today || d < lookbackFrom) continue
    for (const item of items) {
      if (carriedFrom.has(item.topicId)) continue
      const studied = (studiedOn.get(`${item.topicId}|${d}`) ?? 0) / 60
      if (studied < item.minutes * MISSED_THRESHOLD) carriedFrom.set(item.topicId, d)
    }
  }

  const days: PlannedDay[] = []
  let finishDate: string | null = null
  for (const [d, items] of planByDate) {
    const challengeDay = diffInDays(input.startDate, d) + 1
    const chunks: PlannedChunk[] = items.map((item) => {
      const prior = studiedDates.get(item.topicId)?.size ?? 0
      const planDates = planDatesByTopic.get(item.topicId) ?? [d]
      const kind = (item.slotId ? slotById.get(item.slotId)?.kind : undefined) ?? 'study'
      return {
        ...item,
        part: prior + planDates.indexOf(d) + 1,
        parts: prior + planDates.length,
        carriedFrom: carriedFrom.get(item.topicId) ?? null,
        breakdown: sessionBreakdown(item.minutes, kind),
      }
    })
    if (chunks.length) finishDate = d
    days.push({
      date: d,
      challengeDay,
      kind: dayKind(challengeDay, input.coreDays, input.totalDays),
      skipped: input.skippedDates.has(d),
      capacityMinutes: capacityOf(d),
      plannedMinutes: chunks.reduce((sum, c) => sum + c.minutes, 0),
      chunks,
    })
  }

  return {
    todayItems,
    days,
    finishDate,
    unplannedMinutes: queue.reduce((sum, e) => sum + e.remaining, 0),
  }
}
