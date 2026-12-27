/**
 * How goals are judged. Every number comes from a record or from what you
 * logged; a missing start stays missing. Changing a target keeps the
 * original one and the date of the change.
 */
import { setHasData, exerciseKey } from '@/services/fitness'
import type { ChallengeGoal, GoalTarget } from '@/types/journey'
import type { GoalVersion } from '@/types/preferences'
import { lastDay, type JourneyContext } from './context'
import { round3 } from './fields'
import { isPercentPart, partSeries } from './measurements'

export interface GoalPoint { date: string; value: number }
/** Averages move up and down, so they are judged at the deadline (or the end of the challenge), not the first time they touch the target. */
const isAverage = (g: ChallengeGoal): boolean => g.measure === 'attendance' || g.measure === 'workoutsPerWeek' || g.measure === 'meals'
const byDate = (record: Record<string, number>): GoalPoint[] => Object.entries(record).map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
const running = (points: GoalPoint[], start = 0): GoalPoint[] => {
  let total = start
  const out = new Map<string, number>()
  for (const p of points) out.set(p.date, (total += p.value))
  return [...out].map(([date, value]) => ({ date, value: round3(value) }))
}

/** The goal's value on every date it changed, oldest first. */
export function goalSeries(goal: ChallengeGoal, ctx: JourneyContext): GoalPoint[] {
  const { source, days } = ctx
  const from = goal.startDate
  const start = goal.startValue ?? 0
  const since = days.filter((d) => d.date >= from)
  switch (goal.measure) {
    case 'manual':
      return goal.kind === 'consistency' ? running(byDate(goal.progress).filter((p) => p.value > 0).map((p) => ({ date: p.date, value: 1 }))) : byDate(goal.progress)
    case 'studyHours':
      return running([...source.studySessions].filter((s) => s.date >= from).sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ date: s.date, value: s.durationSeconds / 3600 })), start)
    case 'topics':
    case 'roadmap': {
      const share = goal.measure === 'roadmap'
      const done = source.topics.map(source.completedOn).filter((d): d is string => d !== null && (share || d >= from)).sort()
      const points = running(done.map((date) => ({ date, value: 1 })), share ? 0 : start)
      return share ? points.map((p) => ({ date: p.date, value: Math.round((p.value / Math.max(1, source.topics.length)) * 100) })) : points
    }
    case 'attendance': {
      let planned = 0
      let done = 0
      return since.flatMap((d) => {
        // Today only counts once the workout is done.
        if (d.planKind !== 'workout' || (d.isToday && !d.workout)) return []
        planned += 1
        if (d.workout) done += 1
        return [{ date: d.date, value: Math.round((done / planned) * 100) }]
      })
    }
    case 'workoutsPerWeek': {
      let count = 0
      return since.map((d, i) => {
        if (d.workout) count += 1
        return { date: d.date, value: round3(Math.round((count / Math.max(1, (i + 1) / 7)) * 10) / 10) }
      })
    }
    case 'strength': {
      const key = exerciseKey(goal.ref)
      const tops = source.workouts.filter((w) => w.status === 'completed' && w.date >= from).flatMap((w) => {
        const weights = w.exercises.filter((e) => exerciseKey(e.name) === key).flatMap((e) => e.sets.filter(setHasData).map((s) => s.weightKg ?? 0))
        const top = Math.max(0, ...weights)
        return top > 0 ? [{ date: w.date, value: top }] : []
      })
      return tops.sort((a, b) => a.date.localeCompare(b.date))
    }
    case 'measurement':
      return partSeries(ctx.journey.measurements, goal.ref, goal.unit === 'in' ? 'in' : 'cm').filter((r) => r.date >= from).map(({ date, value }) => ({ date, value: round3(value) }))
    case 'meals': {
      let planned = 0
      let done = 0
      return since.flatMap((d) => {
        if (!d.nutrition?.mealsPlanned || d.isToday) return []
        planned += d.nutrition.mealsPlanned
        done += d.nutrition.mealsDone
        return [{ date: d.date, value: Math.round((done / planned) * 100) }]
      })
    }
  }
}

/** The target in force on a date. */
export function targetOn(goal: ChallengeGoal, date: string): GoalTarget {
  const from = Object.keys(goal.history).filter((d) => d <= date).sort().at(-1)
  return from ? (goal.history[from] as GoalTarget) : goal.original
}
export const targetChanges = (goal: ChallengeGoal): { date: string; target: GoalTarget }[] =>
  Object.keys(goal.history).sort().slice(1).map((date) => ({ date, target: goal.history[date] as GoalTarget }))

/** A target and the day it began to apply. '' = from the very start. */
interface Version<T> { from: string; target: T }
function targetVersions(goal: ChallengeGoal, asOf: string): Version<GoalTarget>[] {
  const dates = Object.keys(goal.history).filter((d) => d <= asOf).sort()
  if (dates[0] === undefined || dates[0] > goal.startDate) return [{ from: '', target: goal.original }, ...dates.map((from) => ({ from, target: goal.history[from] as GoalTarget }))]
  return dates.map((from, i) => ({ from: i ? from : '', target: goal.history[from] as GoalTarget }))
}
/** The same target again (only a deadline or another setting changed) is not a new one. */
const distinct = <T>(list: Version<T>[], same: (a: T, b: T) => boolean): Version<T>[] => list.filter((v, i) => !i || !same(v.target, list[i - 1]!.target))

/**
 * For every target: the day it was met while it applied, or null. Progress made
 * under an earlier target counts from the day the new one began, never before.
 */
function metOn<T>(versions: Version<T>[], points: readonly GoalPoint[], meets: (value: number, t: T) => boolean, standing = (before: readonly GoalPoint[]): number | undefined => before.at(-1)?.value): (string | null)[] {
  return versions.map(({ from, target }, i) => {
    const until = versions[i + 1]?.from
    const before = from ? standing(points.filter((p) => p.date < from)) : undefined
    if (before !== undefined && meets(before, target)) return from
    return points.find((p) => p.date >= from && (until === undefined || p.date < until) && meets(p.value, target))?.date ?? null
  })
}

const meets = (goal: ChallengeGoal, value: number, t: GoalTarget): boolean => {
  if (t.target === null) return false
  if (goal.kind === 'decrease') return value <= t.target
  if (goal.kind === 'range') return value >= t.target && value <= (t.targetMax ?? t.target)
  return value >= t.target
}

export type GoalState = 'achieved' | 'active' | 'overdue' | 'dropped'
export interface GoalStatus {
  goal: ChallengeGoal
  state: GoalState
  /** Latest value on or before the date asked for. Null = nothing recorded. */
  value: number | null
  valueDate: string | null
  start: { value: number; from: 'typed' | 'record'; date: string } | null
  target: GoalTarget
  /** 0–100, or null when there is nothing honest to show (no start, or no value). */
  percent: number | null
  /** The day the target of `asOf` was reached; never before that target applied. */
  achievedOn: string | null
  /** Every target reached while it applied, oldest first. An easier one after a harder one isn't counted again. */
  earned: { date: string; target: GoalTarget }[]
  /** The day the original target was reached, even if the target was changed later. */
  originalAchievedOn: string | null
  /** Meets the target right now (used for ranges and averages, judged at the end). */
  onTarget: boolean | null
  points: GoalPoint[]
}

/** A goal as it stood on `asOf`. */
export function goalStatus(goal: ChallengeGoal, ctx: JourneyContext, asOf = ctx.source.today): GoalStatus {
  const target = targetOn(goal, asOf)
  const base = { goal, target }
  if (goal.kind === 'complete' || goal.kind === 'milestone') {
    const achievedOn = goal.completedOn !== null && goal.completedOn <= asOf ? goal.completedOn : null
    const overdue = target.deadline !== null && target.deadline < asOf
    return { ...base, state: achievedOn ? 'achieved' : goal.dropped ? 'dropped' : overdue ? 'overdue' : 'active', value: null, valueDate: null, start: null, percent: achievedOn ? 100 : 0, achievedOn, originalAchievedOn: achievedOn, earned: achievedOn ? [{ date: achievedOn, target }] : [], onTarget: null, points: [] }
  }
  const points = goalSeries(goal, ctx).filter((p) => p.date <= asOf)
  const last = points.at(-1) ?? null
  const first = points[0]
  const start: GoalStatus['start'] =
    goal.startValue !== null ? { value: goal.startValue, from: 'typed', date: goal.startDate }
      : first && (goal.measure === 'strength' || goal.measure === 'measurement' || goal.measure === 'manual') && goal.kind !== 'consistency' ? { value: first.value, from: 'record', date: first.date }
        : null
  const endsOn = target.deadline ?? ctx.source.challenge.endDate
  const judgedAtEnd = goal.kind === 'range' || isAverage(goal)
  const endOf = (t: GoalTarget): string => t.deadline ?? ctx.source.challenge.endDate
  const metAtEnd = (t: GoalTarget): boolean => {
    const final = points.filter((p) => p.date <= endOf(t)).at(-1)
    return asOf > endOf(t) && !!final && meets(goal, final.value, t)
  }
  const all = targetVersions(goal, asOf)
  const versions = judgedAtEnd ? all : distinct(all, (a, b) => a.target === b.target && a.targetMax === b.targetMax)
  const met = judgedAtEnd
    // Only the target that applied on its last day is judged; one set after that day counts from when it was set.
    ? versions.map(({ from, target: t }, i) => { const until = versions[i + 1]?.from; return metAtEnd(t) && (until === undefined || until > endOf(t)) ? (from > endOf(t) ? from : endOf(t)) : null })
    // A lift counts as your best so far; every other number as it stands.
    : metOn(versions, points, (v, t) => meets(goal, v, t), goal.measure === 'strength' && goal.kind === 'increase' ? (p) => (p.length ? Math.max(...p.map((x) => x.value)) : undefined) : undefined)
  const achievedOn = met.at(-1) ?? null
  const covers = (a: GoalTarget, b: GoalTarget): boolean => {
    if (a.target === b.target && a.targetMax === b.targetMax) return true
    if (goal.kind === 'range' || a.target === null || b.target === null) return false
    return goal.kind === 'decrease' ? a.target <= b.target : a.target >= b.target
  }
  const earned: GoalStatus['earned'] = []
  versions.forEach((v, i) => { if (met[i] && !earned.some((e) => covers(e.target, v.target))) earned.push({ date: met[i]!, target: v.target }) })
  const originalAchievedOn = judgedAtEnd ? (metAtEnd(goal.original) ? endOf(goal.original) : null) : (points.find((p) => meets(goal, p.value, goal.original))?.date ?? null)
  const cumulative = goal.kind === 'consistency' || ['studyHours', 'topics', 'roadmap'].includes(goal.measure)
  const from = start?.value ?? (cumulative ? 0 : null)
  const value = last?.value ?? (cumulative ? from : null)
  let percent: number | null = null
  if (achievedOn && !judgedAtEnd) percent = 100
  else if (judgedAtEnd || value === null || target.target === null || from === null || target.target === from) percent = null
  else percent = Math.min(99, Math.max(0, Math.round(((value - from) / (target.target - from)) * 100)))
  return {
    ...base, value, valueDate: last?.date ?? null, start, percent, achievedOn, originalAchievedOn, earned, points,
    onTarget: value === null ? null : meets(goal, value, target),
    state: achievedOn ? 'achieved' : goal.dropped ? 'dropped' : endsOn < asOf ? 'overdue' : 'active',
  }
}

export const allGoalStatuses = (ctx: JourneyContext, asOf?: string): GoalStatus[] => ctx.journey.goals.map((g) => goalStatus(g, ctx, asOf))

export function goalNumber(goal: ChallengeGoal, value: number | null): string {
  if (value === null) return '—'
  const unit = goal.measure === 'measurement' && isPercentPart(goal.ref) ? '%' : goal.kind === 'consistency' ? (value === 1 ? 'day' : 'days') : goal.unit
  const n = (Math.round(value * 10) / 10).toLocaleString('en-IN')
  return unit === '%' ? `${n}%` : unit ? `${n} ${unit}` : n
}
export function targetText(goal: ChallengeGoal, t: GoalTarget): string {
  if (goal.kind === 'complete' || goal.kind === 'milestone') return 'Done'
  return goal.kind === 'range' ? `${goalNumber(goal, t.target).replace(/ .*$/, '')} – ${goalNumber(goal, t.targetMax)}` : goalNumber(goal, t.target)
}

// ── Targets kept in Settings ────────────────────────────────────────────────

export interface ConfiguredGoal { id: string; label: string; original: string; originalSince: string; current: string; changed: boolean; achievedOn?: string | null; originalAchievedOn?: string | null }

/** Weight, nutrition and study targets, read from their own dated history (never copied), as they were on `asOf`. */
export function configuredGoals(ctx: JourneyContext, asOf = ctx.source.today): ConfiguredGoal[] {
  const dates = Object.keys(ctx.goalHistory).sort()
  const since = dates[0]
  if (!since) return []
  const first = ctx.goalHistory[since] as GoalVersion
  const now = ctx.source.goalsOn(asOf).goals
  const row = (id: string, label: string, text: (g: GoalVersion) => string): ConfiguredGoal => ({ id, label, original: text(first), originalSince: since, current: text(now), changed: text(first) !== text(now) })
  // Targets from before the first recorded one aren't known, so nothing is credited earlier than that.
  type Weight = { target: number; gaining: boolean }
  const weightOf = (g: GoalVersion): Weight => ({ target: g.targetWeightKg, gaining: g.targetWeightKg >= g.startWeightKg })
  const meetsWeight = (kg: number, t: Weight) => (t.gaining ? kg >= t.target : kg <= t.target)
  const weights = ctx.source.weights.filter((w) => w.date <= asOf).map((w) => ({ date: w.date, value: w.weightKg })).sort((a, b) => a.date.localeCompare(b.date))
  const versions = distinct(dates.filter((d) => d <= asOf).map((from) => ({ from, target: weightOf(ctx.goalHistory[from] as GoalVersion) })), (a, b) => a.target === b.target && a.gaining === b.gaining)
  const reached = {
    achievedOn: metOn(versions, weights, meetsWeight).at(-1) ?? null,
    originalAchievedOn: metOn(versions.slice(0, 1), weights, meetsWeight)[0] ?? null,
  }
  return [
    row('startWeight', 'Starting weight', (g) => `${g.startWeightKg.toFixed(1)} kg`),
    { ...row('targetWeight', 'Target weight', (g) => `${g.targetWeightKg.toFixed(1)} kg`), ...reached },
    row('protein', 'Protein a day', (g) => `${g.proteinTargetG} g`),
    row('calories', 'Calories a day', (g) => (g.calorieTarget === null ? 'Not set' : `${g.calorieTarget.toLocaleString('en-IN')} kcal`)),
    row('water', 'Water a day', (g) => `${(g.waterTargetMl / 1000).toFixed(1)} L`),
    row('study', 'Study a week', (g) => `${Math.round((g.weeklyGoalMinutes / 60) * 10) / 10} hours`),
    row('topics', 'Topics a week', (g) => String(g.weeklyTopicGoal)),
  ]
}

/** Goals reached on or before a date, by name. */
export function goalsAchievedBy(ctx: JourneyContext, date = lastDay(ctx)): string[] {
  return allGoalStatuses(ctx, date).filter((s) => s.achievedOn !== null).map((s) => s.goal.title)
}
