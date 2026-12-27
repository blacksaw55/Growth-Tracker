/** Uses the real stores the way a person would, so that every synced table gets rows. */
import assert from 'node:assert/strict'
import type { setupStores } from './storeHarness'

type Harness = Awaited<ReturnType<typeof setupStores>>

/** Expects the clock at Monday 2026-12-21 (a gym day in the default plan). */
export async function useRealistically(h: Harness, s: Awaited<ReturnType<Harness['boot']>>): Promise<void> {
  const [topic, second, third] = s.learning.topics
  s.learning.setTopicCompleted(topic!.id, true)
  assert.ok(s.learning.logStudyTime(second!.id, 45, '2026-12-21').ok)
  assert.ok(s.learning.addTopic({ month: 1, week: 1, title: 'My custom topic', description: '', estimatedMinutes: 30, priority: 'medium', guide: { objectives: ['Learn it'], concepts: [], resources: [], exercises: [], interviewQuestions: [], outcome: '', completionCriteria: ['Done'] } } as never).ok)
  assert.ok(s.learning.postponeTopic(third!.id, '2026-12-28').ok)
  s.learning.skipDay('2026-12-22')
  assert.ok(s.learning.startTimer(second!.id).ok)
  assert.ok(s.learning.saveSchedule(s.learning.schedule.filter((slot) => slot.weekday !== 1)).ok)
  assert.ok(s.fitness.startWorkout().ok)
  const session = s.fitness.activeSession!
  s.fitness.updateSet(session.id, session.exercises[0]!.id, session.exercises[0]!.sets[0]!.id, { weightKg: 40, reps: 10, done: true })
  s.fitness.finishWorkout(session.id)
  s.fitness.setRecoveryDone('2026-12-21', true)
  assert.ok(s.nutrition.addCustomFood({ name: 'Test laddu', unit: 'g', kcal: 400, proteinG: 10, state: 'ready' }).ok)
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
  assert.ok(s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 3500 }).ok)
  await h.save()
  await h.save()
}
