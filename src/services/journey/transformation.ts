/** Day 1 next to the latest record (or the last day). A missing start stays missing; a late first record is labelled as one. */
import { kg, minutesText, shortDate, signed } from '@/components/progress/format'
import { bestWeek, monthlyBuckets, overdueTopics, streaks, studiedDay, weeklyBuckets } from '@/services/analytics'
import { strengthProgression } from '@/services/fitness'
import type { LengthUnit } from '@/types/journey'
import { addDaysISO, diffInDays, parseISODate } from '@/utils/date'
import { achievements, bestPeriods } from './achievements'
import { lastDay, periodOf, type JourneyContext } from './context'
import { allGoalStatuses, configuredGoals, goalNumber, targetText } from './goals'
import { partReport, readingText, recordedParts } from './measurements'
import { milestones } from './milestones'

export interface ChangeRow { label: string; start: string; now: string; change: string; note?: string }
export interface FactRow { label: string; value: string; note?: string }
export interface Transformation {
  finished: boolean
  /** "Day 120" once finished, otherwise the day reached. */
  nowLabel: string
  body: ChangeRow[]
  learning: FactRow[]
  fitness: FactRow[]
  strength: ChangeRow[]
  nutrition: FactRow[]
  consistency: FactRow[]
  summary: { started: string[]; now: string[]; achieved: string[]; remains: string[]; next: string[] }
}

/** A first record this many days after Day 1 is still fair to call the start. */
const START_WINDOW = 3
const DASH = '—'

export function transformation(ctx: JourneyContext, unit: LengthUnit): Transformation {
  const { source, journey, days } = ctx
  const { startDate, endDate, totalDays } = source.challenge
  const end = lastDay(ctx)
  const finished = source.today >= endDate
  const dayOf = (date: string) => diffInDays(startDate, date) + 1
  const lateNote = (date: string) => (date < startDate ? `First recorded on ${shortDate(date)}, before Day 1` : date > addDaysISO(startDate, START_WINDOW) ? `First recorded on Day ${dayOf(date)}, not Day 1` : undefined)
  const all = periodOf(ctx, { from: startDate, to: end })
  const configured = configuredGoals(ctx, end)
  const goals = allGoalStatuses(ctx, end).filter((g) => g.state !== 'dropped')
  const settings = source.goalsOn(end).goals
  const months = monthlyBuckets(source, days)
  const bests = bestPeriods(ctx)
  const best = (id: string): string => { const b = bests.find((x) => x.id === id); return b ? `${b.period} (${b.value})` : DASH }

  // Body
  const weights = [...source.weights].filter((w) => w.date <= end).sort((a, b) => a.date.localeCompare(b.date))
  const lastWeigh = weights.at(-1)
  const body: ChangeRow[] = [{
    label: 'Weight', start: kg(settings.startWeightKg), now: lastWeigh ? kg(lastWeigh.weightKg) : DASH, change: lastWeigh ? signed(lastWeigh.weightKg - settings.startWeightKg, kg) : DASH,
    note: `Start weight as entered in Settings${lastWeigh ? `; last weigh-in ${shortDate(lastWeigh.date)}` : '; no weigh-ins yet'}`,
  }]
  const measured = journey.measurements.filter((m) => m.date <= end)
  for (const part of recordedParts(measured)) {
    const r = partReport(measured, part, unit)
    if (!r) continue
    const text = (v: number) => readingText(v, part, unit)
    body.push({ label: r.label, start: text(r.first.value), now: r.change === null ? DASH : text(r.latest.value), change: r.change === null ? DASH : signed(r.change, text), note: [lateNote(r.first.date), r.change === null ? 'Measured once' : undefined].filter(Boolean).join('. ') || undefined })
  }

  // Learning
  const done = source.topics.filter((t) => { const d = source.completedOn(t); return d !== null && d <= end })
  const learningStreak = streaks(days, studiedDay)
  const projects = goals.filter((g) => g.goal.area === 'learning' && /project/i.test(`${g.goal.unit} ${g.goal.title}`) && g.value !== null)
  const learning: FactRow[] = [
    { label: 'Topics completed', value: `${done.length} of ${source.topics.length}`, note: `Roadmap ${source.topics.length ? Math.round((done.length / source.topics.length) * 100) : 0}%` },
    { label: 'Your own topics completed', value: String(done.filter((t) => t.isCustom).length) },
    { label: 'Total study time', value: minutesText(all.learning.minutes), note: `On ${all.learning.daysStudied} days` },
    ...projects.map((g) => ({ label: g.goal.title, value: goalNumber(g.goal, g.value), note: `Target ${targetText(g.goal, g.target)}` })),
    { label: 'Longest learning streak', value: `${learningStreak.longest} days`, note: 'Free days don’t count and don’t break it' },
    { label: 'Most productive month', value: best('best-study-month') },
  ]

  // Fitness
  const f = all.fitness
  const fitness: FactRow[] = [
    { label: 'Workouts completed', value: String(f.workouts), note: `${f.logged} with sets logged, ${f.quick} ticked as done` },
    { label: 'Planned workouts done', value: f.planned ? `${f.completed} of ${f.planned} (${Math.round((f.completed / f.planned) * 100)}%)` : DASH },
    { label: 'Active workout time', value: minutesText(f.activeMinutes) },
    { label: 'Sets completed', value: String(f.sets) },
    { label: 'Personal bests beaten', value: String(f.personalBests.length) },
    { label: 'Best attendance month', value: best('best-gym-month') },
  ]
  const strength = strengthProgression(source.workouts.filter((w) => w.date >= startDate && w.date <= end)).filter((s) => s.points.length > 1).map((s): ChangeRow => ({
    label: s.name, start: `${s.first.weightKg} kg`, now: `${s.latest.weightKg} kg`, change: signed(s.changeKg, (n) => `${n} kg`), note: `Heaviest logged set, ${shortDate(s.first.date)} and ${shortDate(s.latest.date)}`,
  }))

  // Nutrition
  const n = all.nutrition
  const share = (g: { met: number; of: number }) => (g.of ? `${g.met} of ${g.of} days` : DASH)
  const nutrition: FactRow[] = [
    { label: 'Average recorded protein', value: n.averageProteinG === null ? DASH : `${Math.round(n.averageProteinG)} g a day`, note: n.incompleteDays ? `${n.incompleteDays} ${n.incompleteDays === 1 ? 'day includes' : 'days include'} food without an estimate` : `${n.loggedDays} logged days` },
    { label: 'Protein target reached', value: share(n.protein), note: 'Against the target of each day' },
    { label: 'Average recorded calories', value: n.averageKcal === null ? DASH : `${Math.round(n.averageKcal).toLocaleString('en-IN')} kcal a day`, note: n.estimatedDays ? `${n.estimatedDays} days use your PG estimates` : undefined },
    { label: 'Water target reached', value: share(n.water), note: 'Days with water logged' },
    { label: 'Planned meals eaten', value: n.mealPercent === null ? DASH : `${n.mealPercent}%` },
    { label: 'Most consistent month', value: best('best-food-month') },
  ]

  // Consistency
  const streak = streaks(days)
  const week = bestWeek(weeklyBuckets(source, days))
  const topMonth = months.filter((m) => m.summary.recordedDays >= 7).reduce<(typeof months)[number] | null>((b, m) => ((m.summary.routinePercent ?? 0) > (b?.summary.routinePercent ?? 0) ? m : b), null)
  const stones = milestones(ctx)
  const earned = achievements(ctx).filter((a) => a.earnedOn)
  const achieved = goals.filter((g) => g.state === 'achieved')
  const partly = goals.filter((g) => g.state !== 'achieved' && (g.percent ?? 0) > 0)
  const consistency: FactRow[] = [
    { label: 'Daily routine', value: all.routinePercent === null ? DASH : `${all.routinePercent}%`, note: `Average over ${all.recordedDays} recorded days` },
    { label: 'Longest streak', value: `${streak.longest} days` },
    { label: 'Best week', value: week ? `${week.summary.routinePercent}%` : DASH, note: week ? `Week of ${shortDate(week.from)}` : undefined },
    { label: 'Best month', value: topMonth ? `${topMonth.summary.routinePercent}%` : DASH, note: topMonth ? parseISODate(topMonth.from).toLocaleDateString('en-IN', { month: 'long' }) : undefined },
    { label: 'Milestones reviewed', value: `${stones.filter((m) => m.status === 'reviewed').length} of ${stones.length}` },
    { label: 'Achievements earned', value: String(earned.length) },
    { label: 'Your goals', value: goals.length ? `${achieved.length} reached, ${partly.length} partly, ${goals.length - achieved.length - partly.length} not yet` : 'None set' },
  ]

  // In words
  const target = configured.find((c) => c.id === 'targetWeight')
  const weightLeft = lastWeigh ? settings.targetWeightKg - lastWeigh.weightKg : null
  const reachedWeight = !!target?.achievedOn && target.achievedOn <= end
  const next = [
    ...goals.filter((g) => g.state === 'overdue' || (g.state === 'active' && g.goal.priority === 'high')).slice(0, 3).map((g) => `${g.goal.title}: ${g.goal.kind === 'complete' || g.goal.kind === 'milestone' ? 'still open' : `now ${goalNumber(g.goal, g.value)}, target ${targetText(g.goal, g.target)}`}`),
    ...[
      { name: 'Planned workouts', value: f.planned ? Math.round((f.completed / f.planned) * 100) : null },
      { name: 'Protein target days', value: n.protein.of ? Math.round((n.protein.met / n.protein.of) * 100) : null },
      { name: 'Water target days', value: n.water.of ? Math.round((n.water.met / n.water.of) * 100) : null },
      { name: 'Planned meals', value: n.mealPercent },
      { name: 'Daily routine', value: all.routinePercent },
    ].filter((x): x is { name: string; value: number } => x.value !== null && x.value < 80).sort((a, b) => a.value - b.value).slice(0, 2).map((x) => `${x.name}: ${x.value}% so far`),
  ]
  const late = overdueTopics(source).length
  if (late) next.push(`${late} topic${late === 1 ? '' : 's'} past the planned week`)
  return {
    finished, nowLabel: finished ? `Day ${totalDays}` : `Day ${Math.max(1, days.length)}`, body, learning, fitness, strength, nutrition, consistency,
    summary: {
      started: [`${kg(settings.startWeightKg)} on ${shortDate(startDate)} (from Settings)`, ...body.slice(1, 4).filter((b) => !b.note?.includes('First recorded')).map((b) => `${b.label} ${b.start}`), ...strength.slice(0, 2).map((s) => `${s.label} ${s.start}`)],
      now: [lastWeigh ? `${kg(lastWeigh.weightKg)} on ${shortDate(lastWeigh.date)}` : 'No weigh-ins yet', `${done.length} topics and ${minutesText(all.learning.minutes)} of study`, `${f.workouts} workouts`],
      achieved: [...(reachedWeight ? [`Target weight reached on ${shortDate(target!.achievedOn!)}`] : []), ...achieved.map((g) => g.goal.title), ...earned.filter((a) => !a.id.startsWith('goal-') && a.area !== 'body').slice(-4).map((a) => a.title)],
      remains: [
        ...(weightLeft !== null && !reachedWeight && Math.abs(weightLeft) >= 0.1 ? [`${kg(Math.abs(weightLeft))} to the target weight`] : []),
        ...(source.topics.length > done.length ? [`${source.topics.length - done.length} topics of the roadmap`] : []),
        ...goals.filter((g) => g.state !== 'achieved').map((g) => g.goal.title),
      ],
      next,
    },
  }
}
