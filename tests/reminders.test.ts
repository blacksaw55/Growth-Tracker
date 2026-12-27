import assert from 'node:assert/strict'
import { it } from 'node:test'
import { defaultReminderSettings, dueReminders, isQuiet, REMINDER_KINDS, type ReminderContext } from '@/services/reminders'

const ctx = (time: string, over: Partial<ReminderContext> = {}): ReminderContext => {
  const [h, m] = time.split(':').map(Number) as [number, number]
  return {
    date: '2026-12-21', minutes: h * 60 + m, studyDone: false, waterReached: false, weighedIn: false,
    items: [
      { id: 'lunch', time: '13:00', title: 'Lunch', completed: false, kind: 'meals' },
      { id: 'gym', time: '18:00', title: 'Upper', completed: false, kind: 'workout' },
      { id: 'slot', time: '20:00', title: 'Study', completed: false, kind: 'study' },
    ],
    ...over,
  }
}
const on = () => {
  const s = defaultReminderSettings()
  for (const { kind } of REMINDER_KINDS) s.enabled[kind] = true
  return s
}
const kinds = (s: ReturnType<typeof on>, c: ReminderContext) => dueReminders(s, c).map((r) => r.kind)

it('nothing is sent until a reminder is turned on', () => {
  for (const t of ['06:30', '13:00', '18:00', '21:30']) assert.deepEqual(dueReminders(defaultReminderSettings(), ctx(t)), [])
})
it('follows the schedule, and only for a short while after the time', () => {
  assert.ok(kinds(on(), ctx('13:00')).includes('meals'))
  assert.ok(kinds(on(), ctx('13:19')).includes('meals'))
  assert.ok(!kinds(on(), ctx('13:20')).includes('meals'))
  assert.ok(!kinds(on(), ctx('12:59')).includes('meals'))
})
it('skips what is already done', () => {
  const done = { studyDone: true, waterReached: true, weighedIn: true, items: ctx('13:00').items.map((i) => ({ ...i, completed: true })) }
  for (let h = 6; h < 22; h++) for (const m of ['00', '30']) assert.deepEqual(kinds(on(), ctx(`${h}:${m}`, done)), [], `${h}:${m}`)
})
it('respects quiet hours, also across midnight', () => {
  const quiet = { enabled: true, from: '22:30', to: '06:00' }
  assert.deepEqual(['22:29', '22:30', '03:00', '05:59', '06:00'].map((t) => isQuiet(quiet, ctx(t).minutes)), [false, true, true, true, false])
  assert.equal(isQuiet({ enabled: true, from: '13:00', to: '14:00' }, 13 * 60 + 5), true)
  const s = on()
  s.quiet = { enabled: true, from: '12:30', to: '14:00' }
  assert.deepEqual(kinds(s, ctx('13:00')), [])
})
it('each reminder has one id per day, so it can only be shown once', () => {
  const ids = (t: string) => dueReminders(on(), ctx(t)).filter((r) => r.kind === 'meals').map((r) => r.id)
  assert.deepEqual(ids('13:00'), ids('13:10'))
})
