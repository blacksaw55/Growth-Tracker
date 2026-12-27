/**
 * Achievements, worked out from the records every time. Nothing is stored,
 * so correcting or deleting a record corrects the achievement too, and no
 * achievement can exist without the records behind it.
 */
import { isConsistent, monthlyBuckets, proteinMet, STREAK_PERCENT, studiedDay, waterMet, weeklyBuckets, type Bucket, type DayRecord } from '@/services/analytics'
import type { GoalArea } from '@/types/journey'
import { addDaysISO, parseISODate } from '@/utils/date'
import type { JourneyContext } from './context'
import { goalStatus, targetText } from './goals'

export interface Achievement {
  id: string
  area: GoalArea | 'challenge'
  title: string
  /** How it is earned, and from what. */
  how: string
  /** The day it was earned; null = not yet. */
  earnedOn: string | null
  /** Progress towards it, while not earned. */
  progress: { now: number; of: number; unit: string } | null
}
/** Bests describe a period and can move; they are not "earned" once. */
export interface BestPeriod { id: string; area: GoalArea; title: string; period: string; value: string }

/** The day the running count reached `n`. `dates` may repeat (two on one day). */
const nth = (dates: readonly string[], n: number): string | null => dates[n - 1] ?? null

/** First day a run of `length` days was completed. `counts`: true adds a day, null leaves the run as it is, false ends it. */
export function streakReached(days: readonly DayRecord[], length: number, counts: (d: DayRecord) => boolean | null): { date: string | null; longest: number } {
  let run = 0
  let longest = 0
  for (const d of days) {
    const c = counts(d)
    if (c === true) run += 1
    else if (c === false && !d.isToday) run = 0
    longest = Math.max(longest, run)
    if (run >= length) return { date: d.date, longest: run }
  }
  return { date: null, longest }
}

export function achievements(ctx: JourneyContext): Achievement[] {
  const { source, days, pbEvents, journey } = ctx
  const out: Achievement[] = []
  const start = source.challenge.startDate
  const today = source.today
  const inChallenge = (date: string) => date >= start && date <= today
  const add = (area: Achievement['area'], id: string, title: string, how: string, earnedOn: string | null, now = 0, of = 1, unit = '') =>
    out.push({ id, area, title, how, earnedOn, progress: earnedOn ? null : { now: Math.min(now, of), of, unit } })

  // Learning
  const topics = source.topics.map(source.completedOn).filter((d): d is string => d !== null && inChallenge(d)).sort()
  add('learning', 'topic-1', 'First topic completed', 'The first topic you marked complete.', nth(topics, 1), topics.length, 1, 'topics')
  add('learning', 'topic-10', '10 topics completed', 'Topics marked complete.', nth(topics, 10), topics.length, 10, 'topics')
  for (const p of [25, 50, 75, 100]) {
    const needed = Math.ceil((source.topics.length * p) / 100)
    if (needed) add('learning', `roadmap-${p}`, `${p}% of the roadmap`, `${needed} of ${source.topics.length} topics in your roadmap today.`, nth(topics, needed), topics.length, needed, 'topics')
  }
  let minutes = 0
  const studyDays = days.map((d) => ({ date: d.date, total: (minutes += d.studyMinutes) }))
  for (const h of [10, 50, 100]) add('learning', `hours-${h}`, `${h} hours studied`, 'Study time you logged or timed.', studyDays.find((d) => d.total >= h * 60 - 1e-6)?.date ?? null, Math.floor((minutes / 60) * 10) / 10, h, 'hours')
  for (const n of [7, 30]) {
    const s = streakReached(days, n, studiedDay)
    add('learning', `study-streak-${n}`, `${n}-day learning streak`, `${n} days with study time in a row. Free days don’t count and don’t break it.`, s.date, s.longest, n, 'days')
  }

  // Fitness
  const workouts = source.workouts.filter((w) => w.status === 'completed' && inChallenge(w.date))
  const allDates = workouts.map((w) => w.date).sort()
  const loggedDates = days.filter((d) => d.workout === 'logged').map((d) => d.date)
  add('fitness', 'workout-1', 'First workout completed', 'The first workout you finished.', nth(allDates, 1), allDates.length, 1, 'workouts')
  add('fitness', 'workout-logged-1', 'First workout with sets logged', 'A workout with at least one recorded set, not only ticked as done.', nth(loggedDates, 1), loggedDates.length, 1, 'workouts')
  for (const n of [10, 25, 50]) add('fitness', `workout-${n}`, `${n} workouts completed`, `Finished workouts (${loggedDates.length} days with sets logged, the rest ticked as done).`, nth(allDates, n), allDates.length, n, 'workouts')
  const fullWeek = weeklyBuckets(source, days).find((w) => {
    const week = days.filter((d) => d.date >= w.from && d.date <= w.to)
    return week.length === 7 && week.some((d) => d.planKind === 'workout') && week.every((d) => d.planKind !== 'workout' || d.workout)
  })
  const lastPlanned = fullWeek && days.filter((d) => d.date >= fullWeek.from && d.date <= fullWeek.to && d.planKind === 'workout').at(-1)
  add('fitness', 'full-week', 'First complete workout week', 'Every planned workout of a full Monday–Sunday week. Rest and recovery days are not needed.', lastPlanned ? lastPlanned.date : null)
  const bests = pbEvents.filter((e) => inChallenge(e.date)).sort((a, b) => a.date.localeCompare(b.date))
  add('fitness', 'pb-1', 'First personal best beaten', bests[0] ? `${bests[0].name}: beaten from logged sets.` : 'Beat your earlier best in any exercise. The first time only sets the baseline.', bests[0]?.date ?? null)

  // Nutrition: judged on days with something logged, against the target of that day
  const protein = days.filter(proteinMet).map((d) => d.date)
  const water = days.filter(waterMet).map((d) => d.date)
  add('nutrition', 'protein-1', 'First protein target day', 'Logged protein reached the target of that day.', nth(protein, 1))
  add('nutrition', 'protein-7', '7 protein target days', 'Days that reached the protein target of that day.', nth(protein, 7), protein.length, 7, 'days')
  add('nutrition', 'water-7', '7 water target days', 'Days that reached the water target of that day.', nth(water, 7), water.length, 7, 'days')

  // Body
  const first = (dates: string[]) => dates.filter((d) => d <= today).sort()[0] ?? null
  add('body', 'weigh-1', 'First weigh-in', 'Your first recorded weight.', first(source.weights.map((w) => w.date)))
  add('body', 'measure-1', 'First body measurement', 'Your first measuring session.', first(journey.measurements.map((m) => m.date)))
  add('body', 'photo-1', 'First progress photo', 'Your first progress photo.', first(journey.photos.map((p) => p.date)))

  // Your own goals
  for (const goal of journey.goals) {
    if (goal.dropped) continue
    const s = goalStatus(goal, ctx)
    // A target you reached stays yours when you set the next one.
    const last = s.achievedOn ? s.earned.at(-1) : undefined
    for (const e of s.earned) if (e !== last) out.push({ id: `goal-${goal.id}-${e.date}`, area: goal.area, title: `${goal.title} (target ${targetText(goal, e.target)})`, how: 'An earlier target of a goal you set yourself.', earnedOn: e.date, progress: null })
    out.push({ id: `goal-${goal.id}`, area: goal.area, title: goal.title, how: 'A goal you set yourself.', earnedOn: last?.date ?? null, progress: last ? null : s.percent === null ? { now: 0, of: 0, unit: '' } : { now: s.percent, of: 100, unit: '%' } })
  }

  // Challenge
  const complete = days.find((d) => d.hasRecord && d.routine.total > 0 && d.routine.done >= d.routine.total)
  add('challenge', 'full-day', 'First complete challenge day', 'Every item of a day’s routine done.', complete?.date ?? null)
  const routine = streakReached(days, 7, isConsistent)
  add('challenge', 'streak-7', '7-day consistency streak', `7 days in a row with at least ${STREAK_PERCENT}% of the routine done.`, routine.date, routine.longest, 7, 'days')
  const reachedDays = Math.max(0, days.length)
  for (const n of [30, 60, 90, 120].filter((d) => d < source.challenge.totalDays)) {
    const date = addDaysISO(start, n - 1)
    add('challenge', `day-${n}`, `Day ${n} reached`, 'Time passed in the challenge; it says nothing about results.', date <= today ? date : null, reachedDays, n, 'days')
  }
  const total = source.challenge.totalDays
  add('challenge', 'finished', 'Challenge completed', `Day ${total} reached.`, source.challenge.endDate <= today ? source.challenge.endDate : null, reachedDays, total, 'days')
  return out
}

export function bestPeriods(ctx: JourneyContext): BestPeriod[] {
  const weeks = weeklyBuckets(ctx.source, ctx.days).filter((b) => !b.inProgress)
  const months = monthlyBuckets(ctx.source, ctx.days)
  const out: BestPeriod[] = []
  const pick = (list: Bucket[], score: (b: Bucket) => number | null): Bucket | null => list.reduce<Bucket | null>((best, b) => ((score(b) ?? 0) > (best ? (score(best) ?? 0) : 0) ? b : best), null)
  const day = (iso: string) => parseISODate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  const month = (iso: string) => parseISODate(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const add = (area: GoalArea, id: string, title: string, b: Bucket | null, monthly: boolean, value: (b: Bucket) => string) => {
    if (b) out.push({ id, area, title, period: monthly ? `${month(b.from)}${b.inProgress ? ' (so far)' : ''}` : `Week of ${day(b.from)}`, value: value(b) })
  }
  const hours = (m: number) => `${Math.round((m / 60) * 10) / 10} h`
  add('learning', 'best-study-week', 'Best study week', pick(weeks, (b) => b.summary.learning.minutes), false, (b) => hours(b.summary.learning.minutes))
  const top = ctx.days.reduce<DayRecord | null>((best, d) => (d.studyMinutes > (best?.studyMinutes ?? 0) ? d : best), null)
  if (top) out.push({ id: 'best-study-day', area: 'learning', title: 'Most productive study day', period: day(top.date), value: hours(top.studyMinutes) })
  add('learning', 'best-study-month', 'Most productive learning month', pick(months, (b) => b.summary.learning.minutes), true, (b) => hours(b.summary.learning.minutes))
  const attended = (b: Bucket) => (b.summary.fitness.planned >= 3 ? b.summary.fitness.completed / b.summary.fitness.planned : null)
  add('fitness', 'best-gym-month', 'Best workout attendance month', pick(months, attended), true, (b) => `${b.summary.fitness.completed} of ${b.summary.fitness.planned} planned`)
  const food = (b: Bucket) => (b.summary.nutrition.loggedDays >= 3 ? b.summary.nutrition.mealPercent : null)
  add('nutrition', 'best-food-week', 'Best nutrition week', pick(weeks, food), false, (b) => `${b.summary.nutrition.mealPercent}% of meals`)
  add('nutrition', 'best-food-month', 'Best meal consistency month', pick(months, food), true, (b) => `${b.summary.nutrition.mealPercent}% of meals`)
  return out
}
