/**
 * Pure body-weight logic: weekly and monthly averages, progress and the
 * gentle plateau suggestion. Unit-tested in `weight.test.ts`.
 */
import type { PeriodAverage, WeightEntry } from '@/types/weight'
import { addDaysISO, formatDayMonth, parseISODate, startOfWeek, toISODate } from '@/utils/date'

export const WEIGHT_LIMITS = { min: 30, max: 250 } as const

export const round1 = (n: number): number => Math.round(n * 10) / 10
const round2 = (n: number): number => Math.round(n * 100) / 100

const byDate = (a: WeightEntry, b: WeightEntry): number => a.date.localeCompare(b.date)

export function sortEntries(entries: readonly WeightEntry[]): WeightEntry[] {
  return [...entries].sort(byDate)
}

export function average(values: readonly number[]): number | null {
  return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null
}

function periodAverages(entries: readonly WeightEntry[], periodOf: (date: string) => string, label: (start: string) => string): PeriodAverage[] {
  const groups = new Map<string, number[]>()
  for (const entry of sortEntries(entries)) {
    const key = periodOf(entry.date)
    groups.set(key, [...(groups.get(key) ?? []), entry.weightKg])
  }
  let previous: number | null = null
  return [...groups.entries()].map(([start, values]) => {
    const averageKg = average(values) ?? 0
    const result: PeriodAverage = {
      start,
      label: label(start),
      averageKg,
      entries: values.length,
      changeKg: previous === null ? null : round2(averageKg - previous),
    }
    previous = averageKg
    return result
  })
}

export const weekStartOf = (date: string): string => toISODate(startOfWeek(parseISODate(date)))

/** Monday-to-Sunday averages, oldest first. Weeks without weigh-ins are skipped. */
export function weeklyAverages(entries: readonly WeightEntry[]): PeriodAverage[] {
  return periodAverages(entries, weekStartOf, (start) => `${formatDayMonth(parseISODate(start))} – ${formatDayMonth(parseISODate(addDaysISO(start, 6)))}`)
}

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })

/** Calendar-month averages, oldest first. */
export function monthlyAverages(entries: readonly WeightEntry[]): PeriodAverage[] {
  return periodAverages(entries, (date) => `${date.slice(0, 7)}-01`, (start) => monthFormat.format(parseISODate(start)))
}

/** Average of the entries in the 7 days ending on `end` (inclusive). */
export function rollingAverage(entries: readonly WeightEntry[], end: string, days = 7): { averageKg: number | null; entries: number } {
  const start = addDaysISO(end, -(days - 1))
  const values = entries.filter((e) => e.date >= start && e.date <= end).map((e) => e.weightKg)
  return { averageKg: average(values), entries: values.length }
}

export interface PlateauCheck {
  /** True when the last 7 days average no more than the 7 days two weeks earlier. */
  stalled: boolean
  /** Enough weigh-ins in both windows (2 each) to compare. */
  enoughData: boolean
  recentKg: number | null
  earlierKg: number | null
}

/**
 * Has weight not gone up over two weeks? Compares the 7-day average ending
 * today with the 7-day average ending 14 days ago, using averages so one
 * heavy or light morning doesn't trigger it. Never changes the diet.
 */
export function checkPlateau(entries: readonly WeightEntry[], today: string): PlateauCheck {
  const recent = rollingAverage(entries, today)
  const earlier = rollingAverage(entries, addDaysISO(today, -14))
  const enoughData = recent.entries >= 2 && earlier.entries >= 2
  const stalled = enoughData && recent.averageKg !== null && earlier.averageKg !== null && recent.averageKg - earlier.averageKg <= 0.1
  return { stalled, enoughData, recentKg: recent.averageKg, earlierKg: earlier.averageKg }
}

export interface WeightProgress {
  startKg: number
  targetKg: number
  /** Latest weigh-in, or null before the first one. */
  currentKg: number | null
  gainedKg: number | null
  remainingKg: number | null
  /** Share of the start → target distance covered (0–100). */
  percent: number
}

export function weightProgress(entries: readonly WeightEntry[], startKg: number, targetKg: number): WeightProgress {
  const latest = sortEntries(entries).at(-1) ?? null
  const currentKg = latest?.weightKg ?? null
  const span = targetKg - startKg
  // Work from the rounded (displayed) values so 71.3 kg of 71 → 75 is 8% (0.3 / 4 = 7.5%), not 7% from 0.29999…
  const covered = currentKg === null ? 0 : round1(currentKg - startKg)
  const remaining = currentKg === null ? span : round1(targetKg - currentKg)
  const reached = span !== 0 && Math.sign(remaining) !== Math.sign(span)
  let pct = currentKg === null || span === 0 ? 0 : Math.round(Number((Math.min(1, Math.max(0, covered / span)) * 100).toFixed(6)))
  // Never show 100% before the target is actually reached, or less than 100% after.
  if (reached || remaining === 0) pct = 100
  else if (pct >= 100) pct = 99
  return {
    startKg,
    targetKg,
    currentKg,
    gainedKg: currentKg === null ? null : round1(currentKg - startKg),
    remainingKg: currentKg === null ? null : round1(targetKg - currentKg),
    percent: pct,
  }
}

/**
 * Two devices logged a weigh-in for the same date. The one already on the
 * server is kept; a different value from this device is added to its note
 * instead of being dropped. Returns true when the entries changed.
 */
export function resolveDuplicateWeighIns(entries: WeightEntry[], isSynced: (id: string) => boolean, nowIso: string): WeightEntry[] | null {
  const byDate = new Map<string, WeightEntry[]>()
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e])
  let changed = false
  const drop = new Set<string>()
  for (const group of byDate.values()) {
    if (group.length < 2) continue
    const keep = group.find((e) => isSynced(e.id))
    if (!keep) continue
    for (const e of group) {
      if (e.id === keep.id || isSynced(e.id)) continue
      if (e.weightKg !== keep.weightKg || (e.note && e.note !== keep.note)) {
        keep.note = [keep.note, `Also logged on another device: ${e.weightKg.toFixed(1)} kg${e.note ? ` (${e.note})` : ''}`].filter(Boolean).join(' · ').slice(0, 200)
        keep.updatedAt = nowIso
      }
      drop.add(e.id)
      changed = true
    }
  }
  return changed ? entries.filter((e) => !drop.has(e.id)) : null
}
