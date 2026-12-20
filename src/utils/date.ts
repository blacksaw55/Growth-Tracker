const LOCALE = 'en-GB'
const DAY_MS = 86_400_000

const longDateFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const shortDateFormat = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })
const dayMonthFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const weekdayShortFormat = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' })
const weekdayLongFormat = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' })

/** JS weekday numbers in Monday-first display order. */
export const WEEKDAYS_MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0] as const

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** `0` → `Sunday`, `1` → `Monday` … */
export function weekdayName(weekday: number, short = false): string {
  const name = WEEKDAY_NAMES[((weekday % 7) + 7) % 7] ?? 'Sunday'
  return short ? name.slice(0, 3) : name
}

/** Local calendar date as `YYYY-MM-DD` (no UTC shift). */
export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Parses `YYYY-MM-DD` as a local date at midnight. */
export function parseISODate(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isISODate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseISODate(value).getTime())
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Whole calendar days from `fromISO` to `toISO` (negative if `toISO` is earlier). */
export function diffInDays(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / DAY_MS)
}

/** Monday of the week containing `date`, at local midnight. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (start.getDay() + 6) % 7 // Monday = 0
  start.setDate(start.getDate() - offset)
  return start
}

/** The seven ISO dates (Mon → Sun) of the week containing `date`. */
export function weekDates(date: Date): string[] {
  const monday = startOfWeek(date)
  return Array.from({ length: 7 }, (_, i) => toISODate(addDays(monday, i)))
}

export const formatLongDate = (date: Date): string => longDateFormat.format(date)
export const formatShortDate = (date: Date): string => shortDateFormat.format(date)
export const formatDayMonth = (date: Date): string => dayMonthFormat.format(date)
export const formatWeekdayShort = (date: Date): string => weekdayShortFormat.format(date)
export const formatWeekdayLong = (date: Date): string => weekdayLongFormat.format(date)

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/** `HH:mm` → minutes since midnight. */
export function toMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}

/** Minutes between two `HH:mm` times on the same day (0 if `end` is not after `start`). */
export function minutesBetween(start: string, end: string): number {
  return Math.max(0, toMinutes(end) - toMinutes(start))
}

/** `HH:mm` (24h) → `6:15 AM`. */
export function formatTime(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

/** `20:00`, `21:30` → `8:00 – 9:30 PM`; mixed periods keep both suffixes. */
export function formatTimeRange(start: string, end: string): string {
  const from = formatTime(start)
  const to = formatTime(end)
  const samePeriod = from.slice(-2) === to.slice(-2)
  return `${samePeriod ? from.slice(0, -3) : from} – ${to}`
}

export function greetingFor(minutesOfDay: number): string {
  const hour = Math.floor(minutesOfDay / 60)
  if (hour < 5) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

// ── Time zones ──────────────────────────────────────────────────────────────

/** The challenge's default time zone. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata'

/** Time zones offered in Settings (any valid IANA zone is accepted). */
export const COMMON_TIME_ZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
] as const

const zoneFormatters = new Map<string, Intl.DateTimeFormat>()

function zoneFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = zoneFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    zoneFormatters.set(timeZone, formatter)
  }
  return formatter
}

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false
  try {
    zoneFormatter(value)
    return true
  } catch {
    return false
  }
}

function zonedParts(date: Date, timeZone: string): Record<string, string> {
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE
  return Object.fromEntries(zoneFormatter(zone).formatToParts(date).map((p) => [p.type, p.value]))
}

/** Calendar date (`YYYY-MM-DD`) of `date` in `timeZone`. */
export function isoDateInZone(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone)
  return `${p.year}-${p.month}-${p.day}`
}

/** Minutes since midnight of `date` in `timeZone`. */
export function minutesOfDayInZone(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone)
  return (Number(p.hour) % 24) * 60 + Number(p.minute)
}

/** `addDays` for ISO date strings. */
export function addDaysISO(iso: string, days: number): string {
  return toISODate(addDays(parseISODate(iso), days))
}

/** Weekday (0 = Sunday) of an ISO date. */
export function weekdayOf(iso: string): number {
  return parseISODate(iso).getDay()
}
