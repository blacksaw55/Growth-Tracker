/** Body measurements: conversion, history and comparisons. Missing is never zero, and no change is called good or bad here. */
import type { DateRange } from '@/services/analytics'
import type { BodyMeasurement, LengthUnit } from '@/types/journey'
import { BODY_PARTS, CUSTOM_PART, PAIRS, partLabel } from './fields'

export const CM_PER_INCH = 2.54
const round1 = (n: number): number => Math.round(n * 10) / 10

/** Exact conversion. Values are stored as typed, so switching units back and forth never changes them. */
export const convertLength = (value: number, from: LengthUnit, to: LengthUnit): number => (from === to ? value : from === 'in' ? value * CM_PER_INCH : value / CM_PER_INCH)

export const isPercentPart = (part: string): boolean => part === 'bodyFat'
/** One value of a session in the unit you want to see. */
export function readingOf(m: BodyMeasurement, part: string, unit: LengthUnit): number | null {
  const value = m.values[part]
  if (value === undefined) return null
  return isPercentPart(part) ? value : convertLength(value, m.unit, unit)
}
export const readingText = (value: number | null, part: string, unit: LengthUnit): string => (value === null ? '—' : isPercentPart(part) ? `${round1(value)}%` : `${round1(value)} ${unit}`)

export interface Reading { id: string; date: string; value: number }
export const sortSessions = (list: readonly BodyMeasurement[]): BodyMeasurement[] =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt.localeCompare(b.createdAt))

/** Every recorded value of a part, oldest first. */
export function partSeries(list: readonly BodyMeasurement[], part: string, unit: LengthUnit, range?: DateRange): Reading[] {
  return sortSessions(list).flatMap((m) => {
    const value = readingOf(m, part, unit)
    return value === null || (range && (m.date < range.from || m.date > range.to)) ? [] : [{ id: m.id, date: m.date, value }]
  })
}

/** Parts with at least one value, in body order, then your own. */
export function recordedParts(list: readonly BodyMeasurement[]): string[] {
  const used = new Set(list.flatMap((m) => Object.keys(m.values)))
  return [...BODY_PARTS.map((p) => p.key).filter((k) => used.has(k)), ...[...used].filter((k) => k.startsWith(CUSTOM_PART)).sort()]
}

export interface PartReport {
  part: string
  label: string
  first: Reading
  previous: Reading | null
  latest: Reading
  /** First to latest; null with a single value. */
  change: number | null
  /** Null for a percentage (body fat): a percent of a percent would mislead. */
  changePercent: number | null
  sincePrevious: number | null
}

export function partReport(list: readonly BodyMeasurement[], part: string, unit: LengthUnit, range?: DateRange): PartReport | null {
  const series = partSeries(list, part, unit, range)
  const first = series[0]
  const latest = series.at(-1)
  if (!first || !latest) return null
  const previous = series.length > 1 ? (series.at(-2) as Reading) : null
  const change = previous ? latest.value - first.value : null
  return {
    part, label: partLabel(part), first, previous, latest, change,
    changePercent: change === null || isPercentPart(part) ? null : (change / first.value) * 100,
    sincePrevious: previous ? latest.value - previous.value : null,
  }
}

/** Left next to right, from the latest session that has both. */
export function sideBySide(list: readonly BodyMeasurement[], unit: LengthUnit): { label: string; date: string; left: number; right: number; difference: number }[] {
  const sessions = sortSessions(list).reverse()
  return PAIRS.flatMap(({ label, left, right }) => {
    const m = sessions.find((s) => s.values[left] !== undefined && s.values[right] !== undefined)
    if (!m) return []
    const l = readingOf(m, left, unit) as number
    const r = readingOf(m, right, unit) as number
    return [{ label, date: m.date, left: l, right: r, difference: l - r }]
  })
}

/** The session closest to a date, within `maxDays` either side. */
export function sessionNear(list: readonly BodyMeasurement[], date: string, maxDays = 3): BodyMeasurement | null {
  const distance = (m: BodyMeasurement) => Math.abs(Date.parse(m.date) - Date.parse(date)) / 86_400_000
  return sortSessions(list).filter((m) => distance(m) <= maxDays).sort((a, b) => distance(a) - distance(b))[0] ?? null
}
