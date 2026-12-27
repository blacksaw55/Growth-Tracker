import type { DayRecord, GoalDays, PeriodSummary } from '@/services/analytics'
import { formatDayMonth, parseISODate, weekdayName, weekdayOf } from '@/utils/date'
import type { Metric } from './MetricTable.vue'

export const shortDate = (iso: string): string => formatDayMonth(parseISODate(iso))
export const dayLabel = (iso: string): string => `${weekdayName(weekdayOf(iso), true)}, ${shortDate(iso)}`
export const minutesText = (minutes: number): string => {
  const m = Math.round(minutes)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}
export const litres = (ml: number): string => `${(ml / 1000).toFixed(ml % 1000 ? 2 : 1)} L`
export const grams = (g: number): string => `${Math.round(g)} g`
export const kcal = (n: number): string => `${Math.round(n).toLocaleString('en-IN')} kcal`
export const kg = (n: number): string => `${(Math.round(n * 10) / 10).toFixed(1)} kg`
export const signed = (n: number, text: (n: number) => string): string => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${text(Math.abs(n))}`
export const daysMet = (g: GoalDays | null): string => (g && g.of ? `${g.met} of ${g.of} days` : '—')
const share = (g: GoalDays | null): number | null => (g && g.of ? Math.round((g.met / g.of) * 100) : null)

function metric(label: string, now: number | null, before: number | null | undefined, text: (n: number) => string, differenceText = text): Metric {
  const out: Metric = { label, now: now === null ? '—' : text(now), before: before === null || before === undefined ? '—' : text(before) }
  if (now !== null && before !== null && before !== undefined) {
    const diff = now - before
    out.change = signed(diff, differenceText)
    if (Math.round(diff * 100) !== 0) out.better = diff > 0
  }
  return out
}
const pct = (n: number): string => `${Math.round(n)}%`
/** The difference between two percentages is in points, not percent. */
const points = (n: number): string => `${Math.round(n)} pts`

/** The comparison rows used by the range view and the weekly / monthly reports. */
export function comparison(now: PeriodSummary, before: PeriodSummary | null): Metric[] {
  const attended = (p: PeriodSummary | null) => (p && p.fitness.planned ? (p.fitness.completed / p.fitness.planned) * 100 : null)
  const rows = [
    metric('Daily routine', now.routinePercent, before?.routinePercent, pct, points),
    metric('Study time', now.learning.minutes, before?.learning.minutes, minutesText),
    metric('Topics completed', now.learning.topics, before?.learning.topics, String),
    metric('Planned workouts done', attended(now), attended(before), pct, points),
    metric('Meals eaten as planned', now.nutrition.mealPercent, before?.nutrition.mealPercent, pct, points),
    metric('Protein target days', share(now.nutrition.protein), share(before?.nutrition.protein ?? null), pct, points),
    metric('Water target days', share(now.nutrition.water), share(before?.nutrition.water ?? null), pct, points),
  ]
  // Up or down isn't "better" by itself: it depends on the target.
  const weight = metric('Weight change', now.weight.changeKg, before?.weight.changeKg, (n) => signed(n, kg).replace('±', ''))
  return [...rows, { label: weight.label, now: weight.now, before: weight.before }]
}

export interface ChartPoint {
  label: string
  title: string
  days: DayRecord[]
}

/** One point per day, or per week once there are more than 31 days (so bars stay readable on a phone). */
export function chartPoints(days: readonly DayRecord[], weekOf: (date: string) => string): { points: ChartPoint[]; weekly: boolean } {
  if (days.length <= 31) return { weekly: false, points: days.map((d) => ({ label: shortDate(d.date), title: dayLabel(d.date), days: [d] })) }
  const weeks = new Map<string, DayRecord[]>()
  for (const d of days) weeks.set(weekOf(d.date), [...(weeks.get(weekOf(d.date)) ?? []), d])
  return { weekly: true, points: [...weeks.values()].map((list) => ({ label: shortDate(list[0]!.date), title: `${shortDate(list[0]!.date)} – ${shortDate(list.at(-1)!.date)}`, days: list })) }
}

export const mean = (values: readonly number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
