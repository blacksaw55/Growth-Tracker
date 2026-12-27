/** What was recorded around the day of a photo, and the difference between two photos. Only real records. */
import type { DateRange } from '@/services/analytics'
import type { BodyMeasurement, LengthUnit, ProgressPhoto } from '@/types/journey'
import type { WeightEntry } from '@/types/weight'
import { addDaysISO, diffInDays } from '@/utils/date'
import { partLabel } from './fields'
import { readingOf, recordedParts, sessionNear } from './measurements'

/** The weigh-in on that day, or the closest one within `maxDays`. */
export function weightNear(weights: readonly WeightEntry[], date: string, maxDays = 3): WeightEntry | null {
  const away = (w: WeightEntry) => Math.abs(diffInDays(date, w.date))
  return [...weights].filter((w) => away(w) <= maxDays).sort((a, b) => away(a) - away(b) || a.date.localeCompare(b.date))[0] ?? null
}
export const sessionOf = (photo: ProgressPhoto, sessions: readonly BodyMeasurement[]): BodyMeasurement | null =>
  sessions.find((m) => m.id === photo.measurementId) ?? sessionNear(sessions, photo.date)

export interface PhotoDifference { label: string; from: number; to: number; change: number; unit: string; fromDate: string; toDate: string }
/** Weight first, then every body part measured around both photos. */
export function photoDifferences(a: ProgressPhoto, b: ProgressPhoto, weights: readonly WeightEntry[], sessions: readonly BodyMeasurement[], unit: LengthUnit): PhotoDifference[] {
  const out: PhotoDifference[] = []
  const wa = weightNear(weights, a.date)
  const wb = weightNear(weights, b.date)
  if (wa && wb) out.push({ label: 'Weight', from: wa.weightKg, to: wb.weightKg, change: wb.weightKg - wa.weightKg, unit: ' kg', fromDate: wa.date, toDate: wb.date })
  const sa = sessionOf(a, sessions)
  const sb = sessionOf(b, sessions)
  if (sa && sb && sa.id !== sb.id) for (const part of recordedParts([sa, sb])) {
    const from = readingOf(sa, part, unit)
    const to = readingOf(sb, part, unit)
    if (from !== null && to !== null) out.push({ label: partLabel(part), from, to, change: to - from, unit: part === 'bodyFat' ? '%' : ` ${unit}`, fromDate: sa.date, toDate: sb.date })
  }
  return out
}

/** The photo closest to a challenge day, within `maxDays`. */
export function photoNearDay(photos: readonly ProgressPhoto[], startDate: string, day: number, maxDays = 5): ProgressPhoto | null {
  const target = addDaysISO(startDate, day - 1)
  const away = (p: ProgressPhoto) => Math.abs(diffInDays(target, p.date))
  return [...photos].filter((p) => away(p) <= maxDays).sort((a, b) => away(a) - away(b))[0] ?? null
}
export const photosIn = (photos: readonly ProgressPhoto[], range: DateRange): ProgressPhoto[] => photos.filter((p) => p.date >= range.from && p.date <= range.to)
