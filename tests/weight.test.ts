import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkPlateau, monthlyAverages, weeklyAverages, weightProgress } from '@/services/weight'
import type { WeightEntry } from '@/types/weight'

const entry = (date: string, weightKg: number): WeightEntry => ({ id: date, date, weightKg, note: '', createdAt: date, updatedAt: date })

describe('averages', () => {
  // Mon 21 Dec … and the following week.
  const entries = [entry('2026-12-21', 71), entry('2026-12-23', 71.4), entry('2026-12-27', 71.2), entry('2026-12-29', 71.6), entry('2027-01-02', 71.8)]

  it('groups weigh-ins by Monday–Sunday week and shows the change', () => {
    const weeks = weeklyAverages(entries)
    assert.deepEqual(weeks.map((w) => w.start), ['2026-12-21', '2026-12-28'])
    assert.deepEqual(weeks.map((w) => w.averageKg), [71.2, 71.7])
    assert.deepEqual(weeks.map((w) => w.changeKg), [null, 0.5])
    assert.equal(weeks[0]?.entries, 3)
  })

  it('compares calendar months', () => {
    const months = monthlyAverages(entries)
    assert.deepEqual(months.map((m) => m.start), ['2026-12-01', '2027-01-01'])
    assert.equal(months[1]?.averageKg, 71.8)
    assert.equal(months[1]?.changeKg, 0.5)
  })
})

describe('progress', () => {
  it('has no current weight before the first weigh-in (nothing is invented)', () => {
    const p = weightProgress([], 71, 75)
    assert.deepEqual([p.currentKg, p.gainedKg, p.remainingKg, p.percent], [null, null, null, 0])
  })

  it('uses the latest weigh-in for gained and remaining', () => {
    const p = weightProgress([entry('2026-12-25', 72), entry('2026-12-21', 71.2)], 71, 75)
    assert.deepEqual([p.currentKg, p.gainedKg, p.remainingKg, p.percent], [72, 1, 3, 25])
  })
})

describe('two-week plateau check', () => {
  const today = '2027-01-04'

  it('needs at least two weigh-ins in each week before saying anything', () => {
    const c = checkPlateau([entry('2027-01-03', 71), entry('2026-12-20', 71)], today)
    assert.equal(c.enoughData, false)
    assert.equal(c.stalled, false)
  })

  it('flags a flat two weeks (weekly averages, not single days)', () => {
    const flat = [entry('2026-12-16', 71.2), entry('2026-12-20', 71.0), entry('2027-01-01', 71.3), entry('2027-01-04', 70.9)]
    assert.equal(checkPlateau(flat, today).stalled, true)
  })

  it('stays quiet when the average is going up', () => {
    const rising = [entry('2026-12-16', 71.0), entry('2026-12-20', 71.2), entry('2027-01-01', 71.6), entry('2027-01-04', 71.5)]
    assert.equal(checkPlateau(rising, today).stalled, false)
  })
})
