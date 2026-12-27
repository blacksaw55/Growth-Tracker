/**
 * Reports. One model is built here and shown both on screen and in the PDF,
 * so the two can never disagree. Private parts (reflections, notes, body
 * measurements, photos) are taken out in `privacy.ts` before anything is built.
 */
import { comparison, dayLabel, daysMet, grams, kcal, kg, litres, minutesText, shortDate, signed } from '@/components/progress/format'
import { datesBetween, monthStart, recordedAmount, weekStart, weightReport, type DateRange, type DayRecord, type PeriodSummary } from '@/services/analytics'
import { strengthProgression } from '@/services/fitness'
import type { LengthUnit } from '@/types/journey'
import { addDaysISO, diffInDays, parseISODate } from '@/utils/date'
import { achievements } from './achievements'
import { lastDay, periodOf, type JourneyContext } from './context'
import { FINAL_QUESTIONS, MILESTONE_QUESTIONS, RATINGS, REFLECTION_QUESTIONS, VIEW_LABELS } from './fields'
import { allGoalStatuses, configuredGoals, goalNumber, targetText } from './goals'
import { insights, studyGoal } from './insights'
import { partReport, readingText, recordedParts } from './measurements'
import { milestoneDays, milestoneRange, milestoneTitle } from './milestones'
import { forReport, NO_PRIVATE_PARTS, type PrivateParts } from './privacy'
import { transformation, type ChangeRow, type FactRow } from './transformation'

export type ReportKind = 'daily' | 'weekly' | 'monthly' | 'milestone' | 'custom' | 'challenge'
export type CompareWith = 'previous' | 'milestone' | 'baseline' | 'none'
export interface ReportOptions {
  kind: ReportKind
  range: DateRange
  /** For a milestone report. */
  day?: number
  compare: CompareWith
  /** Shown on the report when given. */
  name?: string
  include: PrivateParts
  unit: LengthUnit
}
export { NO_PRIVATE_PARTS }

export type ReportTone = 'good' | 'attention' | 'neutral'
export type ReportBlock =
  | { type: 'stats'; items: { label: string; value: string; hint?: string }[] }
  | { type: 'table'; title?: string; columns: string[]; rows: string[][]; note?: string }
  | { type: 'list'; items: { tone: ReportTone; text: string }[] }
  | { type: 'text'; label?: string; text: string; muted?: boolean; /** Not alone at the bottom of a page. */ keepWithNext?: boolean }
  | { type: 'chart'; title: string; kind: 'bar' | 'line'; labels: string[]; series: { label: string; data: (number | null)[] }[]; target?: { label: string; data: (number | null)[] }; unit: string }
  | { type: 'photos'; items: { photoId: string; fileId: string; caption: string }[] }
export interface ReportSection { id: string; title: string; blocks: ReportBlock[] }
export interface Report {
  kind: ReportKind
  title: string
  period: string
  challenge: string
  name: string | null
  /** What to know before reading: unfinished periods, missing records. */
  notes: string[]
  sections: ReportSection[]
  fileName: string
}

const DASH = '—'
const monthName = (iso: string): string => parseISODate(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const fullDate = (iso: string): string => parseISODate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`

export function reportFileName(o: Pick<ReportOptions, 'kind' | 'range' | 'day'>, totalDays: number): string {
  const p = 'My-Growth-Tracker-'
  switch (o.kind) {
    case 'daily': return `${p}Daily-${o.range.from}.pdf`
    case 'weekly': return `${p}Weekly-${o.range.from}.pdf`
    case 'monthly': return `${p}Monthly-${o.range.from.slice(0, 7)}.pdf`
    case 'milestone': return `${p}Day-${o.day ?? 1}-Report.pdf`
    case 'challenge': return `${p}Day-${totalDays}-Report.pdf`
    case 'custom': return `${p}Custom-${o.range.from}-to-${o.range.to}.pdf`
  }
}

/** The period a report is compared with, or null when there is no fair one. */
export function comparisonRange(ctx: JourneyContext, o: Pick<ReportOptions, 'kind' | 'range' | 'day' | 'compare'>): { range: DateRange; label: string } | null {
  const { startDate, totalDays } = ctx.source.challenge
  const from = o.range.from > startDate ? o.range.from : startDate
  if (o.compare === 'none') return null
  if (o.compare === 'baseline') {
    const range = { from: startDate, to: addDaysISO(startDate, 6) }
    return from > range.to ? { range, label: 'First 7 days' } : null
  }
  if (o.compare === 'milestone') {
    const day = o.day ?? diffInDays(startDate, o.range.to) + 1
    const before = milestoneDays(totalDays).filter((d) => d < day).at(-1)
    if (!before) return null
    const range = milestoneRange(ctx, before)
    return range.to < from ? { range, label: `Up to Day ${before}` } : null
  }
  if (o.kind === 'challenge') return null
  const to = addDaysISO(from, -1)
  if (to < startDate) return null
  if (o.kind === 'monthly') return { range: { from: monthStart(to), to }, label: monthName(to) }
  if (o.kind === 'weekly') return { range: { from: weekStart(to), to }, label: 'Week before' }
  const length = diffInDays(from, o.range.to)
  const start = addDaysISO(to, -length)
  return { range: { from: start < startDate ? startDate : start, to }, label: 'Before' }
}

/** Fair next to a period of another length: averages and shares instead of totals. */
export function rateComparison(now: PeriodSummary, before: PeriodSummary): string[][] {
  const share = (a: number, b: number) => (b ? (a / b) * 100 : null)
  const rows: [string, number | null, number | null, (n: number) => string][] = [
    ['Daily routine', now.routinePercent, before.routinePercent, (n) => `${Math.round(n)}%`],
    ['Study time a day', now.days ? now.learning.averageMinutes : null, before.days ? before.learning.averageMinutes : null, minutesText],
    ['Topics a week', now.days ? (now.learning.topics / now.days) * 7 : null, before.days ? (before.learning.topics / before.days) * 7 : null, (n) => n.toFixed(1)],
    ['Planned workouts done', share(now.fitness.completed, now.fitness.planned), share(before.fitness.completed, before.fitness.planned), (n) => `${Math.round(n)}%`],
    ['Average recorded protein', now.nutrition.averageProteinG, before.nutrition.averageProteinG, grams],
    ['Meals eaten as planned', now.nutrition.mealPercent, before.nutrition.mealPercent, (n) => `${Math.round(n)}%`],
    ['Water target days', share(now.nutrition.water.met, now.nutrition.water.of), share(before.nutrition.water.met, before.nutrition.water.of), (n) => `${Math.round(n)}%`],
    ['Last weigh-in', now.weight.lastKg, before.weight.lastKg, kg],
  ]
  return rows.map(([label, a, b, text]) => [label, a === null ? DASH : text(a), b === null ? DASH : text(b), a === null || b === null ? DASH : signed(a - b, text(1).endsWith('%') ? (n) => `${Math.round(n)} pts` : text)])
}

const factTable = (rows: FactRow[], title?: string): ReportBlock => ({ type: 'table', title, columns: ['', 'Result', 'Note'], rows: rows.map((r) => [r.label, r.value, r.note ?? '']) })
const changeTable = (rows: ChangeRow[], nowLabel: string, title?: string): ReportBlock => ({ type: 'table', title, columns: ['', 'Start', nowLabel, 'Change', 'Note'], rows: rows.map((r) => [r.label, r.start, r.now, r.change, r.note ?? '']) })

/** Days as they are up to a month; weekly totals or averages beyond that. */
function buckets(days: readonly DayRecord[]): { labels: string[]; groups: DayRecord[][]; weekly: boolean } {
  if (days.length <= 31) return { labels: days.map((d) => shortDate(d.date)), groups: days.map((d) => [d]), weekly: false }
  const map = new Map<string, DayRecord[]>()
  for (const d of days) map.set(weekStart(d.date), [...(map.get(weekStart(d.date)) ?? []), d])
  return { labels: [...map.values()].map((g) => shortDate(g[0]!.date)), groups: [...map.values()], weekly: true }
}
const meanOf = (values: (number | null | undefined)[]): number | null => {
  const known = values.filter((v): v is number => v !== null && v !== undefined)
  return known.length ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) / 10 : null
}

export function buildReport(records: JourneyContext, o: ReportOptions): Report {
  // From here on only what was chosen exists.
  const ctx = forReport(records, o.include)
  const { source, journey } = ctx
  const { startDate, totalDays } = source.challenge
  const end = lastDay(ctx)
  const shown: DateRange = { from: o.range.from > startDate ? o.range.from : startDate, to: o.range.to < end ? o.range.to : end }
  const days = ctx.days.filter((d) => d.date >= shown.from && d.date <= shown.to)
  const now = periodOf(ctx, shown)
  const against = comparisonRange(ctx, o)
  const before = against ? periodOf(ctx, against.range) : null
  const inRange = (date: string) => date >= shown.from && date <= shown.to
  const dayNumber = (date: string) => diffInDays(startDate, date) + 1
  const full = o.kind === 'challenge' || (o.kind === 'milestone' && o.day === totalDays)

  const title = {
    daily: 'Daily summary', weekly: 'Weekly progress report', monthly: 'Monthly progress report', milestone: `Day ${o.day ?? 1}: ${milestoneTitle(o.day ?? 1, totalDays)}`,
    custom: 'Progress report', challenge: `${totalDays}-day challenge report`,
  }[o.kind]
  const notes: string[] = []
  if (o.range.from < startDate) notes.push(`Days before the challenge started (${fullDate(startDate)}) are left out.`)
  const unfinished = o.range.to > end && source.today < o.range.to
  if (unfinished) notes.push(`This period isn’t finished: it runs to ${fullDate(o.range.to)} and covers ${plural(days.length, 'day')} so far.`)
  else if (days.some((d) => d.isToday)) notes.push('Today is still in progress and counts only for what is already done.')
  const empty = now.days - now.recordedDays
  if (empty > 0) notes.push(`${plural(empty, 'day')} of ${now.days} ${empty === 1 ? 'has' : 'have'} no records. They are shown as missing, not as zero.`)
  if (o.compare !== 'none' && !against && o.kind !== 'challenge') notes.push('There is no earlier period to compare with.')

  const sections: ReportSection[] = []
  const add = (id: string, heading: string, blocks: (ReportBlock | null | false | undefined)[]) => {
    const kept = blocks.filter((b): b is ReportBlock => !!b && !(b.type === 'table' && !b.rows.length) && !(b.type === 'list' && !b.items.length) && !(b.type === 'photos' && !b.items.length))
    if (kept.length) sections.push({ id, title: heading, blocks: kept })
  }
  const report = (): Report => ({
    kind: o.kind, title, notes, sections, name: o.name?.trim() || null, fileName: reportFileName(o, totalDays),
    period: days.length ? `${shown.from === shown.to ? fullDate(shown.from) : `${fullDate(shown.from)} – ${fullDate(shown.to)}`}${unfinished ? ' (so far)' : ''}` : `${fullDate(o.range.from)} – ${fullDate(o.range.to)}`,
    challenge: days.length ? `Day ${dayNumber(shown.from)}${shown.from === shown.to ? '' : `–${dayNumber(shown.to)}`} of ${totalDays}` : `${totalDays}-day challenge`,
  })
  if (!days.length) {
    notes.push('There are no challenge days in this period yet.')
    return report()
  }

  const { learning, fitness, nutrition, weight } = now
  const studied = studyGoal(learning.minutes, learning.goalMinutes)
  const attended = fitness.planned ? `${fitness.completed} of ${fitness.planned}` : DASH
  add('summary', 'Summary', [
    { type: 'stats', items: [
      { label: 'Daily routine', value: now.routinePercent === null ? DASH : `${now.routinePercent}%`, hint: `${plural(now.recordedDays, 'recorded day')}` },
      { label: 'Study time', value: minutesText(studied.logged), hint: `${plural(learning.topics, 'topic')} completed` },
      { label: 'Planned workouts', value: attended, hint: fitness.extra ? `${fitness.extra} extra` : undefined },
      { label: 'Weight', value: weight.lastKg === null ? DASH : kg(weight.lastKg), hint: weight.changeKg === null ? 'Needs two weigh-ins for a change' : `${signed(weight.changeKg, kg)} in this period` },
    ] },
  ])

  const label = o.kind === 'weekly' ? { now: 'this week', before: 'the week before' } : o.kind === 'monthly' ? { now: 'this month', before: 'the month before' } : { now: 'in this period', before: 'the period before' }
  if (against?.label === 'First 7 days') label.before = 'your first 7 days'
  // Sentences comparing totals are only fair for periods of the same length.
  const alike = !!against && diffInDays(against.range.from, against.range.to) === diffInDays(shown.from, shown.to)
  const said = insights(ctx, shown, alike && against ? against.range : null, label)
  const tell = (section: string[], tone?: ReportTone): ReportBlock => ({ type: 'list', items: said.filter((s) => section.includes(s.section) && (!tone || s.tone === tone)).map(({ tone: t, text }) => ({ tone: t, text })) })

  if (before && against) {
    add('comparison', `Compared with: ${against.label}`, [
      alike
        ? { type: 'table', columns: ['', 'This period', against.label, 'Change'], rows: comparison(now, before).map((m) => [m.label, m.now, m.before ?? DASH, m.change ?? DASH]) }
        : { type: 'table', columns: ['', 'This period', against.label, 'Change'], rows: rateComparison(now, before), note: 'The periods have different lengths, so averages are compared instead of totals.' },
    ])
  }

  const { labels, groups, weekly } = buckets(days)
  const many = groups.length > 1
  const per = weekly ? 'per week' : 'per day'
  add('routine', 'Routine consistency', [
    many && { type: 'chart', kind: 'bar', title: weekly ? 'Routine completed, weekly average' : 'Routine completed each day', labels, unit: '%', series: [{ label: 'Routine', data: groups.map((g) => meanOf(g.map((d) => (d.hasRecord && d.routine.total ? d.routine.percent : null)))) }] },
    { type: 'table', columns: ['', 'Result'], rows: [['Recorded days', `${now.recordedDays} of ${now.days}`], ['Days with 60% or more of the routine', String(now.consistentDays)]] },
    tell(['overview']),
  ])

  const topicTitles = days.flatMap((d) => d.topics.map((t) => [shortDate(d.date), t]))
  add('learning', 'Learning', [
    many && { type: 'chart', kind: 'bar', title: `Study hours ${per}`, labels, unit: 'h', series: [{ label: 'Studied', data: groups.map((g) => Math.round((g.reduce((s, d) => s + d.studyMinutes, 0) / 60) * 10) / 10) }], target: { label: 'Planned', data: groups.map((g) => Math.round((g.reduce((s, d) => s + d.plannedStudyMinutes, 0) / 60) * 10) / 10) } },
    { type: 'table', columns: ['', 'Result'], rows: [['Study time', minutesText(studied.logged)], ['Average a day', minutesText(learning.averageMinutes)], ['Planned study days used', `${learning.plannedDaysStudied} of ${learning.plannedDays}`], ['Study goal for these days', `${minutesText(studied.goal)}${learning.goalKnown ? '' : ' (part of it uses the first recorded goal)'}`]] },
    tell(['learning']),
  ])
  add('topics', 'Topics completed', [{ type: 'table', columns: ['Date', 'Topic'], rows: topicTitles }])

  const strength = strengthProgression(source.workouts.filter((w) => inRange(w.date))).filter((s) => s.points.length > 1)
  add('fitness', 'Workouts', [
    many && weekly && { type: 'chart', kind: 'bar', title: 'Workouts per week', labels, unit: '', series: [{ label: 'Workouts', data: groups.map((g) => g.filter((d) => d.workout).length) }], target: { label: 'Planned', data: groups.map((g) => g.filter((d) => d.planKind === 'workout').length) } },
    { type: 'table', columns: ['', 'Result'], rows: [['Planned workouts done', attended], ['Finished workouts', `${fitness.workouts} (${fitness.logged} with sets logged, ${fitness.quick} ticked as done)`], ['Active time', minutesText(fitness.activeMinutes)], ['Sets logged', String(fitness.sets)], ['Recovery days done', `${fitness.recoveryDone} of ${fitness.recoveryPlanned}`]] },
    tell(['fitness']),
  ])
  add('strength', 'Exercise progress', [
    { type: 'table', title: 'Heaviest logged set', columns: ['Exercise', 'First', 'Latest', 'Change'], rows: strength.map((s) => [s.name, `${s.first.weightKg} kg (${shortDate(s.first.date)})`, `${s.latest.weightKg} kg (${shortDate(s.latest.date)})`, signed(s.changeKg, (n) => `${n} kg`)]) },
    { type: 'table', title: 'Personal bests beaten', columns: ['Date', 'Exercise', 'Before', 'New best'], rows: [...fitness.personalBests].reverse().slice(-20).map((e) => { const u = e.metric === 'weight' ? 'kg' : e.metric === 'reps' ? 'reps' : 's'; return [shortDate(e.date), e.name, `${e.previous} ${u}`, `${e.value} ${u}`] }) },
  ])

  add('nutrition', 'Nutrition and water', nutrition.loggedDays || nutrition.averageWaterMl !== null ? [
    many && nutrition.loggedDays > 0 && { type: 'chart', kind: 'line', title: `Recorded protein${weekly ? ', weekly average' : ''}`, labels, unit: 'g', series: [{ label: 'Protein', data: groups.map((g) => meanOf(g.map((d) => recordedAmount(d, 'proteinG')))) }], target: { label: 'Target', data: groups.map((g) => meanOf(g.map((d) => d.goals.proteinTargetG))) } },
    many && nutrition.averageWaterMl !== null && { type: 'chart', kind: 'bar', title: `Water${weekly ? ', weekly average' : ''}`, labels, unit: 'L', series: [{ label: 'Water', data: groups.map((g) => { const v = meanOf(g.map((d) => (d.waterMl ? d.waterMl / 1000 : null))); return v }) }], target: { label: 'Target', data: groups.map((g) => meanOf(g.map((d) => d.goals.waterTargetMl / 1000))) } },
    { type: 'table', columns: ['', 'Result'], rows: [
      ['Average recorded protein', nutrition.averageProteinG === null ? DASH : grams(nutrition.averageProteinG)],
      ['Protein target reached', daysMet(nutrition.protein)],
      ['Average recorded calories', nutrition.averageKcal === null ? DASH : kcal(nutrition.averageKcal)],
      ['Calorie target reached', nutrition.calories ? daysMet(nutrition.calories) : 'No calorie target set'],
      ['Planned meals eaten', nutrition.mealPercent === null ? DASH : `${nutrition.mealPercent}%`],
      ['Average water', nutrition.averageWaterMl === null ? DASH : litres(Math.round(nutrition.averageWaterMl))],
      ['Water target reached', daysMet(nutrition.water)],
    ], note: [nutrition.incompleteDays ? `${plural(nutrition.incompleteDays, 'day')} ${nutrition.incompleteDays === 1 ? 'includes' : 'include'} food without an estimate, so real intake was higher.` : '', nutrition.estimatedDays ? `${plural(nutrition.estimatedDays, 'day')} ${nutrition.estimatedDays === 1 ? 'uses' : 'use'} your own PG food estimates.` : '', 'Food amounts are estimates. Each day is compared with its own target.'].filter(Boolean).join(' ') },
    tell(['nutrition']),
  ] : [{ type: 'text', muted: true, text: 'No food or water was logged in this period.' }])

  const w = weightReport(source, shown)
  add('weight', 'Weight', w.points.length ? [
    w.points.length > 1 && { type: 'chart', kind: 'line', title: 'Weigh-ins', labels: w.points.map((p) => shortDate(p.date)), unit: 'kg', series: [{ label: 'Weight', data: w.points.map((p) => p.weightKg) }], ...(w.points.some((p) => p.targetKg !== null) ? { target: { label: 'Target that day', data: w.points.map((p) => p.targetKg) } } : {}) },
    { type: 'table', columns: ['', 'Result'], rows: [['First weigh-in', `${kg(w.points[0]!.weightKg)} (${shortDate(w.points[0]!.date)})`], ['Last weigh-in', `${kg(w.points.at(-1)!.weightKg)} (${shortDate(w.points.at(-1)!.date)})`], ['Change', w.changeKg === null ? 'Needs two weigh-ins' : signed(w.changeKg, kg)], ['Target at the end', w.endGoals ? kg(w.endGoals.targetKg) : 'Not recorded']], note: w.targetChanges.map((c) => `Target changed from ${kg(c.fromKg)} to ${kg(c.toKg)} on ${shortDate(c.date)}.`).join(' ') || undefined },
  ] : [{ type: 'text', muted: true, text: 'No weigh-ins in this period.' }])

  if (o.include.measurements) {
    const reports = recordedParts(journey.measurements).map((p) => partReport(journey.measurements, p, o.unit, shown)).filter((r) => r !== null)
    add('measurements', 'Body measurements', reports.length ? [{ type: 'table', columns: ['', 'First', 'Latest', 'Change'], rows: reports.map((r) => { const t = (v: number) => readingText(v, r.part, o.unit); return [r.label, `${t(r.first.value)} (${shortDate(r.first.date)})`, `${t(r.latest.value)} (${shortDate(r.latest.date)})`, r.change === null ? 'Measured once' : `${signed(r.change, t)}${r.changePercent === null ? '' : ` (${signed(r.changePercent, (n) => `${n.toFixed(1)}%`)})`}`] }) }] : [{ type: 'text', muted: true, text: 'No body measurements in this period.' }])
  }

  add('achievements', 'Achievements', [{ type: 'table', columns: ['Date', 'Achievement', 'How'], rows: achievements(ctx).filter((a) => a.earnedOn && inRange(a.earnedOn)).sort((a, b) => a.earnedOn!.localeCompare(b.earnedOn!)).map((a) => [shortDate(a.earnedOn!), a.title, a.how]) }])

  // Goals as they stood on the last day of the period, without those that began later.
  const statuses = allGoalStatuses(ctx, shown.to).filter((s) => s.goal.startDate <= shown.to)
  const stateText = { achieved: 'Reached', active: 'In progress', overdue: 'Deadline passed', dropped: 'Stopped' }
  add('goals', 'Goals', [
    { type: 'table', title: 'Your goals', columns: ['Goal', 'Now', 'Target', 'Original', 'Status'], rows: statuses.map((s) => [s.goal.title, s.goal.kind === 'complete' || s.goal.kind === 'milestone' ? (s.achievedOn ? 'Done' : 'Open') : goalNumber(s.goal, s.value), targetText(s.goal, s.target), targetText(s.goal, s.goal.original), s.achievedOn ? `Reached ${shortDate(s.achievedOn)}` : s.percent !== null ? `${stateText[s.state]}, ${s.percent}%` : stateText[s.state]]) },
    { type: 'table', title: 'Targets from Settings', columns: ['Target', 'First recorded', shown.to < source.today ? 'At the end' : 'Now'], rows: configuredGoals(ctx, shown.to).map((c) => [c.label, `${c.original} (${shortDate(c.originalSince)})`, c.changed ? c.current : 'Unchanged']) },
  ])

  if (full) {
    const t = transformation(ctx, o.unit)
    add('transformation', `Day 1 and ${t.nowLabel}`, [
      changeTable(t.body, t.nowLabel, 'Body'), factTable(t.learning, 'Learning'), factTable(t.fitness, 'Fitness'), changeTable(t.strength, 'Latest', 'Strength'), factTable(t.nutrition, 'Nutrition'), factTable(t.consistency, 'Consistency'),
    ])
  }

  if (o.include.photos) {
    const list = [...journey.photos].filter((p) => inRange(p.date)).sort((a, b) => a.date.localeCompare(b.date))
    // First and last of each view: enough to compare, and a report of a sensible size.
    const views = [...new Set(list.map((p) => `${p.view}|${p.label}`))]
    const chosen = views.flatMap((v) => { const of = list.filter((p) => `${p.view}|${p.label}` === v); return of.length > 1 ? [of[0]!, of.at(-1)!] : of })
    add('photos', 'Progress photos', [{ type: 'photos', items: chosen.map((p) => ({ photoId: p.id, fileId: p.fileId, caption: `${p.view === 'custom' ? p.label : VIEW_LABELS[p.view]}, ${fullDate(p.date)}` })) }])
  }

  if (o.include.reflections) {
    const weeks = new Set(datesBetween(shown).map(weekStart))
    const blocks: ReportBlock[] = []
    for (const r of [...journey.reflections].filter((x) => weeks.has(x.weekStart)).sort((a, b) => a.weekStart.localeCompare(b.weekStart))) {
      blocks.push({ type: 'text', label: `Week of ${fullDate(r.weekStart)}`, text: RATINGS.filter((q) => r.ratings[q.key]).map((q) => `${q.label} ${r.ratings[q.key]}/5`).join('  ·  ') || 'No ratings', muted: true, keepWithNext: true })
      for (const q of REFLECTION_QUESTIONS) if (r.answers[q.key]) blocks.push({ type: 'text', label: q.label, text: r.answers[q.key]! })
    }
    add('reflections', 'Weekly reflections', blocks)
    const reviews = journey.reviews.filter((r) => (r.kind === 'final' ? full : o.kind === 'milestone' ? r.day === o.day : inRange(addDaysISO(startDate, r.day - 1)))).sort((a, b) => a.day - b.day)
    add('reviews', 'Reviews', reviews.flatMap((r): ReportBlock[] => {
      const qs = r.kind === 'final' ? FINAL_QUESTIONS : MILESTONE_QUESTIONS
      const answers = qs.filter((q) => r.answers[q.key]).map((q): ReportBlock => ({ type: 'text', label: q.label, text: r.answers[q.key]! }))
      return answers.length ? [{ type: 'text', muted: true, label: r.kind === 'final' ? 'Final review' : `Day ${r.day} review`, text: r.reviewedAt ? `Reviewed on ${fullDate(r.reviewedAt.slice(0, 10))}` : 'Draft, not marked as reviewed', keepWithNext: true }, ...answers] : []
    }))
  }
  if (o.include.notes) {
    const rows = days.flatMap((d) => d.notes.map((note) => [dayLabel(d.date), note.label, note.text]))
    add('notes', 'Private notes', [
      { type: 'table', title: 'Daily notes', columns: ['Date', 'About', 'Note'], rows },
      { type: 'table', title: 'Goal notes', columns: ['Goal', 'Note'], rows: statuses.filter((s) => s.goal.notes).map((s) => [s.goal.title, s.goal.notes]) },
      o.include.measurements && { type: 'table', title: 'Measurement notes', columns: ['Date', 'Note'], rows: journey.measurements.filter((m) => inRange(m.date) && (m.notes || m.conditions)).map((m) => [shortDate(m.date), [m.conditions, m.notes].filter(Boolean).join('. ')]) },
    ])
  }

  add('improve', 'Areas to improve', [said.some((s) => s.tone === 'attention') ? { type: 'list', items: said.filter((s) => s.tone === 'attention').map(({ tone, text }) => ({ tone, text })) } : { type: 'text', muted: true, text: 'Nothing stands out in the records of this period.' }])
  return report()
}

/** The range and compare options that fit each kind of report. */
export function defaultRange(ctx: JourneyContext, kind: Exclude<ReportKind, 'custom' | 'milestone'>): DateRange {
  const day = lastDay(ctx)
  const { startDate, endDate } = ctx.source.challenge
  if (kind === 'daily') return { from: day, to: day }
  if (kind === 'weekly') return { from: weekStart(day), to: addDaysISO(weekStart(day), 6) }
  if (kind === 'monthly') return { from: monthStart(day), to: addDaysISO(monthStart(addDaysISO(monthStart(day), 32)), -1) }
  return { from: startDate, to: endDate }
}
