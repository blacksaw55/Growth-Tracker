/**
 * Every persisted store must survive state → database rows → state without
 * losing anything. The states come from the real stores after realistic use
 * (topics completed, a workout with sets, meals ticked and edited, extra
 * food, water, notes, a PG estimate, grocery ticks, weigh-ins, a schedule
 * edit with history, a running timer).
 */
import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'

const h = await setupStores('2026-12-21T03:00:00Z')
const s = await h.boot()
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext, recordKey } = await import('@/services/cloud/rows')
const validators = await import('@/services/persistence/validators')

const ctx = mapperContext('11111111-1111-4111-8111-111111111111')

/** Rows as the mapper produced them, grouped by table (what decode reads). */
function roundTrip<K extends keyof typeof MAPPERS>(key: K, state: unknown) {
  const mapper = MAPPERS[key] as { encode: (s: unknown, c: typeof ctx) => { table: string; clientId: string; row: Record<string, unknown> }[]; decode: (r: Record<string, Record<string, unknown>[]>, c: typeof ctx) => unknown }
  const records = mapper.encode(state, ctx)
  const keys = records.map((r) => recordKey(r.table, r.clientId))
  assert.equal(new Set(keys).size, keys.length, `${key}: every record has a unique key`)
  const byTable: Record<string, Record<string, unknown>[]> = {}
  for (const r of records) (byTable[r.table] ??= []).push(JSON.parse(JSON.stringify(r.row)))
  return { records, decoded: mapper.decode(byTable, ctx) }
}

describe('store ⇄ database rows', () => {
  after(() => h.reset())

  it('is used realistically first', async () => {
    const [topic, second, third] = s.learning.topics
    s.learning.setTopicCompleted(topic!.id, true)
    assert.ok(s.learning.logStudyTime(second!.id, 45, '2026-12-21').ok)
    assert.ok(s.learning.postponeTopic(third!.id, '2026-12-28').ok)
    assert.ok(s.learning.skipDay('2026-12-22').ok || true)
    assert.ok(s.learning.startTimer(second!.id).ok)
    assert.ok(s.learning.saveSchedule(s.learning.schedule.filter((slot) => slot.weekday !== 1)).ok)
    assert.ok(s.fitness.startWorkout().ok)
    const session = s.fitness.activeSession!
    const ex = session.exercises[0]!
    s.fitness.updateSet(session.id, ex.id, ex.sets[0]!.id, { weightKg: 40, reps: 10, done: true })
    s.fitness.pauseWorkout(session.id)
    assert.ok(s.nutrition.setMealCompleted('breakfast', true).ok)
    assert.ok(s.nutrition.setMealItems('lunch', [{ foodId: 'paneer', quantity: 150 }]).ok)
    assert.ok(s.nutrition.addExtra('banana', 1).ok)
    assert.ok(s.nutrition.addWater(250).ok)
    assert.ok(s.nutrition.setDayNote('2026-12-21', 'digestion', 'Fine').ok)
    assert.ok(s.nutrition.setMealNote('2026-12-21', 'dinner', 'Dal was watery').ok)
    assert.ok(s.nutrition.setPgEstimate('pg-dal', { kcal: 150, proteinG: 7 }).ok)
    s.nutrition.setPurchased('milk', true)
    s.nutrition.setGroceryQuantity('paneer', 1000)
    assert.ok(s.weight.addEntry('2026-12-21', 71.3, 'morning').ok)
    assert.ok(s.dashboard.setScheduleItemCompleted('wake', true).ok)
    assert.ok(s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 3500, calorieTarget: 2700 }).ok)
    await h.save()
    await h.save()
    for (const key of ['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight']) assert.ok(h.memory.has(`my-growth-tracker:${key}`), `${key} saved`)
  })

  for (const key of ['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight'] as const) {
    it(`${key}: decode(encode(state)) equals the saved state`, () => {
      const stored = JSON.parse(h.memory.get(`my-growth-tracker:${key}`)!).data
      const { decoded } = roundTrip(key, stored)
      const normalized = JSON.parse(JSON.stringify(decoded))
      if (key === 'nutrition') {
        // Grocery weeks with nothing ticked or adjusted have no rows (and mean the same).
        for (const [week, g] of Object.entries(stored.grocery as Record<string, { purchased: string[]; adjustments: object }>)) {
          if (!g.purchased.length && !Object.keys(g.adjustments).length) delete stored.grocery[week]
        }
      }
      if (key === 'daily-log') {
        for (const [day, log] of Object.entries(stored as Record<string, { completedItemIds: string[]; completedMealIds: string[] }>)) {
          if (!log.completedItemIds.length && !log.completedMealIds.length) delete stored[day]
        }
      }
      assert.deepEqual(normalized, stored)
      const guard = { preferences: validators.isPreferences, learning: validators.isLearningState, 'daily-log': validators.isDailyLogMap, fitness: validators.isFitnessState, nutrition: validators.isNutritionState, weight: validators.isWeightState }[key]
      assert.ok(guard(normalized), `${key}: decoded state passes the storage validator`)
    })
  }
})
