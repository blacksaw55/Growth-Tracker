/**
 * Regression: editing the study schedule must never change past days on the
 * dashboard (planned tasks, completed tasks, completion %), including days
 * the app was never opened.
 */
import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'

// Wednesday 23 Dec 2026, 08:30 in Asia/Kolkata. The challenge starts on Monday 21,
// but the app is opened for the first time today: Monday and Tuesday were never opened.
const h = await setupStores('2026-12-23T03:00:00Z')
let s = await h.boot()

const dayOn = (date: string) => s.dashboard.week.find((d) => d.date === date)?.activity
const withoutWeekday = (weekday: number) => s.learning.schedule.filter((slot) => slot.weekday !== weekday)

describe('study schedule history', () => {
  after(() => h.reset())

  it('starts with Monday 21 Dec in the challenge and a Monday study slot', () => {
    assert.ok(s.preferences.setChallengeSettings({ ...s.preferences.challengeSettings, challengeStartDate: '2026-12-21' }, s.learning.weeklyCapacityMinutes).ok)
    assert.equal(h.todayISO.value, '2026-12-23')
    assert.ok(s.learning.schedule.some((slot) => slot.weekday === 1))
    assert.ok(dayOn('2026-12-21'))
  })

  it('removing Monday’s slot keeps an unopened Monday’s planned tasks and percentage', () => {
    const before = { ...dayOn('2026-12-21')! }
    assert.ok(before.tasksPlanned > 0)
    assert.ok(s.learning.saveSchedule(withoutWeekday(1)).ok)
    assert.deepEqual({ ...dayOn('2026-12-21')! }, before, 'Monday 21 is unchanged')
    assert.ok(s.learning.scheduleOn('2026-12-21').some((slot) => slot.weekday === 1))
    assert.ok(!s.learning.scheduleOn('2026-12-28').some((slot) => slot.weekday === 1), 'next Monday follows the new schedule')
    assert.ok(!s.learning.scheduleOn('2026-12-23').some((slot) => slot.weekday === 1), 'today uses the new schedule')
  })

  it('a second edit on the same day keeps the version that applied to past days', () => {
    const before = { ...dayOn('2026-12-21')! }
    assert.ok(s.learning.saveSchedule(withoutWeekday(2)).ok)
    s.learning.resetSchedule()
    assert.deepEqual({ ...dayOn('2026-12-21')! }, before)
  })

  it('ticks on a past day keep their completion when that day’s slot is removed later', async () => {
    // Thursday: tick a study block and wake-up.
    await h.advanceDays(1)
    const study = s.dashboard.schedule.find((i) => i.category === 'learning')
    assert.ok(study, 'Thursday has a study block')
    assert.ok(s.dashboard.setScheduleItemCompleted(study.id, true).ok)
    assert.ok(s.dashboard.setScheduleItemCompleted('wake', true).ok)
    const thursday = { ...dayOn('2026-12-24')! }
    assert.equal(thursday.tasksCompleted, 2)

    // Friday: remove Thursday's study slot.
    await h.advanceDays(1)
    assert.ok(s.learning.saveSchedule(withoutWeekday(4)).ok)
    assert.deepEqual({ ...dayOn('2026-12-24')! }, thursday, 'Thursday keeps 2 of N done')
    assert.ok(!s.learning.scheduleOn('2026-12-31').some((slot) => slot.weekday === 4))
  })

  it('history survives a refresh', async () => {
    const monday = { ...dayOn('2026-12-21')! }
    const thursday = { ...dayOn('2026-12-24')! }
    await h.save()
    s = await h.boot()
    assert.deepEqual({ ...dayOn('2026-12-21')! }, monday)
    assert.deepEqual({ ...dayOn('2026-12-24')! }, thursday)
  })
})

describe('saved learning data', () => {
  it('upgrades v2 (no history) to v3 without losing anything', async () => {
    const { migrateLearning } = await import('@/services/persistence/migrations')
    const { isLearningState } = await import('@/services/persistence/validators')
    const stored = JSON.parse(h.memory.get('my-growth-tracker:learning')!) as { data: Record<string, unknown> }
    const { scheduleHistory: _history, ...v2 } = stored.data
    void _history
    assert.equal(isLearningState(v2), false, 'v2 data is not taken as current')
    const v3 = migrateLearning(v2, 2)
    assert.ok(v3 && isLearningState(v3))
    assert.deepEqual(v3.scheduleHistory, {})
    assert.deepEqual(v3.schedule, v2.schedule)
    assert.deepEqual(v3.topics, v2.topics)
  })

  it('two tabs: versions recorded in each are all kept', async () => {
    const { mergeLearningState } = await import('@/services/persistence/merge')
    const stored = JSON.parse(h.memory.get('my-growth-tracker:learning')!) as { data: Parameters<typeof mergeLearningState>[0] }
    const base = { ...stored.data, scheduleHistory: {} }
    const slots = base.schedule
    const merged = mergeLearningState(base, { ...base, scheduleHistory: { '2026-12-22': slots } }, { ...base, scheduleHistory: { '2026-12-23': slots.slice(1) } })
    assert.deepEqual(Object.keys(merged.scheduleHistory).sort(), ['2026-12-22', '2026-12-23'])
  })
})
