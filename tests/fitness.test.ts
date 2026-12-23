import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDefaultSchedule, createDefaultTemplates } from '@/data/workoutPlan'
import {
  attendance,
  createSession,
  exerciseKey,
  personalBests,
  planFromSchedule,
  previousPerformance,
  sessionElapsedMs,
} from '@/services/fitness'
import type { DayFitnessPlan, WorkoutSession } from '@/types/fitness'

let n = 0
const newId = (p: string) => `${p}-${++n}`
const templates = createDefaultTemplates()

function session(date: string, startedAt: string, sets: Record<string, [number | null, number | null][]>, status: WorkoutSession['status'] = 'completed'): WorkoutSession {
  const s = createSession({ id: newId('w'), date, template: null, title: 'Test', nowIso: startedAt, nowMs: 0, newId })
  s.status = status
  s.exercises = Object.entries(sets).map(([name, rows]) => ({
    id: newId('sx'),
    name,
    kind: 'reps',
    targetSets: 3,
    repMin: 8,
    repMax: 12,
    targetDurationSec: 0,
    completed: true,
    notes: '',
    sets: rows.map(([weightKg, reps]) => ({ id: newId('set'), weightKg, reps, durationSec: null, done: true })),
  }))
  return s
}

describe('default plan', () => {
  it('trains Mon, Tue, Thu and Sat; Wed/Fri recovery; Sun rest', () => {
    const schedule = createDefaultSchedule()
    const kinds = [0, 1, 2, 3, 4, 5, 6].map((d) => planFromSchedule(schedule, d).kind)
    assert.deepEqual(kinds, ['rest', 'workout', 'workout', 'recovery', 'workout', 'recovery', 'workout'])
    assert.equal(planFromSchedule(schedule, 1).templateId, 'upper-a')
    assert.equal(planFromSchedule(schedule, 6).templateId, 'lower-b')
    assert.equal(planFromSchedule(schedule, 3).templateId, null, 'no gym workout on recovery days')
  })

  it('uses 3 × 8–12 defaults, time for planks, and no prescribed weights', () => {
    const lowerA = templates.find((t) => t.id === 'lower-a')!
    const plank = lowerA.exercises.find((e) => e.name === 'Plank')!
    assert.equal(plank.kind, 'time')
    for (const ex of lowerA.exercises.filter((e) => e.kind === 'reps')) assert.deepEqual([ex.sets, ex.repMin, ex.repMax], [3, 8, 12])
    const s = createSession({ id: 'w', date: '2026-12-21', template: lowerA, title: 'Lower A', nowIso: 'x', nowMs: 0, newId })
    assert.ok(s.exercises.flatMap((e) => e.sets).every((set) => set.weightKg === null && set.reps === null))
  })
})

describe('sessions', () => {
  it('copies the template, so later template edits do not change the session', () => {
    const template = structuredClone(templates[0]!)
    const s = createSession({ id: 'w', date: '2026-12-21', template, title: template.name, nowIso: 'x', nowMs: 0, newId })
    template.exercises[0]!.name = 'Renamed'
    template.exercises.pop()
    assert.equal(s.exercises[0]!.name, 'Bench press')
    assert.equal(s.exercises.length, 6)
  })

  it('pauses: elapsed time excludes the paused period', () => {
    const s = { activeMs: 10 * 60_000, runningSince: null }
    assert.equal(sessionElapsedMs(s, 999_999_999), 10 * 60_000)
    assert.equal(sessionElapsedMs({ activeMs: 60_000, runningSince: 1_000 }, 61_000), 120_000)
  })
})

describe('progressive overload helpers', () => {
  const older = session('2026-12-14', '2026-12-14T06:30:00Z', { 'Bench press': [[40, 10], [40, 9]] })
  const newer = session('2026-12-17', '2026-12-17T06:30:00Z', { 'bench  Press ': [[42.5, 8]] })
  const inProgress = session('2026-12-21', '2026-12-21T06:30:00Z', { 'Bench press': [[45, 5]] }, 'in_progress')

  it('shows the latest earlier finished performance, matched by name', () => {
    assert.equal(exerciseKey(' Bench  PRESS '), 'bench press')
    const prev = previousPerformance([older, newer, inProgress], 'Bench press', inProgress)
    assert.equal(prev?.date, '2026-12-17')
    assert.deepEqual(prev?.sets.map((s) => [s.weightKg, s.reps]), [[42.5, 8]])
    assert.equal(previousPerformance([older], 'Bench press', older), null, 'not its own sets')
  })

  it('personal bests: heaviest weight, then more reps at that weight; in-progress ignored', () => {
    const tie = session('2026-12-19', '2026-12-19T06:30:00Z', { 'Bench press': [[42.5, 10]] })
    const [bench] = personalBests([older, newer, tie, inProgress])
    assert.equal(bench?.weightKg, 42.5)
    assert.equal(bench?.repsAtWeight, 10)
    assert.equal(bench?.maxReps, 10)
    assert.equal(bench?.date, '2026-12-19')
  })
})

describe('attendance', () => {
  const schedule = createDefaultSchedule()
  const planFor = (date: string): DayFitnessPlan => planFromSchedule(schedule, new Date(`${date}T00:00:00`).getDay())
  // Mon 21 – Sun 27 Dec 2026
  const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']

  it('only planned gym days count; recovery and rest days never lower it', () => {
    const a = attendance(week, planFor, new Set(['2026-12-21', '2026-12-22']))
    assert.deepEqual([a.completed, a.planned, a.percent], [2, 4, 50])
  })

  it('an extra workout on a recovery day is credited, capped at the plan', () => {
    const a = attendance(week, planFor, new Set(['2026-12-21', '2026-12-22', '2026-12-23']))
    assert.equal(a.completed, 3)
    const all = attendance(week, planFor, new Set(week))
    assert.deepEqual([all.completed, all.planned, all.extra, all.percent], [4, 4, 3, 100])
  })
})
