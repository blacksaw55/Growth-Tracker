/**
 * The sync engine against real PostgreSQL (PGlite) running every migration,
 * with row-level security, the version-checked sync_push and sync_pull.
 * "Devices" are separate engine instances with their own state and cache,
 * signed in as the same (or a different) user. Only the HTTP layer of
 * Supabase is not involved here — see tests/cloud.live.test.ts for that.
 */
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'
import { createTestDatabase } from './support/pgDatabase'

const USER_A = '11111111-1111-4111-8111-111111111111'
const USER_B = '22222222-2222-4222-8222-222222222222'
// The database starts before the browser shims (PGlite checks its environment once).
const pg = await createTestDatabase()
await pg.addUser(USER_A, 'Parakh')
await pg.addUser(USER_B, 'Someone else')

const h = await setupStores('2026-12-21T03:00:00Z')
const stores = await h.boot()
const { createCloudSync } = await import('@/services/cloud/engine')
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext } = await import('@/services/cloud/rows')
const { resolveActiveWorkoutClash } = await import('@/services/fitness')
type StoreKey = keyof typeof MAPPERS


const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const count = async (userId: string, sql: string): Promise<number> => (await pg.as<{ n: number }>(userId, sql))[0]?.n ?? -1

/** One device's copy of one store, synced with its own engine and cache. */
function device<K extends StoreKey>(key: K, userId: string, initial: unknown, shared?: { network: { offline: boolean } }) {
  const conn = pg.transportFor(userId)
  if (shared) Object.assign(conn.network, shared.network)
  let state = clone(initial)
  let cached: { cursor: string | null; rows: never[] } | null = null
  let queued: never[] | null = null
  const make = () =>
    createCloudSync({
      store: key,
      mapper: MAPPERS[key] as never,
      ctx: mapperContext(userId),
      transport: conn.transport,
      cache: {
        load: () => (cached ? clone(cached) : null),
        save: (v) => void (cached = clone(v) as never),
        loadPending: () => (queued ? clone(queued) : null),
        savePending: (v) => void (queued = clone(v) as never),
        clear: () => void ((cached = null), (queued = null)),
      },
      getState: () => state as never,
      applyState: (next) => void (state = clone(next)),
      resolveUnique: (constraint, isSynced) => {
        if (key !== 'fitness' || constraint !== 'workout_sessions_one_in_progress_idx') return false
        return resolveActiveWorkoutClash((state as { sessions: never[] }).sessions, (id) => isSynced('workout_sessions', id), Date.now(), new Date().toISOString())
      },
      debounceMs: 0,
    })
  let engine = make()
  return {
    get state() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test data of any store
      return state as Record<string, any>
    },
    edit(fn: (s: never) => void) {
      fn(state as never)
    },
    engine: () => engine,
    network: conn.network,
    /** A page refresh: same saved working copy and cache, new engine. */
    refresh() {
      engine.stop()
      engine = make()
      return engine
    },
  }
}

let real: Record<StoreKey, unknown>

describe('sync engine × PostgreSQL', () => {
  before(async () => {
    // Realistic data from the real stores.
    const s = stores
    const [topic, second] = s.learning.topics
    s.learning.setTopicCompleted(topic!.id, true)
    s.learning.logStudyTime(second!.id, 45, '2026-12-21')
    s.learning.startTimer(second!.id)
    s.learning.saveSchedule(s.learning.schedule.filter((slot) => slot.weekday !== 1))
    s.fitness.startWorkout()
    const session = s.fitness.activeSession!
    s.fitness.updateSet(session.id, session.exercises[0]!.id, session.exercises[0]!.sets[0]!.id, { weightKg: 40, reps: 10, done: true })
    s.fitness.finishWorkout(session.id)
    s.nutrition.setMealCompleted('breakfast', true)
    s.nutrition.setMealItems('lunch', [{ foodId: 'paneer', quantity: 150 }])
    s.nutrition.addExtra('banana', 1)
    s.nutrition.addWater(250)
    s.nutrition.setDayNote('2026-12-21', 'digestion', 'Fine')
    s.nutrition.setMealNote('2026-12-21', 'dinner', 'Dal was watery')
    s.nutrition.setPgEstimate('pg-dal', { kcal: 150, proteinG: 7 })
    s.nutrition.setPurchased('milk', true)
    s.weight.addEntry('2026-12-21', 71.3, 'morning')
    s.dashboard.setScheduleItemCompleted('wake', true)
    s.preferences.setGoals({ ...s.preferences.goals, waterTargetMl: 3500 })
    await h.save()
    await h.save()
    real = Object.fromEntries((['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight'] as const).map((k) => [k, JSON.parse(h.memory.get(`my-growth-tracker:${k}`)!).data])) as never
    h.reset()
  })

  for (const key of ['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight'] as const) {
    it(`${key}: everything survives a trip through the database to a new device`, async () => {
      const laptop = device(key, USER_A, real[key])
      await laptop.engine().start(true)
      assert.equal(laptop.engine().status().status, 'idle', laptop.engine().status().error ?? '')
      assert.equal(laptop.engine().pendingCount(), 0)
      const phone = device(key, USER_A, {})
      await phone.engine().start(false)
      let expected = clone(real[key]) as Record<string, unknown>
      if (key === 'nutrition') {
        const grocery = (expected as { grocery: Record<string, { purchased: string[]; adjustments: object }> }).grocery
        for (const [week, g] of Object.entries(grocery)) if (!g.purchased.length && !Object.keys(g.adjustments).length) delete grocery[week]
      }
      if (key === 'daily-log') {
        expected = Object.fromEntries(Object.entries(expected).filter(([, log]) => (log as { completedItemIds: string[] }).completedItemIds.length || (log as { completedMealIds: string[] }).completedMealIds.length))
      }
      assert.deepEqual(clone(phone.state), expected)
      // Nothing to send back: the phone's copy equals the server.
      assert.equal(phone.engine().pendingCount(), 0)
    })
  }

  it('re-sending the same data (e.g. a retry after a crash) creates no duplicates', async () => {
    const before = await count(USER_A, 'select count(*)::int n from public.learning_topics')
    const again = device('learning', USER_A, real.learning)
    await again.engine().start(true)
    const afterCount = await count(USER_A, 'select count(*)::int n from public.learning_topics')
    assert.equal(afterCount, before)
    assert.equal(again.engine().pendingCount(), 0)
  })

  it('another user sees none of it, and their sync never touches it', async () => {
    const other = device('nutrition', USER_B, {})
    await other.engine().start(false)
    assert.deepEqual(clone(other.state).days, {})
    const n = await count(USER_B, 'select count(*)::int n from public.water_entries')
    assert.equal(n, 0)
    const anon = await count(USER_A, 'select count(*)::int n from public.water_entries')
    assert.equal(anon, 1)
  })

  it('water added on two devices at the same time is all kept', async () => {
    const laptop = device('nutrition', USER_A, real.nutrition)
    const phone = device('nutrition', USER_A, real.nutrition)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    laptop.edit((s: { days: Record<string, { water: unknown[] }> }) => s.days['2026-12-21']!.water.push({ id: 'water-laptop', ml: 500, at: '2026-12-21T05:00:00.000Z' }))
    phone.edit((s: { days: Record<string, { water: unknown[] }> }) => s.days['2026-12-21']!.water.push({ id: 'water-phone', ml: 250, at: '2026-12-21T05:00:01.000Z' }))
    await Promise.all([laptop.engine().sync(), phone.engine().sync()])
    await laptop.engine().sync()
    await phone.engine().sync()
    const ids = (d: ReturnType<typeof device>) => (clone(d.state).days as unknown as Record<string, { water: { id: string }[] }>)['2026-12-21']!.water.map((w) => w.id).sort()
    assert.deepEqual(ids(laptop), ids(phone))
    assert.ok(ids(laptop).includes('water-laptop') && ids(laptop).includes('water-phone'))
  })

  it('notes written on different devices in different fields are both kept', async () => {
    const laptop = device('nutrition', USER_A, real.nutrition)
    const phone = device('nutrition', USER_A, real.nutrition)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    laptop.edit((s: { days: Record<string, { notes: { digestion: string } }> }) => (s.days['2026-12-21']!.notes.digestion = 'Bloated after soya'))
    phone.edit((s: { days: Record<string, { notes: { availability: string } }> }) => (s.days['2026-12-21']!.notes.availability = 'No paneer at the shop'))
    await laptop.engine().sync()
    await phone.engine().sync()
    await laptop.engine().sync()
    for (const d of [laptop, phone]) {
      assert.deepEqual((clone(d.state).days as unknown as Record<string, { notes: unknown }>)['2026-12-21']!.notes, { digestion: 'Bloated after soya', availability: 'No paneer at the shop' })
    }
  })

  it('the same field edited on two devices converges (the later save wins) — no lost or duplicate rows', async () => {
    const laptop = device('learning', USER_A, real.learning)
    const phone = device('learning', USER_A, real.learning)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    const topicId = (real.learning as { topics: { id: string }[] }).topics[2]!.id
    laptop.edit((s: { topics: { id: string; notes: string }[] }) => (s.topics.find((t) => t.id === topicId)!.notes = 'laptop'))
    phone.edit((s: { topics: { id: string; notes: string }[] }) => (s.topics.find((t) => t.id === topicId)!.notes = 'phone'))
    await laptop.engine().sync()
    await phone.engine().sync()
    await laptop.engine().sync()
    const note = (d: ReturnType<typeof device>) => (clone(d.state).topics as unknown as { id: string; notes: string }[]).find((t) => t.id === topicId)!.notes
    assert.equal(note(laptop), 'phone')
    assert.equal(note(phone), 'phone')
  })

  it('a deletion reaches the other device and does not come back', async () => {
    const laptop = device('weight', USER_A, real.weight)
    const phone = device('weight', USER_A, real.weight)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    laptop.edit((s: { entries: unknown[] }) => s.entries.splice(0))
    await laptop.engine().sync()
    await phone.engine().sync()
    assert.equal((clone(phone.state).entries as unknown[]).length, 0)
    await phone.engine().sync()
    await laptop.engine().sync()
    assert.equal((clone(laptop.state).entries as unknown[]).length, 0, 'not revived')
  })

  it('deleted on one device while edited on the other: the edit wins', async () => {
    const seed = { entries: [{ id: 'w-22', date: '2026-12-22', weightKg: 71.5, note: '', createdAt: '2026-12-22T02:00:00.000Z', updatedAt: '2026-12-22T02:00:00.000Z' }] }
    const laptop = device('weight', USER_A, seed)
    await laptop.engine().start(true)
    const phone = device('weight', USER_A, {})
    await phone.engine().start(false)
    laptop.edit((s: { entries: unknown[] }) => s.entries.splice(0))
    phone.edit((s: { entries: { note: string }[] }) => (s.entries[0]!.note = 'after breakfast'))
    await laptop.engine().sync()
    await phone.engine().sync()
    await laptop.engine().sync()
    for (const d of [laptop, phone]) assert.equal((clone(d.state).entries as unknown as { note: string }[])[0]?.note, 'after breakfast')
  })

  it('offline: changes wait, survive a refresh, and are sent on reconnect', async () => {
    const laptop = device('weight', USER_A, {})
    await laptop.engine().start(false)
    laptop.network.offline = true
    laptop.edit((s: { entries: unknown[] }) => s.entries.push({ id: 'w-23', date: '2026-12-23', weightKg: 71.6, note: '', createdAt: '2026-12-23T02:00:00.000Z', updatedAt: '2026-12-23T02:00:00.000Z' }))
    await laptop.engine().sync()
    assert.equal(laptop.engine().status().status, 'offline')
    assert.equal(laptop.engine().pendingCount(), 1)
    // Refresh while offline: the working copy is kept locally; nothing is lost.
    const refreshed = laptop.refresh()
    await refreshed.start(true)
    assert.equal(refreshed.pendingCount(), 1)
    laptop.network.offline = false
    await refreshed.sync()
    assert.equal(refreshed.status().status, 'idle')
    const phone = device('weight', USER_A, {})
    await phone.engine().start(false)
    assert.ok((clone(phone.state).entries as unknown as { id: string }[]).some((e) => e.id === 'w-23'))
    refreshed.stop()
  })

  it('a first load with no connection fails loudly instead of showing empty data', async () => {
    const phone = device('weight', USER_A, { entries: [] })
    phone.network.offline = true
    await assert.rejects(phone.engine().start(false))
  })

  it('study timer started on one device shows on the other; stopping it there is one timer, not two', async () => {
    const laptop = device('learning', USER_A, real.learning)
    const phone = device('learning', USER_A, real.learning)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    laptop.edit((s: { timer: Record<string, unknown> }) => Object.assign(s.timer, { status: 'running', topicId: 'm1-w1-execution-context', startedAt: '2026-12-21T14:30:00.000Z', runningSince: 1797000000000, accumulatedMs: 0 }))
    await laptop.engine().sync()
    await phone.engine().sync()
    assert.equal((clone(phone.state).timer as unknown as { status: string }).status, 'running')
    phone.edit((s: { timer: Record<string, unknown> }) => Object.assign(s.timer, { status: 'idle', topicId: null, startedAt: null, runningSince: null, accumulatedMs: 0 }))
    await phone.engine().sync()
    await laptop.engine().sync()
    assert.equal((clone(laptop.state).timer as unknown as { status: string }).status, 'idle')
    const n = await count(USER_A, 'select count(*)::int n from public.study_timer')
    assert.equal(n, 1)
  })

  it('two devices starting a workout: one stays active, the other is saved as finished (nothing lost)', async () => {
    const base = clone(real.fitness) as { sessions: Record<string, unknown>[] }
    const laptop = device('fitness', USER_A, base)
    const phone = device('fitness', USER_A, base)
    await laptop.engine().start(true)
    await phone.engine().start(true)
    const active = (id: string) => ({ id, date: '2026-12-21', templateId: null, title: 'W', status: 'in_progress', startedAt: '2026-12-21T06:30:00.000Z', finishedAt: null, runningSince: 1797000000000, activeMs: 0, exercises: [], notes: '', quick: false, updatedAt: '2026-12-21T06:30:00.000Z' })
    laptop.edit((s: { sessions: unknown[] }) => s.sessions.push(active('laptop-workout')))
    phone.edit((s: { sessions: unknown[] }) => s.sessions.push(active('phone-workout')))
    await laptop.engine().sync()
    await phone.engine().sync()
    await laptop.engine().sync()
    for (const d of [laptop, phone]) {
      const sessions = clone(d.state).sessions as { id: string; status: string; notes: string }[]
      assert.equal(sessions.filter((s) => s.status === 'in_progress').length, 1)
      assert.equal(sessions.find((s) => s.id === 'laptop-workout')?.status, 'in_progress')
      assert.match(sessions.find((s) => s.id === 'phone-workout')?.notes ?? '', /another device/)
    }
  })

  it('a page closed right after an edit (local copy not saved): the saved queue restores the edit on the next load', async () => {
    const laptop = device('weight', USER_A, {})
    await laptop.engine().start(false)
    const before = clone(laptop.state)
    laptop.edit((st: { entries: unknown[] }) => st.entries.push({ id: 'w-crash', date: '2026-12-24', weightKg: 71.9, note: 'just typed', createdAt: '2026-12-24T02:00:00.000Z', updatedAt: '2026-12-24T02:00:00.000Z' }))
    laptop.network.offline = true
    laptop.engine().savePendingNow() // what page hide does
    // The page closes; the store's own local copy never got the edit.
    laptop.edit((st: Record<string, unknown>) => Object.assign(st, clone(before)))
    laptop.network.offline = false
    const reopened = laptop.refresh()
    await reopened.start(true)
    assert.ok((clone(laptop.state).entries as { id: string }[]).some((e) => e.id === 'w-crash'), 'edit restored from the queue')
    assert.equal(reopened.status().status, 'idle')
    const n = await count(USER_A, "select count(*)::int n from public.weight_history where client_id = 'w-crash' and deleted_at is null")
    assert.equal(n, 1)
    reopened.stop()
  })

  it('never reports Synced after a failed request; recovers after the next success', async () => {
    const laptop = device('weight', USER_A, {})
    await laptop.engine().start(false)
    laptop.network.offline = true
    laptop.edit((st: { entries: unknown[] }) => st.entries.push({ id: 'w-net', date: '2026-12-25', weightKg: 72.1, note: '', createdAt: '2026-12-25T02:00:00.000Z', updatedAt: '2026-12-25T02:00:00.000Z' }))
    await laptop.engine().sync()
    assert.equal(laptop.engine().status().status, 'offline')
    assert.ok(laptop.engine().status().pendingChanges > 0)
    laptop.network.offline = false
    await laptop.engine().sync()
    assert.deepEqual([laptop.engine().status().status, laptop.engine().status().pendingChanges], ['idle', 0])
    laptop.engine().stop()
  })

  it('storage full: the status says so instead of “Synced”', async () => {
    const conn = pg.transportFor(USER_A)
    let state: { entries: unknown[] } = { entries: [] }
    const engine = createCloudSync({
      store: 'weight',
      mapper: MAPPERS.weight as never,
      ctx: mapperContext(USER_A),
      transport: conn.transport,
      cache: { load: () => null, save: () => undefined, loadPending: () => null, savePending: () => { throw new Error('QuotaExceededError') }, clear: () => undefined },
      getState: () => state as never,
      applyState: (next) => void (state = clone(next) as never),
      debounceMs: 0,
    })
    await engine.start(false)
    state.entries.push({ id: 'w-quota', date: '2026-12-26', weightKg: 72, note: '', createdAt: '2026-12-26T02:00:00.000Z', updatedAt: '2026-12-26T02:00:00.000Z' })
    await engine.sync()
    assert.equal(engine.status().status, 'error')
    assert.match(engine.status().error ?? '', /storage is full/)
    engine.stop()
  })

  after(() => h.reset())
})
