/**
 * Which reminders are due right now. Pure: the store supplies the time, the
 * plan and what is already done. Reminders work while the app is open (in a
 * tab or installed). Reminding you when it is closed needs a push server —
 * see README › Reminders.
 */
export type ReminderKind = 'morning' | 'study' | 'workout' | 'meals' | 'water' | 'weight' | 'evening'

export interface ReminderSettings {
  enabled: Record<ReminderKind, boolean>
  /** `HH:mm`, for the kinds that don't follow your schedule. */
  times: { morning: string; weight: string; evening: string }
  waterEveryMinutes: number
  quiet: { enabled: boolean; from: string; to: string }
  /** Also show a system notification (needs permission). */
  system: boolean
}

export interface PlannedReminder {
  /** Unique per day, so it is shown once (across tabs too). */
  id: string
  kind: ReminderKind
  minutes: number
  title: string
  body: string
  path: string
}

export const REMINDER_KINDS: { kind: ReminderKind; label: string; hint: string }[] = [
  { kind: 'morning', label: 'Morning routine', hint: 'At the time you set' },
  { kind: 'study', label: 'Study sessions', hint: 'When a study slot starts' },
  { kind: 'workout', label: 'Workout', hint: 'At your workout time, on gym days' },
  { kind: 'meals', label: 'Meals', hint: 'At your meal times' },
  { kind: 'water', label: 'Water', hint: 'Through the day, until you reach your target' },
  { kind: 'weight', label: 'Weigh-in', hint: 'At the time you set, if you haven’t weighed in' },
  { kind: 'evening', label: 'Evening review', hint: 'At the time you set, if anything is left' },
]

/** Everything is off until you turn it on. */
export const defaultReminderSettings = (): ReminderSettings => ({
  enabled: { morning: false, study: false, workout: false, meals: false, water: false, weight: false, evening: false },
  times: { morning: '06:30', weight: '07:00', evening: '21:30' },
  waterEveryMinutes: 120,
  quiet: { enabled: true, from: '22:30', to: '06:00' },
  system: false,
})

/** A reminder is still useful this long after its time (e.g. the app was just opened). */
export const GRACE_MINUTES = 20

const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** Quiet hours may cross midnight. */
export function isQuiet(quiet: ReminderSettings['quiet'], minutes: number): boolean {
  if (!quiet.enabled) return false
  const from = minutesOf(quiet.from)
  const to = minutesOf(quiet.to)
  if (from === to) return false
  return from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to
}

export interface ReminderContext {
  date: string
  minutes: number
  /** Today's checklist. */
  items: { id: string; time: string; title: string; detail?: string; completed: boolean; optional?: boolean; kind: 'study' | 'workout' | 'meals' | null }[]
  /** All study planned for today is done. */
  studyDone: boolean
  waterReached: boolean
  weighedIn: boolean
}

export function dueReminders(settings: ReminderSettings, ctx: ReminderContext): PlannedReminder[] {
  if (isQuiet(settings.quiet, ctx.minutes)) return []
  const plan: PlannedReminder[] = []
  const add = (kind: ReminderKind, key: string, minutes: number, title: string, body: string, path: string) => {
    if (settings.enabled[kind]) plan.push({ id: `${ctx.date}:${kind}:${key}`, kind, minutes, title, body, path })
  }
  const left = ctx.items.filter((i) => !i.completed && !i.optional).length

  if (left > 0) add('morning', 'day', minutesOf(settings.times.morning), 'Good morning', 'Your plan for today is ready.', '/')
  for (const item of ctx.items) {
    if (!item.kind || item.completed || (item.kind === 'study' && ctx.studyDone)) continue
    const [title, path] = item.kind === 'study' ? ['Time to study', '/learning'] : item.kind === 'workout' ? ['Workout time', '/fitness'] : ['Meal time', '/fitness']
    add(item.kind, item.id, minutesOf(item.time), title as string, item.detail ? `${item.title} — ${item.detail}` : item.title, path as string)
  }
  if (!ctx.waterReached) {
    const every = Math.max(30, settings.waterEveryMinutes)
    for (let m = settings.quiet.enabled ? minutesOf(settings.quiet.to) + every : 8 * 60; m < 24 * 60; m += every) add('water', String(m), m, 'Drink some water', 'You haven’t reached today’s target yet.', '/')
  }
  if (!ctx.weighedIn) add('weight', 'day', minutesOf(settings.times.weight), 'Weigh-in', 'Log today’s weight.', '/fitness')
  if (left > 0) add('evening', 'day', minutesOf(settings.times.evening), 'Review your day', `${left} thing${left === 1 ? ' is' : 's are'} still open on today’s checklist.`, '/')

  return plan.filter((r) => ctx.minutes >= r.minutes && ctx.minutes < r.minutes + GRACE_MINUTES)
}
