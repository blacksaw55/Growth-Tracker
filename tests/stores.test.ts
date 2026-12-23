/**
 * Store-level checks with the real Pinia stores, an in-memory localStorage
 * and a mocked clock: single source of truth between the dashboard and the
 * Fitness & Diet page, date rollover, recovery days and persistence across a
 * "refresh" (a new Pinia instance reading the same storage).
 */
import assert from 'node:assert/strict'
import { after, before, describe, it, mock } from 'node:test'

// ── Browser shims (before any store is imported) ─────────────────────────────
const memory = new Map<string, string>()
const localStorageShim = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size
  },
}
Object.assign(globalThis, {
  window: { localStorage: localStorageShim, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) },
  localStorage: localStorageShim,
  document: { addEventListener() {}, visibilityState: 'visible', createElement: () => ({}) },
})

// Monday 21 Dec 2026, 08:30 in Asia/Kolkata.
mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: new Date('2026-12-21T03:00:00Z') })

const { createPinia, setActivePinia } = await import('pinia')
const { todayISO } = await import('@/composables/useNow')
const { usePreferencesStore } = await import('@/stores/preferences')
const { useLearningStore } = await import('@/stores/learning')
const { useFitnessStore } = await import('@/stores/fitness')
const { useNutritionStore } = await import('@/stores/nutrition')
const { useWeightStore } = await import('@/stores/weight')
const { useDashboardStore } = await import('@/stores/dashboard')
const { setCounts } = await import('@/services/fitness')

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

/** Like AppLayout: preferences, then learning/fitness/weight, then nutrition/dashboard. */
async function boot() {
  setActivePinia(createPinia())
  const stores = {
    preferences: usePreferencesStore(),
    learning: useLearningStore(),
    fitness: useFitnessStore(),
    nutrition: useNutritionStore(),
    weight: useWeightStore(),
    dashboard: useDashboardStore(),
  }
  await stores.preferences.init()
  await Promise.all([stores.learning.init(), stores.fitness.init(), stores.weight.init()])
  await Promise.all([stores.nutrition.init(), stores.dashboard.init()])
  await flush()
  return stores
}

/** Lets debounced autosaves run. */
async function save() {
  mock.timers.tick(1000)
  await flush()
  await flush()
}

async function advanceDays(days: number) {
  mock.timers.tick(days * 24 * 60 * 60 * 1000)
  await flush()
  await flush()
}

let s: Awaited<ReturnType<typeof boot>>

describe('stores working together', () => {
  before(async () => {
    s = await boot()
  })
  after(() => mock.timers.reset())

  it('starts on Monday with Upper Body A, 120 g protein and no calorie target', () => {
    assert.equal(todayISO.value, '2026-12-21')
    assert.equal(s.fitness.todayPlan.title, 'Upper Body A')
    assert.equal(s.preferences.nutritionGoal.proteinTargetG, 120)
    assert.equal(s.preferences.nutritionGoal.calorieTarget, null)
    assert.ok(s.dashboard.schedule.some((i) => i.id === 'gym'))
    assert.ok(s.nutrition.todayMeals.some((m) => m.slotId === 'pre_workout'))
  })

  it('a meal ticked on the dashboard is ticked on the nutrition page, and back', () => {
    assert.ok(s.dashboard.setScheduleItemCompleted('meal-breakfast', true).ok)
    assert.equal(s.nutrition.todayMeals.find((m) => m.slotId === 'breakfast')?.status, 'done')
    assert.ok(s.nutrition.setMealCompleted('lunch', true).ok)
    assert.equal(s.dashboard.schedule.find((i) => i.id === 'meal-lunch')?.completed, true)
    assert.equal(s.nutrition.todaySummary?.requiredDone, 2)
    assert.ok((s.nutrition.todaySummary?.consumed.proteinG ?? 0) > 0)
  })

  it('a finished workout ticks the dashboard gym item and counts towards 4 weekly workouts', () => {
    assert.ok(s.fitness.startWorkout().ok)
    const session = s.fitness.activeSession!
    const ex = session.exercises[0]!
    assert.ok(s.fitness.updateSet(session.id, ex.id, ex.sets[0]!.id, { weightKg: 40, reps: 10, done: true }).ok)
    assert.equal(s.fitness.updateSet(session.id, ex.id, ex.sets[0]!.id, { weightKg: -5 }).ok, false, 'invalid weight rejected')
    s.fitness.pauseWorkout(session.id)
    mock.timers.tick(10 * 60 * 1000)
    s.fitness.resumeWorkout(session.id)
    mock.timers.tick(45 * 60 * 1000)
    assert.ok(s.fitness.finishWorkout(session.id).ok)
    assert.equal(Math.round(s.fitness.history[0]!.activeMs / 60000), 45, 'paused time excluded')
    assert.equal(s.dashboard.schedule.find((i) => i.id === 'gym')?.completed, true)
    assert.deepEqual([s.dashboard.weeklySummary.workouts, s.dashboard.weeklySummary.workoutsPlanned], [1, 4])
  })

  it('the latest weigh-in is the dashboard weight', () => {
    assert.equal(s.dashboard.weightStatus.hasEntries, false)
    assert.ok(s.weight.addEntry('2026-12-21', 71.4).ok)
    assert.equal(s.weight.addEntry('2026-12-21', 71.5).ok, false, 'one weigh-in per date')
    assert.equal(s.weight.addEntry('2026-12-22', 71.5).ok, false, 'no future dates')
    assert.equal(s.dashboard.weightStatus.displayKg, 71.4)
  })

  it('rolls over at midnight: a new day starts fresh and yesterday is kept', async () => {
    await advanceDays(1)
    assert.equal(todayISO.value, '2026-12-22')
    assert.equal(s.fitness.todayPlan.title, 'Lower Body A')
    assert.equal(s.dashboard.schedule.find((i) => i.id === 'gym')?.completed, false)
    assert.equal(s.nutrition.todaySummary?.requiredDone, 0)
    assert.equal(s.nutrition.dayFor('2026-12-21')?.logs.breakfast?.status, 'done', 'yesterday unchanged')
    assert.equal(s.fitness.history[0]?.date, '2026-12-21')
  })

  it('Wednesday is a recovery day: no gym, an optional morning snack, consistency unaffected', async () => {
    await advanceDays(1)
    assert.equal(s.fitness.todayPlan.kind, 'recovery')
    assert.ok(!s.dashboard.schedule.some((i) => i.id === 'gym'))
    assert.ok(s.dashboard.schedule.some((i) => i.id === 'recovery'))
    const morning = s.nutrition.todayMeals.find((m) => m.slotId === 'morning_snack')
    assert.equal(morning?.optional, true)
    assert.ok(!s.nutrition.todayMeals.some((m) => m.slotId === 'pre_workout'))
    assert.ok(s.dashboard.setScheduleItemCompleted('recovery', true).ok)
    assert.equal(s.fitness.isRecoveryDone('2026-12-23'), true)
    assert.equal(s.fitness.weekAttendance.planned, 4, 'recovery days are not planned workouts')
  })

  it('skipping an optional meal never lowers completion; required meals cannot be skipped', () => {
    for (const m of s.nutrition.todayMeals) if (!m.optional) s.nutrition.setMealCompleted(m.slotId, true)
    assert.equal(s.nutrition.todaySummary?.completionPercent, 100)
    assert.ok(s.nutrition.setMealStatus('night_snack', 'skipped').ok)
    assert.equal(s.nutrition.todaySummary?.completionPercent, 100)
    assert.equal(s.nutrition.setMealStatus('lunch', 'skipped').ok, false)
  })

  it('changing a template does not rewrite history or ticked meals', () => {
    const breakfastToday = s.nutrition.todayMeals.find((m) => m.slotId === 'breakfast')!
    const template = s.nutrition.templates.find((t) => t.id === breakfastToday.templateId)!
    assert.ok(s.nutrition.saveTemplate({ id: template.id, slotId: 'breakfast', name: 'Changed', items: [{ foodId: 'paneer', quantity: 200 }], prep: '' }).ok)
    assert.notEqual(s.nutrition.todayMeals.find((m) => m.slotId === 'breakfast')?.name, 'Changed', 'ticked today is kept')
    assert.notEqual(s.nutrition.dayFor('2026-12-21')?.meals.find((m) => m.slotId === 'breakfast')?.name, 'Changed', 'past day kept')
  })

  it('an unfinished workout and all data survive a refresh', async () => {
    assert.ok(s.fitness.startWorkout('upper-b').ok, 'extra workout on a recovery day')
    assert.equal(s.fitness.startWorkout().ok, false, 'only one workout at a time')
    await save()
    for (const key of ['preferences', 'fitness', 'nutrition', 'weight']) assert.ok(memory.has(`my-growth-tracker:${key}`), key)

    const fresh = await boot()
    assert.equal(fresh.fitness.activeSession?.title, 'Upper Body B')
    assert.equal(fresh.fitness.history.length, 1)
    assert.equal(fresh.nutrition.dayFor('2026-12-21')?.logs.breakfast?.status, 'done')
    assert.equal(fresh.nutrition.todayMeals.find((m) => m.slotId === 'night_snack')?.status, 'skipped')
    assert.equal(fresh.weight.latest?.weightKg, 71.4)
    assert.equal(fresh.fitness.isRecoveryDone('2026-12-23'), true)
    s = fresh
  })

  // ── Stage 3.1 (still Wednesday 23 Dec, Upper Body B in progress) ──────────

  it('finishing with zero logged sets is still possible (the UI asks first), and counts as attended', () => {
    const session = s.fitness.activeSession!
    assert.deepEqual(setCounts(session), { logged: 0, unticked: 0 })
    assert.ok(s.fitness.finishWorkout(session.id).ok)
    assert.equal(s.fitness.history.length, 2)
  })

  it('editing the schedule never recalculates past days', () => {
    assert.equal(s.fitness.planFor('2026-12-21').title, 'Upper Body A')
    const before = { ...s.fitness.weekAttendance }
    // Monday (past) becomes a rest day in the schedule: last Monday is still a gym day.
    assert.ok(s.fitness.setScheduleDay(1, { kind: 'rest', templateId: null, title: 'Rest' }).ok)
    assert.equal(s.fitness.planFor('2026-12-21').kind, 'workout')
    assert.equal(s.fitness.planFor('2026-12-28').kind, 'rest', 'next Monday follows the new schedule')
    assert.deepEqual({ ...s.fitness.weekAttendance }, before)
    // Thursday (future this week) becomes rest: one fewer planned this week.
    assert.ok(s.fitness.setScheduleDay(4, { kind: 'rest', templateId: null, title: 'Rest' }).ok)
    assert.equal(s.fitness.weekAttendance.planned, before.planned - 1)
    // Back to the defaults for the rest of the test.
    s.fitness.setScheduleDay(1, { kind: 'workout', templateId: 'upper-a', title: '' })
    s.fitness.setScheduleDay(4, { kind: 'workout', templateId: 'upper-b', title: '' })
    assert.equal(s.fitness.planFor('2026-12-22').title, 'Lower Body A')
  })

  it('monthly analytics use the plan each day had', () => {
    // 21–23 Dec: Mon + Tue planned; Monday's workout and Wednesday's extra one.
    assert.deepEqual([s.fitness.thisMonth.planned, s.fitness.thisMonth.workouts, s.fitness.thisMonth.setsLogged], [2, 2, 1])
    assert.equal(s.fitness.lastMonth.daysCounted, 0, 'before the challenge')
  })

  it('water: quick-add, undo, correct, and water is not accepted as extra food', () => {
    assert.equal(s.preferences.nutritionGoal.waterTargetMl, 3000)
    assert.ok(s.nutrition.addWater(250).ok)
    assert.ok(s.nutrition.addWater(500).ok)
    s.nutrition.undoLastWater()
    assert.equal(s.nutrition.waterToday.loggedMl, 250)
    const id = s.nutrition.today!.water[0]!.id
    assert.ok(s.nutrition.updateWater(id, 300).ok)
    assert.equal(s.nutrition.updateWater(id, 0).ok, false)
    assert.equal(s.nutrition.addWater(5000).ok, false)
    assert.equal(s.nutrition.addExtra('water', 250).ok, false)
    assert.equal(s.nutrition.waterToday.loggedMl, 300)
    assert.equal(s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 100 }).ok, false)
    assert.ok(s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 3500 }).ok)
    assert.equal(s.nutrition.waterToday.targetMl, 3500)
  })

  it('notes are kept by date; recent days can still get notes, old ones cannot', () => {
    assert.ok(s.nutrition.setDayNote('2026-12-23', 'digestion', 'Fine, a bit bloated after sattu').ok)
    assert.ok(s.nutrition.setMealNote('2026-12-23', 'dinner', 'Dal was watery').ok)
    assert.ok(s.nutrition.setDayNote('2026-12-21', 'availability', 'No paneer at the shop').ok)
    assert.equal(s.nutrition.setDayNote('2026-11-01', 'digestion', 'x').ok, false)
    assert.deepEqual(s.nutrition.notesHistory.map((d) => d.date), ['2026-12-23', '2026-12-21'])
    assert.equal(s.nutrition.notesHistory[0]?.meals[0]?.note, 'Dal was watery')
  })

  it('a PG estimate updates today (even a ticked dinner) but not earlier days', () => {
    assert.ok(s.nutrition.setMealCompleted('dinner', true).ok)
    const before = s.nutrition.todaySummary!.consumed
    assert.ok(before.unknownItems > 0)
    assert.ok(s.nutrition.setPgEstimate('pg-dal', { kcal: 150, proteinG: 7 }).ok)
    const after = s.nutrition.todaySummary!.consumed
    assert.equal(after.estimatedItems, before.estimatedItems + 1)
    assert.equal(after.unknownItems, before.unknownItems - 1)
    assert.equal(Math.round(after.proteinG - before.proteinG), 7)
    const mondayDal = s.nutrition.dayFor('2026-12-21')!.meals.find((m) => m.slotId === 'dinner')!.items.find((i) => i.foodId === 'pg-dal')!
    assert.equal(mondayDal.kcal, null, 'Monday keeps what was logged')
    assert.equal(s.nutrition.setPgEstimate('paneer', { kcal: 1, proteinG: 1 }).ok, false)
  })

  it('weight progress rounds correctly on the dashboard (71.4 of 71 → 75 = 10%)', () => {
    assert.equal(s.dashboard.weightStatus.percent, 10)
  })

  it('Stage 3.1 data survives a refresh', async () => {
    await save()
    const fresh = await boot()
    assert.equal(fresh.nutrition.waterToday.loggedMl, 300)
    assert.equal(fresh.preferences.nutritionGoal.waterTargetMl, 3500)
    assert.equal(fresh.nutrition.dayFor('2026-12-21')?.notes.availability, 'No paneer at the shop')
    assert.equal(fresh.nutrition.today?.mealNotes.dinner, 'Dal was watery')
    assert.equal(fresh.nutrition.pgFoods.find((f) => f.reference.id === 'pg-dal')?.estimate?.kcal, 150)
    assert.equal(fresh.fitness.planFor('2026-12-21').title, 'Upper Body A')
    assert.equal(fresh.fitness.history.length, 2)
    s = fresh
  })

  it('days the app was never opened also keep their plan when the schedule changes', () => {
    // Move the start back a week: 14–20 Dec were never opened, so they have no pinned plan.
    assert.ok(s.preferences.setChallengeSettings({ ...s.preferences.challengeSettings, challengeStartDate: '2026-12-14' }, 7 * 24 * 60).ok)
    assert.equal(s.fitness.planFor('2026-12-14').title, 'Upper Body A')
    const before = s.fitness.challengeAttendance.planned
    assert.ok(s.fitness.setScheduleDay(1, { kind: 'rest', templateId: null, title: 'Rest' }).ok)
    assert.equal(s.fitness.planFor('2026-12-14').kind, 'workout', 'an unopened past Monday keeps its gym day')
    assert.equal(s.fitness.challengeAttendance.planned, before, 'past expectations unchanged')
    assert.equal(s.fitness.planFor('2026-12-28').kind, 'rest')
  })
})
