/** Stage 3.1 regression tests: water, notes, PG estimates, monthly analytics, finishing checks, history and weight rounding. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FOODS } from '@/data/foods'
import { createDefaultMealTemplates, createDefaultSlots, createDefaultWeeklyPlan } from '@/data/mealPlan'
import { createDefaultSchedule } from '@/data/workoutPlan'
import {
  createSession,
  monthWorkoutStats,
  personalBestEvents,
  planFromSchedule,
  previousMonth,
  setCounts,
  strengthProgression,
} from '@/services/fitness'
import {
  applyPgEstimates,
  buildDayMeals,
  emptyDay,
  formatWater,
  gapTo,
  isEstimablePgFood,
  sumItems,
  summarizeDay,
  summarizeWater,
  toLoggedFood,
  waterFromMeals,
} from '@/services/nutrition'
import { mergeNutritionState } from '@/services/persistence/merge'
import { migrateNutrition, migratePreferences } from '@/services/persistence/migrations'
import { isNutritionState, isPreferences } from '@/services/persistence/validators'
import { weightProgress } from '@/services/weight'
import type { DayFitnessPlan, WorkoutSession } from '@/types/fitness'
import type { DayNutrition, FoodItem, NutritionState } from '@/types/nutrition'

const foods = new Map(FOODS.map((f) => [f.id, f]))
const food = (id: string) => foods.get(id) as FoodItem

function monday(overrides: { foods?: Map<string, FoodItem> } = {}): DayNutrition {
  const meals = buildDayMeals({
    weekday: 1,
    isWorkoutDay: true,
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    foods: overrides.foods ?? foods,
    eggsEnabled: false,
    excludedFoodIds: [],
  })
  return emptyDay(true, meals)
}

describe('water', () => {
  it('counts quick-adds and water inside eaten meals, each once', () => {
    const day = monday()
    assert.equal(summarizeWater(day, 3000).totalMl, 0)
    // Pre-workout has 400 ml of water; it counts only once the meal is ticked.
    day.logs.pre_workout = { status: 'done', items: null, updatedAt: 'x' }
    assert.equal(waterFromMeals(day), 400)
    day.water.push({ id: 'w1', ml: 250, at: '2026-12-21T05:00:00Z' }, { id: 'w2', ml: 500, at: '2026-12-21T08:00:00Z' })
    const w = summarizeWater(day, 3000)
    assert.deepEqual([w.loggedMl, w.fromMealsMl, w.totalMl, w.percent], [750, 400, 1150, 38])
  })

  it('a planned but un-ticked meal adds no water; a skipped one neither', () => {
    const day = monday()
    day.logs.evening_snack = { status: 'pending', items: null, updatedAt: 'x' }
    assert.equal(waterFromMeals(day), 0)
  })

  it('formats litres and millilitres', () => {
    assert.deepEqual([formatWater(250), formatWater(1000), formatWater(1250), formatWater(1500), formatWater(3000)], ['250 ml', '1 L', '1.25 L', '1.5 L', '3 L'])
  })
})

describe('PG estimates: estimated vs unknown', () => {
  it('only PG foods can be estimated', () => {
    assert.equal(isEstimablePgFood(food('pg-dal')), true)
    assert.equal(isEstimablePgFood(food('roti')), true)
    assert.equal(isEstimablePgFood(food('paneer')), false)
  })

  it('without an estimate PG dal is unknown and left out; with one it is counted and marked as your estimate', () => {
    const plain = sumItems([toLoggedFood(food('pg-dal'), 1, 'a'), toLoggedFood(food('paneer'), 100, 'b')])
    assert.deepEqual([plain.kcal, plain.proteinG, plain.unknownItems, plain.estimatedItems], [265, 18, 1, 0])

    const estimated = new Map(applyPgEstimates(FOODS, { 'pg-dal': { kcal: 150, proteinG: 7, updatedAt: 'x' } }).map((f) => [f.id, f]))
    const dal = estimated.get('pg-dal')!
    assert.equal(dal.userEstimate, true)
    const withEstimate = sumItems([toLoggedFood(dal, 1, 'a'), toLoggedFood(food('paneer'), 100, 'b')])
    assert.deepEqual([withEstimate.kcal, withEstimate.proteinG, withEstimate.unknownItems, withEstimate.estimatedItems], [415, 25, 0, 1])
    // Sabzi still has no estimate.
    assert.equal(estimated.get('pg-sabzi')!.kcal, null)
  })

  it('a half-filled estimate keeps the other value (reference or unknown)', () => {
    const [roti] = applyPgEstimates([food('roti')], { roti: { kcal: 120, proteinG: null, updatedAt: 'x' } })
    assert.deepEqual([roti!.kcal, roti!.proteinG, roti!.userEstimate], [120, 3.9, true])
  })

  it('planned totals show estimated and unknown items separately', () => {
    const estimated = new Map(applyPgEstimates(FOODS, { 'pg-dal': { kcal: 150, proteinG: 7, updatedAt: 'x' } }).map((f) => [f.id, f]))
    const s = summarizeDay(monday({ foods: estimated }))
    assert.equal(s.planned.estimatedItems, 1, 'dinner dal')
    assert.equal(s.planned.unknownItems, 2, 'lunch and dinner sabzi')
  })

  it('gap to target is never negative and null without a target', () => {
    assert.deepEqual([gapTo(120, 35), gapTo(120, 130), gapTo(null, 500)], [85, 0, null])
  })
})

describe('weight progress rounding', () => {
  const at = (kg: number) => weightProgress([{ id: 'w', date: '2026-12-21', weightKg: kg, note: '', createdAt: '', updatedAt: '' }], 71, 75).percent
  it('rounds from the displayed values (0.3 of 4 kg = 7.5% → 8%)', () => {
    assert.equal(at(71.3), 8)
    assert.equal(at(72), 25)
  })
  it('never shows 100% before the target, and always 100% at or past it', () => {
    assert.equal(at(74.9), 98)
    // 79.9 of 60 → 80 is 99.5%, which would round to 100% although 0.1 kg is left.
    const near = weightProgress([{ id: 'w', date: '2026-12-21', weightKg: 79.9, note: '', createdAt: '', updatedAt: '' }], 60, 80)
    assert.deepEqual([near.percent, near.remainingKg], [99, 0.1])
    assert.equal(at(75), 100)
    assert.equal(at(76), 100)
    assert.equal(at(70.5), 0)
  })
})

// ── Fitness ─────────────────────────────────────────────────────────────────

let n = 0
const newId = (p: string) => `${p}-${++n}`
function workout(date: string, sets: Record<string, [number | null, number | null, boolean?][]>): WorkoutSession {
  const s = createSession({ id: newId('w'), date, template: null, title: 'W', nowIso: `${date}T06:30:00Z`, nowMs: 0, newId })
  s.status = 'completed'
  s.exercises = Object.entries(sets).map(([name, rows]) => ({
    id: newId('sx'), name, kind: 'reps', targetSets: 3, repMin: 8, repMax: 12, targetDurationSec: 0, completed: true, notes: '',
    sets: rows.map(([weightKg, reps, done = true]) => ({ id: newId('set'), weightKg, reps, durationSec: null, done })),
  }))
  return s
}

describe('finishing a workout', () => {
  it('counts logged sets and spots numbers that were never ticked', () => {
    assert.deepEqual(setCounts(workout('2026-12-21', { Bench: [[40, 10], [40, null, false], [null, null, false]] })), { logged: 1, unticked: 1 })
    assert.deepEqual(setCounts(workout('2026-12-21', { Bench: [[null, null, false]] })), { logged: 0, unticked: 0 })
  })
})

describe('monthly analytics', () => {
  const schedule = createDefaultSchedule()
  const planFor = (date: string): DayFitnessPlan => planFromSchedule(schedule, new Date(`${date}T00:00:00`).getDay())

  it('previous month wraps the year', () => {
    assert.equal(previousMonth('2027-01'), '2026-12')
    assert.equal(previousMonth('2026-12'), '2026-11')
  })

  it('counts only challenge days up to today, with sets and volume', () => {
    const sessions = [workout('2026-12-21', { Bench: [[40, 10], [40, 8]] }), workout('2026-12-23', { Squat: [[60, 5]] }), workout('2027-01-04', { Bench: [[45, 8]] })]
    const dec = monthWorkoutStats({ month: '2026-12', startDate: '2026-12-20', today: '2027-01-05', planFor, sessions })
    // 20–31 Dec: gym days Mon 21, Tue 22, Thu 24, Sat 26, Mon 28, Tue 29, Thu 31 = 7.
    assert.deepEqual([dec.daysCounted, dec.planned, dec.workouts, dec.completed, dec.extra], [12, 7, 2, 2, 0])
    assert.equal(dec.setsLogged, 3)
    assert.equal(dec.volumeKg, 40 * 10 + 40 * 8 + 60 * 5)
    const jan = monthWorkoutStats({ month: '2027-01', startDate: '2026-12-20', today: '2027-01-05', planFor, sessions })
    assert.deepEqual([jan.daysCounted, jan.planned, jan.completed], [5, 3, 1])
    const nov = monthWorkoutStats({ month: '2026-11', startDate: '2026-12-20', today: '2027-01-05', planFor, sessions })
    assert.deepEqual([nov.daysCounted, nov.planned, nov.percent], [0, 0, 0])
  })

  it('uses the plan each day had (a pinned past plan wins over the current schedule)', () => {
    const pinned: Record<string, DayFitnessPlan> = { '2026-12-23': { kind: 'workout', templateId: 'upper-b', title: 'Upper B' } }
    const withPins = (date: string) => pinned[date] ?? planFor(date)
    const stats = monthWorkoutStats({ month: '2026-12', startDate: '2026-12-21', today: '2026-12-23', planFor: withPins, sessions: [] })
    assert.equal(stats.planned, 3)
  })

  it('strength progression: top set per workout, change and best per month', () => {
    const sessions = [
      workout('2026-12-21', { 'Bench press': [[40, 10], [42.5, 6]] }),
      workout('2026-12-28', { 'bench press': [[45, 6], [45, 8]] }),
      workout('2027-01-04', { 'Bench press': [[47.5, 5]], Plank: [[null, 30]] }),
    ]
    const [bench, ...rest] = strengthProgression(sessions)
    assert.equal(rest.length, 0, 'bodyweight/timed exercises left out')
    assert.deepEqual(bench!.points.map((p) => [p.weightKg, p.reps]), [[42.5, 6], [45, 8], [47.5, 5]])
    assert.equal(bench!.changeKg, 5)
    assert.deepEqual(bench!.bestByMonth, { '2026-12': 45, '2027-01': 47.5 })
  })

  it('personal-best improvements: the first log is a baseline, later beats are events', () => {
    const events = personalBestEvents([
      workout('2026-12-21', { Bench: [[40, 10]] }),
      workout('2026-12-24', { Bench: [[40, 9]] }),
      workout('2026-12-28', { Bench: [[42.5, 8]] }),
      workout('2027-01-04', { Bench: [[42.5, 12]] }),
    ])
    assert.deepEqual(
      events.map((e) => [e.date, e.metric, e.previous, e.value]),
      [['2027-01-04', 'reps', 10, 12], ['2026-12-28', 'weight', 40, 42.5]],
    )
  })
})

// ── Persistence ─────────────────────────────────────────────────────────────

function stateWith(day: DayNutrition): NutritionState {
  return { slots: createDefaultSlots(), templates: createDefaultMealTemplates(), weeklyPlan: createDefaultWeeklyPlan(), customFoods: [], days: { '2026-12-21': day }, grocery: {}, pgEstimates: {} }
}

describe('upgrading saved Stage 3 data', () => {
  it('nutrition v1 → v2 keeps meals and logs, adds empty water and notes', () => {
    const { water: _w, notes: _n, mealNotes: _m, ...v1Day } = monday()
    void [_w, _n, _m]
    v1Day.logs.breakfast = { status: 'done', items: null, updatedAt: 'x' }
    const { pgEstimates: _p, ...v1 } = stateWith(monday())
    void _p
    const old = { ...v1, days: { '2026-12-21': v1Day } }
    assert.equal(isNutritionState(old), false, 'v1 data is not taken as current')
    const upgraded = migrateNutrition(old, 1)
    assert.ok(upgraded && isNutritionState(upgraded))
    assert.equal(upgraded.days['2026-12-21']?.logs.breakfast?.status, 'done')
    assert.deepEqual(upgraded.days['2026-12-21']?.water, [])
    assert.deepEqual(upgraded.pgEstimates, {})
  })

  it('preferences v3 → v4 adds a 3 L water target and keeps everything else', () => {
    const v3 = {
      profileName: 'P', challengeStartDate: '2026-12-20', challengeLengthDays: 120, startWeightKg: 71, targetWeightKg: 75,
      calorieTarget: null, proteinTargetG: 110, timeZone: 'Asia/Kolkata', weeklyGoalMinutes: 600, weeklyTopicGoal: 4,
      eggsEnabled: true, excludedFoodIds: ['besan'], groceryIncludeOptional: false,
    }
    const v4 = migratePreferences(v3, 3)
    assert.ok(v4 && isPreferences(v4))
    assert.equal(v4.waterTargetMl, 3000)
    assert.deepEqual([v4.proteinTargetG, v4.eggsEnabled, v4.excludedFoodIds], [110, true, ['besan']])
  })
})

describe('two tabs at once (Stage 3.1 fields)', () => {
  it('water added in both tabs is all kept; an undo in one tab removes only that drink', () => {
    const base = stateWith(monday())
    base.days['2026-12-21']!.water.push({ id: 'w0', ml: 250, at: '2026-12-21T04:00:00Z' })
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.days['2026-12-21']!.water.push({ id: 'w1', ml: 500, at: '2026-12-21T05:00:00Z' })
    remote.days['2026-12-21']!.water = [{ id: 'w2', ml: 250, at: '2026-12-21T05:01:00Z' }] // w0 undone here
    const merged = mergeNutritionState(base, local, remote)
    assert.deepEqual(merged.days['2026-12-21']!.water.map((w) => w.id), ['w1', 'w2'])
  })

  it('a digestion note in one tab and an availability note plus a meal note in the other all survive', () => {
    const base = stateWith(monday())
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.days['2026-12-21']!.notes.digestion = 'Bloated after soya'
    remote.days['2026-12-21']!.notes.availability = 'No paneer at the shop'
    remote.days['2026-12-21']!.mealNotes.dinner = 'Dal was watery'
    remote.pgEstimates['pg-dal'] = { kcal: 150, proteinG: 7, updatedAt: 'x' }
    const merged = mergeNutritionState(base, local, remote)
    assert.ok(isNutritionState(merged))
    assert.deepEqual(merged.days['2026-12-21']!.notes, { digestion: 'Bloated after soya', availability: 'No paneer at the shop' })
    assert.equal(merged.days['2026-12-21']!.mealNotes.dinner, 'Dal was watery')
    assert.equal(merged.pgEstimates['pg-dal']?.kcal, 150)
  })
})
