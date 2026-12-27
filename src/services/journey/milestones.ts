/** Milestones of the challenge, and the numbers a review keeps. */
import { streaks, type DateRange } from '@/services/analytics'
import { addDaysISO, diffInDays } from '@/utils/date'
import type { ChallengeReview, ReviewSnapshot } from '@/types/journey'
import { lastDay, periodOf, type JourneyContext } from './context'
import { goalsAchievedBy } from './goals'

export interface Milestone {
  id: string
  day: number
  date: string
  title: string
  status: 'upcoming' | 'available' | 'reviewed'
  daysLeft: number
  review: ChallengeReview | null
}

/** Day 1, 7, every 30 days and the last day; fitted to the length of the challenge. */
export function milestoneDays(length: number): number[] {
  const days = [1, ...(length > 9 ? [7] : [])]
  // A monthly review right before the last day would only repeat the final one.
  for (let d = 30; d <= length - 5; d += 30) days.push(d)
  if (length > 1) days.push(length)
  return days
}

export function milestoneTitle(day: number, length: number): string {
  if (day === 1) return 'Starting baseline'
  if (day === length) return 'Final transformation report'
  if (day === 7) return 'First week review'
  if (day * 2 === length) return 'Halfway review'
  if (length - day === 30) return 'Final month preparation'
  return day === 30 ? 'First monthly review' : `Day ${day} review`
}

export function milestones(ctx: JourneyContext): Milestone[] {
  const { challenge, today } = ctx.source
  return milestoneDays(challenge.totalDays).map((day) => {
    const date = addDaysISO(challenge.startDate, day - 1)
    const id = `day-${day}`
    const review = ctx.journey.reviews.find((r) => r.id === id) ?? null
    return { id, day, date, title: milestoneTitle(day, challenge.totalDays), daysLeft: Math.max(0, diffInDays(today, date)), review, status: date > today ? 'upcoming' : review?.reviewedAt ? 'reviewed' : 'available' }
  })
}

/** The days a milestone looks back on: since the one before it. */
export function milestoneRange(ctx: JourneyContext, day: number): DateRange {
  const before = milestoneDays(ctx.source.challenge.totalDays).filter((d) => d < day).at(-1) ?? 0
  return { from: addDaysISO(ctx.source.challenge.startDate, before), to: addDaysISO(ctx.source.challenge.startDate, day - 1) }
}

export const METRIC_LABELS: Record<string, { label: string; unit: 'percent' | 'minutes' | 'count' | 'kg' | 'days' }> = {
  routine: { label: 'Daily routine', unit: 'percent' },
  studyMinutes: { label: 'Study time', unit: 'minutes' },
  topics: { label: 'Topics completed', unit: 'count' },
  workouts: { label: 'Workouts', unit: 'count' },
  attendance: { label: 'Planned workouts done', unit: 'percent' },
  personalBests: { label: 'Personal bests beaten', unit: 'count' },
  meals: { label: 'Meals eaten as planned', unit: 'percent' },
  proteinDays: { label: 'Protein target days', unit: 'percent' },
  waterDays: { label: 'Water target days', unit: 'percent' },
  weightKg: { label: 'Latest weigh-in', unit: 'kg' },
  longestStreak: { label: 'Longest routine streak', unit: 'days' },
}

/** Everything from Day 1 up to `to`. Null = nothing recorded for it. */
export function totalsUpTo(ctx: JourneyContext, to: string): Record<string, number | null> {
  const range = { from: ctx.source.challenge.startDate, to }
  const p = periodOf(ctx, range)
  const share = (g: { met: number; of: number }) => (g.of ? Math.round((g.met / g.of) * 100) : null)
  const weigh = [...ctx.source.weights].filter((w) => w.date <= to).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  return {
    routine: p.routinePercent,
    studyMinutes: Math.round(p.learning.minutes),
    topics: p.learning.topics,
    workouts: p.fitness.workouts,
    attendance: p.fitness.planned ? Math.round((p.fitness.completed / p.fitness.planned) * 100) : null,
    personalBests: p.fitness.personalBests.length,
    meals: p.nutrition.mealPercent,
    proteinDays: share(p.nutrition.protein),
    waterDays: share(p.nutrition.water),
    weightKg: weigh?.weightKg ?? null,
    longestStreak: streaks(ctx.days.filter((d) => d.date <= to)).longest,
  }
}

export function takeSnapshot(ctx: JourneyContext, to: string, takenAt: string): ReviewSnapshot {
  const end = to < lastDay(ctx) ? to : lastDay(ctx)
  return { takenAt, from: ctx.source.challenge.startDate, to: end, metrics: totalsUpTo(ctx, end), goalsAchieved: goalsAchievedBy(ctx, end) }
}

/** What records changed since a review was saved, for the same dates. The saved numbers stay as they are. */
export function snapshotChanges(ctx: JourneyContext, snapshot: ReviewSnapshot): { key: string; label: string; saved: number | null; now: number | null }[] {
  const range = { from: ctx.source.challenge.startDate, to: snapshot.to }
  if (range.from !== snapshot.from) return [{ key: 'start', label: 'The challenge start date', saved: null, now: null }]
  const now = totalsUpTo(ctx, snapshot.to)
  return Object.keys(METRIC_LABELS).filter((k) => k in snapshot.metrics && snapshot.metrics[k] !== now[k]).map((k) => ({ key: k, label: METRIC_LABELS[k]!.label, saved: snapshot.metrics[k] ?? null, now: now[k] ?? null }))
}

/** Days usually worth a photo, fitted to the challenge. */
export const photoCheckpoints = (length: number): number[] => [1, ...Array.from({ length: Math.floor(length / 15) }, (_, i) => (i + 1) * 15), length].filter((d, i, all) => d <= length && all.indexOf(d) === i)
