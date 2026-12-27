/**
 * LIVE, feature by feature: every action is performed with the real stores,
 * saved from one session of test account A and must arrive, identical, in a
 * second session. The sender alternates, so both directions are covered.
 * Needs only account A, and only runs when it is empty.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ActionResult } from '@/types/common'
import { setupStores } from '../support/storeHarness'

const env: Record<string, string | undefined> = {}
for (const file of ['.env.local', '.env.test.local']) {
  if (!existsSync(file)) continue
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) env[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '')
  }
}
Object.assign(env, process.env)
const ready = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD'].every((k) => env[k])

const DAY = '2026-12-21'
const h = await setupStores(`${DAY}T03:00:00Z`)
const s = await h.boot()
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext, SYNC_TABLES } = await import('@/services/cloud/rows')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { collectTrackerData } = await import('@/services/cloud/exportData')
const { createSupabaseTransport } = await import('@/services/cloud/supabaseTransport')
const { createCloudSync } = await import('@/services/cloud/engine')

type Data = ReturnType<typeof collectTrackerData>
type Key = keyof typeof MAPPERS
const KEYS = Object.keys(MAPPERS) as Key[]
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
/** Grocery weeks and day logs with nothing in them have no rows, and mean the same. */
function snapshot(): Data {
  const d = clone(collectTrackerData(s))
  for (const [week, g] of Object.entries(d.nutrition.grocery)) if (!g.purchased.length && !Object.keys(g.adjustments).length) delete d.nutrition.grocery[week]
  for (const [day, log] of Object.entries(d['daily-log'])) if (!log.completedItemIds.length && !log.completedMealIds.length) delete d['daily-log'][day]
  return d
}

// Perform every action first (mocked clock), keeping the state after each one.
const steps: { name: string; state: Data }[] = []
const initial = snapshot()
async function step(name: string, ...actions: (() => ActionResult | void)[]) {
  for (const action of actions) {
    const result = action()
    if (result) assert.ok(result.ok, `${name}: ${JSON.stringify(result)}`)
  }
  await h.save()
  const state = snapshot()
  assert.notDeepEqual(state, steps.at(-1)?.state ?? initial, `${name}: changed something`)
  steps.push({ name, state })
}
const topics = s.learning.topics.map((t) => t.id)
await step('1 dashboard checklist', () => s.dashboard.setScheduleItemCompleted('wake', true))
await step('1 dashboard checklist: undo', () => s.dashboard.setScheduleItemCompleted('wake', false))
await step('2 topic completion and notes', () => s.learning.setTopicCompleted(topics[0]!, true), () => s.learning.setTopicNotes(topics[1]!, 'Closures'))
await step('3 custom topic with a study guide', () => s.learning.addTopic({ month: 1, week: 1, title: 'My custom topic', description: '', estimatedMinutes: 30, priority: 'medium', guide: { objectives: ['Learn it'], concepts: [], resources: [], exercises: [], interviewQuestions: [], outcome: '', completionCriteria: ['Done'] } } as never))
await step('4 study timer: start', () => s.learning.startTimer(topics[1]!))
await step('4 study timer: pause', () => s.learning.pauseTimer())
await step('4 study timer: resume', () => s.learning.resumeTimer())
await step('5 + 6 study schedule change keeps the old schedule for past days', () => s.learning.saveSchedule(s.learning.schedule.filter((slot) => slot.weekday !== 1)))
await step('7 workout: start', () => s.fitness.startWorkout())
const session = s.fitness.activeSession!
await step('8 workout sets', () => s.fitness.updateSet(session.id, session.exercises[0]!.id, session.exercises[0]!.sets[0]!.id, { weightKg: 42.5, reps: 8, done: true }))
await step('7 workout: finish', () => s.fitness.finishWorkout(session.id))
await step('9 recovery day', () => s.fitness.setRecoveryDone(DAY, true))
await step('10 meal completion', () => s.nutrition.setMealCompleted('breakfast', true))
await step('11 nutrition: what was really eaten, and an extra food', () => s.nutrition.setMealItems('lunch', [{ foodId: 'paneer', quantity: 150 }]), () => s.nutrition.addExtra('banana', 1))
await step('12 water', () => s.nutrition.addWater(500), () => s.nutrition.addWater(250))
await step('12 water: undo', () => s.nutrition.undoLastWater())
await step('13 digestion and availability notes', () => s.nutrition.setDayNote(DAY, 'digestion', 'Fine'), () => s.nutrition.setDayNote(DAY, 'availability', 'No curd'))
await step('14 PG food estimate', () => s.nutrition.setPgEstimate('pg-dal', { kcal: 150, proteinG: 7 }))
await step('15 grocery', () => s.nutrition.setPurchased('milk', true), () => s.nutrition.setGroceryQuantity('paneer', 1000))
await step('16 weight', () => s.weight.addEntry(DAY, 71.2))
await step('16 weight: correction', () => s.weight.updateEntry(s.weight.latest!.id, DAY, 71.4, 'corrected'))
await step('17 settings', () => s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 3500 }), () => s.preferences.setProfileName('Live test'))
// Stage 5.2
await step('18 personal goal and its progress', () => void assert.ok(s.journey.saveGoal({ area: 'personal', kind: 'increase', measure: 'manual', ref: '', title: 'Read books', description: '', unit: 'books', startValue: 0, startIsManual: true, startDate: DAY, priority: 'high', notes: 'private', target: 5, targetMax: null, deadline: null }).ok), () => void assert.ok(s.journey.logGoalProgress(s.journey.goals[0]!.id, DAY, 2).ok))
await step('19 body measurement', () => void assert.ok(s.journey.saveMeasurement({ date: DAY, time: '06:30', unit: 'cm', values: { chest: 95.5, waist: 80 }, conditions: 'Morning', notes: '' }).ok))
await step('20 weekly reflection', () => void assert.ok(s.journey.saveReflection(DAY, { wentWell: 'Kept going' }, { focus: 4 }).ok))
await step('21 milestone review draft', () => void s.journey.saveReviewDraft('day-1', 'milestone', 1, { notes: 'The start' }))
const bests = clone(s.fitness.bests)
const { personalBests } = await import('@/services/fitness')
h.reset()
for (const name of ['window', 'document', 'localStorage']) Reflect.deleteProperty(globalThis, name)

describe('LIVE features between two sessions', { skip: ready ? false : 'not configured — set up .env.local and .env.test.local' }, () => {
  const newClient = () => createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  let clients: [SupabaseClient, SupabaseClient]
  let userId = ''
  let profile: Record<string, unknown> | null = null
  let devices: ReturnType<typeof device>[]

  function device(client: SupabaseClient) {
    const state = {} as Record<Key, unknown>
    const engines = new Map(KEYS.map((key) => {
      let cached: unknown = null
      let queued: unknown = null
      return [key, createCloudSync({
        store: key, mapper: MAPPERS[key] as never, ctx: mapperContext(userId), transport: createSupabaseTransport(client),
        cache: { load: () => cached as never, save: (v) => void (cached = clone(v)), loadPending: () => queued as never, savePending: (v) => void (queued = clone(v)), clear: () => void ((cached = null), (queued = null)) },
        getState: () => state[key] as never,
        applyState: (next) => void (state[key] = clone(next)),
        debounceMs: 0,
      })] as const
    }))
    return { state, engines }
  }

  before(async () => {
    clients = [newClient(), newClient()]
    for (const c of clients) {
      const { data, error } = await c.auth.signInWithPassword({ email: env.TEST_USER_A_EMAIL!, password: env.TEST_USER_A_PASSWORD! })
      assert.ifError(error)
      userId = data.user!.id
    }
    const { data, error } = await clients[0].rpc('sync_pull', { p_since: null, p_tables: null })
    assert.ifError(error)
    const tables = (data as { tables: Record<string, Record<string, unknown>[]> }).tables
    assert.deepEqual(Object.keys(tables).filter((t) => t !== 'profiles' && tables[t]!.length), [], 'test account A already has data; use an empty test account')
    profile = tables.profiles![0]!
    await writeIntoAccount(createSupabaseTransport(clients[0]), userId, initial, { includeProfile: true, source: 'defaults' })
    devices = clients.map(device)
    for (const d of devices) await Promise.all([...d.engines.values()].map((e) => e.start(false)))
  })

  steps.forEach(({ name, state }, i) => {
    it(name, async () => {
      const [sender, receiver] = i % 2 ? [devices[1]!, devices[0]!] : [devices[0]!, devices[1]!]
      const changed = KEYS.filter((key) => JSON.stringify(state[key]) !== JSON.stringify((steps[i - 1]?.state ?? initial)[key]))
      await Promise.all(changed.map(async (key) => {
        sender.state[key] = clone(state[key])
        await sender.engines.get(key)!.sync()
        assert.deepEqual([sender.engines.get(key)!.status().status, sender.engines.get(key)!.status().pendingChanges], ['idle', 0], key)
        await receiver.engines.get(key)!.pull()
      }))
      for (const key of KEYS) assert.deepEqual(receiver.state[key], state[key], key)
    })
  })

  it('personal bests are the same on the other session', () => {
    for (const d of devices) assert.deepEqual(clone(personalBests((d.state.fitness as Data['fitness']).sessions)), bests)
  })

  it('simultaneous edits to the same topic and to settings are all kept', async () => {
    const [one, two] = devices as [ReturnType<typeof device>, ReturnType<typeof device>]
    const topic = (d: typeof one) => (d.state.learning as Data['learning']).topics.find((t) => t.id === topics[2])!
    topic(one).notes = 'from session one'
    topic(two).priority = topic(two).priority === 'high' ? 'low' : 'high'
    const priority = topic(two).priority
    ;(one.state.preferences as Data['preferences']).profileName = 'Session one'
    ;(two.state.preferences as Data['preferences']).proteinTargetG = 111
    const both = (d: typeof one) => Promise.all((['learning', 'preferences'] as const).map((k) => d.engines.get(k)!.sync()))
    await Promise.all([both(one), both(two)])
    await both(one)
    await both(two)
    for (const d of [one, two]) {
      assert.deepEqual([topic(d).notes, topic(d).priority], ['from session one', priority])
      const p = d.state.preferences as Data['preferences']
      assert.deepEqual([p.profileName, p.proteinTargetG], ['Session one', 111])
    }
  })

  after(async () => {
    if (!profile) return
    for (const d of devices ?? []) for (const e of d.engines.values()) e.stop()
    // The account was empty before, so every row is ours.
    for (const t of [...SYNC_TABLES].reverse()) if (t !== 'profiles') await clients[0].from(t).delete().eq('user_id', userId)
    const { id: _id, created_at: _created, updated_at: _updated, ...rest } = profile
    await clients[0].from('profiles').update(rest).eq('id', userId)
    for (const c of clients) await c.auth.signOut({ scope: 'local' })
  })
})
