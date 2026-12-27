/**
 * Plain observations from your records. Each one says which days it covers
 * and what was counted. They describe what was recorded, never why, and a day
 * without records is not treated as a day without activity.
 */
import { calendarDay, overdueTopics, type DateRange, type Observation } from '@/services/analytics'
import { strengthProgression } from '@/services/fitness'
import { addDaysISO, diffInDays, weekdayName, weekdayOf } from '@/utils/date'
import { lastDay, periodOf, type JourneyContext } from './context'
import { allGoalStatuses, goalNumber, targetText } from './goals'

export type InsightSection = 'learning' | 'fitness' | 'nutrition' | 'body' | 'milestones' | 'overview' | 'goals'
export interface Insight extends Observation {
  /** Dates and calculation behind the sentence. */
  basis: string
  section: InsightSection
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const duration = (minutes: number): string => {
  const m = Math.round(Math.abs(minutes))
  if (m < 90) return plural(m, 'minute')
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : plural(m / 60, 'hour')
}

/**
 * Study time against its goal, in the whole minutes that are shown. Part of a
 * minute never turns "almost" into "reached", so words and numbers always agree.
 */
export function studyGoal(minutes: number, goalMinutes: number): { logged: number; goal: number; left: number } {
  const tiny = 1e-6
  if (minutes >= goalMinutes - tiny) return { logged: Math.round(minutes), goal: Math.round(goalMinutes), left: 0 }
  const logged = Math.floor(minutes + tiny)
  const goal = Math.ceil(goalMinutes - tiny)
  return { logged, goal, left: goal - logged }
}

export function insights(ctx: JourneyContext, range: DateRange, previousRange: DateRange | null, label: { now: string; before: string }): Insight[] {
  const { source } = ctx
  const days = ctx.days.filter((d) => d.date >= range.from && d.date <= range.to)
  if (!days.some((d) => d.hasRecord)) return []
  const now = periodOf(ctx, range)
  const before = previousRange ? periodOf(ctx, previousRange) : null
  const out: Insight[] = []
  const add = (section: InsightSection, tone: Observation['tone'], text: string, basis: string) => out.push({ section, tone, text, basis })

  // Weekdays: at least two of that weekday recorded, and at least three weekdays to compare
  const routineBy = new Map<number, number[]>()
  const studyBy = new Map<number, number[]>()
  for (const d of days) {
    if (d.isToday || !d.hasRecord) continue
    const w = weekdayOf(d.date)
    if (d.routine.total) routineBy.set(w, [...(routineBy.get(w) ?? []), d.routine.percent])
    studyBy.set(w, [...(studyBy.get(w) ?? []), d.studyMinutes])
  }
  const ranked = (map: Map<number, number[]>) => [...map].filter(([, v]) => v.length >= 2).map(([w, v]) => ({ name: weekdayName(w), n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length })).sort((a, b) => b.mean - a.mean)
  const study = ranked(studyBy)
  if (study.length >= 3 && study[0]!.mean > 0 && study[0]!.mean > study[1]!.mean) add('learning', 'neutral', `You studied most on ${study[0]!.name}s: ${duration(study[0]!.mean)} on average.`, `Average over ${study[0]!.n} recorded ${study[0]!.name}s, ${label.now}.`)
  const routine = ranked(routineBy)
  const lowest = routine.at(-1)
  if (routine.length >= 3 && lowest && routine[0]!.mean - lowest.mean >= 10) add('overview', 'attention', `${lowest.name} was your least consistent day: ${Math.round(lowest.mean)}% of the routine on average.`, `Average over ${lowest.n} recorded ${lowest.name}s, ${label.now}. ${routine[0]!.name} was highest at ${Math.round(routine[0]!.mean)}%.`)

  // Learning
  // A period that includes today can still be caught up, so it is never "missed".
  const running = range.to >= source.today
  if (now.learning.goalMinutes > 0) {
    const { logged, goal, left } = studyGoal(now.learning.minutes, now.learning.goalMinutes)
    const soFar = running ? ' for the days so far' : ''
    const basis = `${duration(logged)} logged; the weekly goal for ${now.days === 1 ? 'this day' : `these ${now.days} days`} comes to ${duration(goal)}${now.learning.goalKnown ? '' : ' (part of it uses your first recorded goal)'}.`
    if (now.learning.minutes <= 0) add('learning', 'neutral', `No study time was recorded ${label.now}.`, `The weekly goal for ${now.days === 1 ? 'this day' : `these ${now.days} days`} comes to ${duration(goal)}. Study you didn’t log isn’t counted.`)
    else if (left === 0) add('learning', 'good', `You reached your study-time goal${soFar}.`, basis)
    else if (left < 15) add('learning', 'neutral', `You almost reached your study goal${soFar}: ${duration(left)} left.`, basis)
    else if (running) add('learning', 'neutral', `${duration(left)} left to reach your study goal${soFar}.`, basis)
    else add('learning', 'attention', `Your study goal was missed by ${duration(left)}.`, basis)
  }
  if (before && before.recordedDays && now.learning.topics !== before.learning.topics) {
    const diff = now.learning.topics - before.learning.topics
    add('learning', diff > 0 ? 'good' : 'attention', `You completed ${plural(Math.abs(diff), diff > 0 ? 'more topic' : 'fewer topic')} than ${label.before}.`, `${now.learning.topics} ${label.now}, ${before.learning.topics} ${label.before}.`)
  }
  const left = source.topics.filter((t) => source.completedOn(t) === null).length
  const doneEver = source.topics.length - left
  const daysLeft = diffInDays(source.today, source.challenge.endDate)
  if (doneEver > 0 && left > 0 && daysLeft > 0 && ctx.days.length >= 7) {
    const perWeek = (doneEver / ctx.days.length) * 7
    const needed = (left / daysLeft) * 7
    add('learning', needed > perWeek * 1.1 ? 'attention' : 'good', `The roadmap needs ${needed.toFixed(1)} topics a week from now on. You’ve averaged ${perWeek.toFixed(1)}.`, `${plural(left, 'topic')} left over ${plural(daysLeft, 'day')}; ${doneEver} completed in ${plural(ctx.days.length, 'day')} so far.`)
  }
  const late = overdueTopics(source).length
  if (late) add('learning', 'attention', `${plural(late, 'topic')} ${late === 1 ? 'is' : 'are'} past the planned week.`, 'Not completed, and their roadmap week has ended.')

  // Fitness
  const f = now.fitness
  if (f.planned) add('fitness', f.missed ? 'attention' : 'good', `You completed ${f.completed} of ${plural(f.planned, 'planned workout')}.`, `Planned gym days ${label.now}. Rest and recovery days aren’t counted${f.quick ? `; ${f.quick} had no sets logged` : ''}.`)
  if (before && before.fitness.planned && f.planned) {
    const diff = Math.round((f.completed / f.planned - before.fitness.completed / before.fitness.planned) * 100)
    if (Math.abs(diff) >= 10) add('fitness', diff > 0 ? 'good' : 'attention', `Workout attendance was ${Math.abs(diff)} points ${diff > 0 ? 'higher' : 'lower'} than ${label.before}.`, `${f.completed} of ${f.planned}, compared with ${before.fitness.completed} of ${before.fitness.planned}.`)
  }
  if (f.personalBests.length) {
    const names = [...new Set(f.personalBests.map((e) => e.name))]
    add('fitness', 'good', `You beat ${plural(f.personalBests.length, 'personal best')}.`, `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}, from logged sets.`)
  }
  const inRange = source.workouts.filter((w) => w.date >= range.from && w.date <= range.to)
  const gained = strengthProgression(inRange).filter((s) => s.points.length > 1 && s.changeKg > 0).sort((a, b) => b.changeKg - a.changeKg)[0]
  if (gained) add('fitness', 'good', `${gained.name} went up by ${gained.changeKg} kg.`, `Heaviest logged set: ${gained.first.weightKg} kg on ${gained.first.date}, ${gained.latest.weightKg} kg on ${gained.latest.date}.`)

  // Nutrition: recorded amounts are estimates, so say "recorded"
  const n = now.nutrition
  if (before?.nutrition.averageProteinG != null && n.averageProteinG !== null && before.nutrition.loggedDays >= 2 && n.loggedDays >= 2) {
    const diff = Math.round(n.averageProteinG - before.nutrition.averageProteinG)
    if (Math.abs(diff) >= 5) add('nutrition', diff > 0 ? 'good' : 'attention', `Your average recorded protein was ${Math.abs(diff)} g ${diff > 0 ? 'higher' : 'lower'} than ${label.before}.`, `${Math.round(n.averageProteinG)} g over ${plural(n.loggedDays, 'logged day')}, ${Math.round(before.nutrition.averageProteinG)} g over ${plural(before.nutrition.loggedDays, 'logged day')}.${n.incompleteDays ? ` ${plural(n.incompleteDays, 'day')} include food without an estimate, so real intake was higher.` : ''}`)
  }
  if (n.protein.of >= 2) add('nutrition', n.protein.met * 2 >= n.protein.of ? 'good' : 'attention', `You reached your protein target on ${n.protein.met} of ${plural(n.protein.of, 'logged day')}.`, `Compared with the target of each day, ${label.now}. Amounts are estimates.`)
  if (n.water.of >= 2) add('nutrition', n.water.met * 2 >= n.water.of ? 'good' : 'attention', `You reached your water target on ${n.water.met} of ${plural(n.water.of, 'day')} with water logged.`, `Compared with the target of each day, ${label.now}.`)

  // Weight: a fact, not a verdict
  if (now.weight.changeKg !== null) add('body', 'neutral', now.weight.changeKg === 0 ? 'Your weight was the same at the first and last weigh-in.' : `Your weight went ${now.weight.changeKg > 0 ? 'up' : 'down'} ${Math.abs(now.weight.changeKg).toFixed(1)} kg.`, `${now.weight.firstKg?.toFixed(1)} kg to ${now.weight.lastKg?.toFixed(1)} kg over ${plural(now.weight.entries, 'weigh-in')}, ${label.now}.`)

  // Routine
  const missed = days.filter((d) => calendarDay(d, 'overall').state === 'missed').length
  if (missed) add('overview', 'attention', `The routine wasn’t started on ${plural(missed, 'day')} with other records.`, `Nothing ticked on those days, ${label.now}. Days with no records at all are not included.`)
  if (before && now.routinePercent !== null && before.routinePercent !== null && Math.abs(now.routinePercent - before.routinePercent) >= 5) {
    const diff = now.routinePercent - before.routinePercent
    add('overview', diff > 0 ? 'good' : 'attention', `Your daily routine was ${Math.abs(diff)} points ${diff > 0 ? 'higher' : 'lower'} than ${label.before}.`, `${now.routinePercent}% on average, compared with ${before.routinePercent}%. Recorded days only.`)
  }

  // Goals with a deadline in the next two weeks, or past it, as it was on the last day of the period
  const asOf = range.to < lastDay(ctx) ? range.to : source.today
  const past = asOf < source.today
  for (const s of allGoalStatuses(ctx, asOf)) {
    const due = s.target.deadline
    if (!due || s.goal.startDate > asOf || s.state === 'achieved' || s.state === 'dropped' || due > addDaysISO(asOf, 14)) continue
    const inDays = diffInDays(asOf, due)
    const when = past
      ? inDays < 0 ? `had passed its deadline by ${plural(-inDays, 'day')}` : inDays === 0 ? 'was due that day' : `was due ${plural(inDays, 'day')} later`
      : inDays < 0 ? `passed its deadline ${plural(-inDays, 'day')} ago` : inDays === 0 ? 'is due today' : `is due in ${plural(inDays, 'day')}`
    add('goals', 'attention', `${past ? 'At the end of this period, ' : ''}“${s.goal.title}” ${when}.`, s.goal.kind === 'complete' || s.goal.kind === 'milestone' ? 'Not ticked as done yet.' : `${past ? 'Then' : 'Now'} ${goalNumber(s.goal, s.value)}, target ${targetText(s.goal, s.target)}.`)
  }
  return out
}
