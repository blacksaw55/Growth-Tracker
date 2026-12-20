import type { ProgressSummary } from '@/types/common'

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Whole-number percentage, safe for a zero total. */
export function percent(completed: number, total: number): number {
  if (total <= 0) return 0
  return Math.round(clamp(completed / total, 0, 1) * 100)
}

export function summarize<T>(items: readonly T[], isDone: (item: T) => boolean): ProgressSummary {
  const completed = items.filter(isDone).length
  return { completed, total: items.length, percent: percent(completed, items.length) }
}

/** `45` → `45 s`, `600` → `10 min`, `5400` → `90 min`, `9000` → `2 h 30 min`. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s === 0) return '0 min'
  if (s < 60) return `${s} s`
  const minutes = Math.floor(s / 60)
  if (minutes <= 90) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** Same as `formatDuration`, for a value in minutes. */
export function formatMinutes(minutes: number): string {
  return formatDuration(minutes * 60)
}

/** Seconds → decimal hours for compact stats: `16200` → `4.5 h`. */
export function formatHours(seconds: number): string {
  const hours = seconds / 3600
  if (hours === 0) return '0 h'
  if (hours < 0.1) return '<0.1 h'
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`
}

/** Seconds → `hh:mm:ss` for the study timer. */
export function formatClock(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}
