import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDefaultMealTemplates, createDefaultSlots, createDefaultWeeklyPlan } from '@/data/mealPlan'
import { buildDailySchedule } from '@/data/dailyRoutine'
import { createDefaultSchedule, createDefaultTemplates } from '@/data/workoutPlan'
import { FOODS } from '@/data/foods'
import { mergeFitnessState, mergeNutritionState } from '@/services/persistence/merge'
import { migratePreferences } from '@/services/persistence/migrations'
import { isFitnessState, isNutritionState, isPreferences } from '@/services/persistence/validators'
import { buildDayMeals, emptyDay, toLoggedFood } from '@/services/nutrition'
import { createSession } from '@/services/fitness'
import type { FitnessState } from '@/types/fitness'
import type { NutritionState } from '@/types/nutrition'
import { parseISODate } from '@/utils/date'

const v2 = {
  profileName: 'Parakh',
  challengeStartDate: '2026-12-20',
  challengeLengthDays: 120,
  startWeightKg: 71,
  currentWeightKg: 71,
  targetWeightKg: 75,
  calorieTarget: 2800,
  proteinTargetG: 115,
  workoutDays: [1, 2, 4, 6],
  timeZone: 'Asia/Kolkata',
  weeklyGoalMinutes: 600,
  weeklyTopicGoal: 4,
}

describe('preferences upgrade (v2 → v3)', () => {
  it('clears the old built-in calorie default and moves protein to 120 g', () => {
    const v3 = migratePreferences(v2, 2)
    assert.ok(v3 && isPreferences(v3))
    assert.equal(v3.calorieTarget, null)
    assert.equal(v3.proteinTargetG, 120)
    assert.equal(v3.eggsEnabled, false)
    assert.ok(!('workoutDays' in v3) && !('currentWeightKg' in v3))
    assert.equal(v3.challengeStartDate, '2026-12-20', 'challenge settings kept')
  })

  it('keeps targets you set yourself', () => {
    const v3 = migratePreferences({ ...v2, calorieTarget: 3000, proteinTargetG: 110 }, 2)
    assert.equal(v3?.calorieTarget, 3000)
    assert.equal(v3?.proteinTargetG, 110)
  })

  it('also upgrades Stage 2 (v1) data', () => {
    const { timeZone: _t, weeklyGoalMinutes: _g, weeklyTopicGoal: _w, ...v1 } = v2
    void [_t, _g, _w]
    assert.ok(isPreferences(migratePreferences(v1, 1)))
  })
})

const foods = new Map(FOODS.map((f) => [f.id, f]))

function nutritionState(): NutritionState {
  const meals = buildDayMeals({
    weekday: 1,
    isWorkoutDay: true,
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    foods,
    eggsEnabled: false,
    excludedFoodIds: [],
  })
  return {
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    customFoods: [],
    days: { '2026-12-21': emptyDay(true, meals) },
    grocery: {},
    pgEstimates: {},
  }
}

describe('two tabs at once', () => {
  it('a meal ticked in one tab and extra food added in the other both survive', () => {
    const base = nutritionState()
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.days['2026-12-21']!.logs.breakfast = { status: 'done', items: null, updatedAt: 'a' }
    remote.days['2026-12-21']!.extras.push(toLoggedFood(foods.get('banana')!, 1, 'extra-1'))
    remote.grocery['2026-12-21'] = { purchased: ['milk'], adjustments: {} }
    const merged = mergeNutritionState(base, local, remote)
    assert.ok(isNutritionState(merged))
    assert.equal(merged.days['2026-12-21']?.logs.breakfast?.status, 'done')
    assert.equal(merged.days['2026-12-21']?.extras.length, 1)
    assert.deepEqual(merged.grocery['2026-12-21']?.purchased, ['milk'])
  })

  it('a set logged in one tab and workout notes in the other both survive', () => {
    let n = 0
    const newId = (p: string) => `${p}-${++n}`
    const session = createSession({ id: 'w1', date: '2026-12-21', template: createDefaultTemplates()[0]!, title: 'Upper A', nowIso: 't', nowMs: 0, newId })
    const base: FitnessState = { templates: createDefaultTemplates(), schedule: createDefaultSchedule(), sessions: [session], dayPlans: {}, recoveryDone: [] }
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.sessions[0]!.exercises[0]!.sets[0] = { ...local.sessions[0]!.exercises[0]!.sets[0]!, weightKg: 40, reps: 10, done: true }
    remote.sessions[0]!.notes = 'Felt strong'
    remote.recoveryDone = ['2026-12-23']
    const merged = mergeFitnessState(base, local, remote)
    assert.ok(isFitnessState(merged))
    assert.equal(merged.sessions[0]?.exercises[0]?.sets[0]?.weightKg, 40)
    assert.equal(merged.sessions[0]?.notes, 'Felt strong')
    assert.deepEqual(merged.recoveryDone, ['2026-12-23'])
  })
})

describe('daily schedule', () => {
  const meals = [{ slotId: 'night_snack' as const, label: 'Night snack', time: '21:45', name: 'Milk', optional: true }]

  it('gym days show the gym (linked to the workout); recovery days show recovery, no gym', () => {
    const monday = buildDailySchedule(parseISODate('2026-12-21'), { fitness: { kind: 'workout', templateId: 'upper-a', title: 'Upper Body A' }, meals, studySlots: [] })
    const gym = monday.find((i) => i.id === 'gym')
    assert.deepEqual(gym?.link, { kind: 'workout' })
    assert.equal(gym?.until, '08:15')
    const wednesday = buildDailySchedule(parseISODate('2026-12-23'), { fitness: { kind: 'recovery', templateId: null, title: 'Recovery & walking' }, meals, studySlots: [] })
    assert.ok(!wednesday.some((i) => i.id === 'gym'))
    assert.deepEqual(wednesday.find((i) => i.id === 'recovery')?.link, { kind: 'recovery' })
    assert.equal(wednesday.find((i) => i.id === 'work')?.title, 'Work from home')
  })

  it('weekends have no office; Sunday rest has no fitness item; optional meals are flagged', () => {
    const sunday = buildDailySchedule(parseISODate('2026-12-27'), { fitness: { kind: 'rest', templateId: null, title: 'Rest' }, meals, studySlots: [] })
    assert.ok(!sunday.some((i) => i.category === 'work' || i.category === 'fitness'))
    assert.equal(sunday.find((i) => i.id === 'meal-night_snack')?.optional, true)
  })
})
