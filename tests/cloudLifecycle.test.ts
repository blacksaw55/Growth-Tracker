/**
 * Regression tests for the Stage 4.1 audit: refresh after refresh, two
 * devices, each with its OWN browser storage (local copy + cloud cache),
 * using the real Pinia stores, the real sync engine and real PostgreSQL.
 */
import assert from 'node:assert/strict'
import { after, describe, it, mock } from 'node:test'
import { createTestDatabase } from './support/pgDatabase'
import { setupStores } from './support/storeHarness'

const USER = '77777777-7777-4777-8777-777777777777'
const pg = await createTestDatabase()
await pg.addUser(USER, 'Parakh')

const h = await setupStores('2026-12-21T03:00:00Z')
const { setStorageNamespace, accountNamespace } = await import('@/services/persistence')
const { useSyncStore } = await import('@/stores/sync')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { createInitialState: freshLearning } = await import('@/stores/learning')
const { createInitialState: freshFitness } = await import('@/stores/fitness')
const { createInitialState: freshNutrition } = await import('@/stores/nutrition')
const { createDefaultPreferences } = await import('@/stores/preferences')
const { collectTrackerData } = await import('@/services/cloud/exportData')

const fakeClient = { channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel: async () => undefined } as never
const flush = () => new Promise<void>((r) => setImmediate(r))

/** Each device has its own browser storage; switching devices swaps it in. */
const devices = { A: new Map<string, string>(), B: new Map<string, string>() }
let current: { name: keyof typeof devices; sync: ReturnType<typeof useSyncStore> } | null = null

async function settle(sync: ReturnType<typeof useSyncStore>) {
  for (let i = 0; i < 100; i++) {
    mock.timers.tick(500)
    for (let j = 0; j < 10; j++) await flush()
    if (sync.overall === 'synced' || sync.overall === 'error' || sync.overall === 'offline') break
  }
}

/** Opens the app on a device (a page load / refresh). */
async function open(name: keyof typeof devices, options: { offline?: boolean } = {}) {
  if (current) {
    await settle(current.sync)
    await current.sync.deactivate()
    devices[current.name] = new Map(h.memory)
  }
  h.memory.clear()
  for (const [k, v] of devices[name]) h.memory.set(k, v)
  setStorageNamespace(accountNamespace(USER))
  let sync!: ReturnType<typeof useSyncStore>
  const conn = pg.transportFor(USER)
  conn.network.offline = options.offline ?? false
  const stores = await h.boot(() => {
    sync = useSyncStore()
    sync.activate(USER, fakeClient, conn.transport)
    // What auth.checkSetup does once the account is confirmed as set up.
    sync.setupPending = false
  })
  current = { name, sync }
  await settle(sync)
  return { ...stores, sync, network: conn.network }
}

const weights = (d: Awaited<ReturnType<typeof open>>) => d.weight.entries.map((e) => `${e.date}:${e.weightKg}`).sort()
const liveRows = async (table: string) =>
  (await pg.as<{ client_id: string; deleted_at: string | null }>(USER, `select client_id, deleted_at from public.${table}`)).filter((r) => !r.deleted_at).length

describe('refresh after refresh on two devices (audit reproduction)', () => {
  after(() => h.reset())

  it('setup', async () => {
    await writeIntoAccount(
      pg.transportFor(USER).transport,
      USER,
      { preferences: createDefaultPreferences(), learning: freshLearning(), 'daily-log': {}, fitness: freshFitness(), nutrition: freshNutrition(), weight: { entries: [] }, journey: { goals: [], reviews: [], measurements: [], photos: [], reflections: [] } },
      { includeProfile: true, source: 'defaults' },
    )
  })

  it('A records 71.2 kg on 21 Dec; B records 72 kg on 20 Dec', async () => {
    const a = await open('A')
    assert.ok(a.weight.addEntry('2026-12-21', 71.2).ok)
    await settle(a.sync)
    assert.equal(a.sync.overall, 'synced')
    const b = await open('B')
    assert.ok(b.weight.addEntry('2026-12-20', 72).ok)
    await settle(b.sync)
    assert.deepEqual(weights(b), ['2026-12-20:72', '2026-12-21:71.2'])
  })

  it('A opens again (existing local copy + cache): both appear', async () => {
    const a = await open('A')
    assert.deepEqual(weights(a), ['2026-12-20:72', '2026-12-21:71.2'])
  })

  it('A refreshes again: 72 kg is still there, not deleted in the database, and Synced is true', async () => {
    const a = await open('A')
    assert.deepEqual(weights(a), ['2026-12-20:72', '2026-12-21:71.2'])
    assert.equal(await liveRows('weight_history'), 2, 'no row was marked deleted')
    assert.equal(a.sync.overall, 'synced')
    assert.equal(a.sync.pendingChanges, 0)
  })

  it('A refreshes a third time: still both', async () => {
    const a = await open('A')
    assert.deepEqual(weights(a), ['2026-12-20:72', '2026-12-21:71.2'])
    assert.equal(await liveRows('weight_history'), 2)
  })

  it('an update made on B is not reverted by A’s stale copy on its next refreshes', async () => {
    const b = await open('B')
    const entry = b.weight.entries.find((e) => e.date === '2026-12-21')!
    assert.ok(b.weight.updateEntry(entry.id, '2026-12-21', 71.4, 'corrected').ok)
    await settle(b.sync)
    for (let i = 0; i < 3; i++) {
      const a = await open('A')
      assert.equal(a.weight.entries.find((e) => e.date === '2026-12-21')?.weightKg, 71.4, `refresh ${i + 1}`)
    }
    const [row] = await pg.as<{ weight_kg: number }>(USER, `select weight_kg from public.weight_history where measured_on = '2026-12-21' and deleted_at is null`)
    assert.equal(Number(row?.weight_kg), 71.4)
  })

  it('a deletion made on B reaches A and stays deleted across A’s refreshes', async () => {
    const b = await open('B')
    const entry = b.weight.entries.find((e) => e.date === '2026-12-20')!
    b.weight.deleteEntry(entry.id)
    await settle(b.sync)
    for (let i = 0; i < 2; i++) {
      const a = await open('A')
      assert.deepEqual(weights(a), ['2026-12-21:71.4'])
    }
    assert.equal(await liveRows('weight_history'), 1)
  })

  it('a genuine offline change on A survives refreshes and is sent when back online', async () => {
    let a = await open('A', { offline: true })
    assert.ok(a.weight.addEntry('2026-12-19', 70.9).ok)
    assert.ok(a.nutrition.addWater(300).ok)
    await settle(a.sync)
    assert.notEqual(a.sync.overall, 'synced', 'never “Synced” while offline with changes')
    a = await open('A', { offline: true })
    assert.ok(weights(a).includes('2026-12-19:70.9'), 'pending change kept after refresh')
    a = await open('A')
    assert.equal(a.sync.overall, 'synced')
    assert.equal(await liveRows('weight_history'), 2)
    assert.equal(await liveRows('water_entries'), 1)
    const b = await open('B')
    assert.ok(weights(b).includes('2026-12-19:70.9'))
  })

  it('a genuine offline deletion on A survives a refresh and is sent when back online', async () => {
    let a = await open('A', { offline: true })
    const entry = a.weight.entries.find((e) => e.date === '2026-12-19')!
    a.weight.deleteEntry(entry.id)
    await settle(a.sync)
    a = await open('A', { offline: true })
    assert.ok(!weights(a).includes('2026-12-19:70.9'))
    a = await open('A')
    assert.equal(await liveRows('weight_history'), 1)
  })

  it('every store: changes made on B are kept by A across repeated refreshes', async () => {
    const b = await open('B')
    b.learning.setTopicCompleted(b.learning.topics[3]!.id, true)
    assert.ok(b.nutrition.setMealCompleted('breakfast', true).ok)
    assert.ok(b.nutrition.setDayNote('2026-12-21', 'digestion', 'fine').ok)
    assert.ok(b.dashboard.setScheduleItemCompleted('wake', true).ok)
    assert.ok(b.preferences.setProfileName('Parakh B').ok)
    assert.ok(b.fitness.setTodayWorkoutDone(true).ok)
    await settle(b.sync)
    for (let i = 0; i < 3; i++) {
      const a = await open('A')
      assert.equal(a.learning.topics[3]!.completedAt !== null, true, `learning, refresh ${i + 1}`)
      assert.equal(a.nutrition.todayMeals.find((m) => m.slotId === 'breakfast')?.status, 'done', `nutrition, refresh ${i + 1}`)
      assert.equal(a.nutrition.today?.notes.digestion, 'fine')
      assert.equal(a.dashboard.schedule.find((i2) => i2.id === 'wake')?.completed, true, `dashboard, refresh ${i + 1}`)
      assert.equal(a.preferences.profile.name, 'Parakh B', `preferences, refresh ${i + 1}`)
      assert.equal(a.fitness.isWorkoutDoneOn('2026-12-21'), true, `fitness, refresh ${i + 1}`)
      assert.equal(a.sync.overall, 'synced')
    }
  })

  it('a slow server doesn’t keep the tracker closed: this device’s copy opens, and syncs later', async () => {
    const a = await open('A')
    const before = weights(a)
    await settle(a.sync)
    await a.sync.deactivate()
    devices.A = new Map(h.memory)
    current = null
    let answer!: () => void
    const checked = new Promise<void>((resolve) => (answer = resolve))
    const conn = pg.transportFor(USER)
    let requests = 0
    const counted = { push: (c: never) => (requests++, conn.transport.push(c)), pull: (s: never, t: never) => (requests++, conn.transport.pull(s, t)) }
    let sync!: ReturnType<typeof useSyncStore>
    let opened = false
    const t0 = Date.now()
    const booting = h.boot(() => {
      sync = useSyncStore()
      sync.activate(USER, fakeClient, counted as never)
      sync.syncAfter(checked)
    }).then((stores) => ((opened = true), stores))
    for (let i = 0; i < 100 && !opened; i++) {
      mock.timers.tick(10)
      for (let j = 0; j < 10; j++) await flush()
    }
    assert.ok(opened, 'opens without any answer from the server')
    assert.ok(Date.now() - t0 <= 500, `one short wait for all stores together, not one each (${Date.now() - t0} ms)`)
    const stores = await booting
    assert.deepEqual(weights({ ...stores, sync, network: conn.network } as never), before)
    assert.equal(requests, 0, 'nothing is read or sent before the account check')
    assert.notEqual(sync.overall, 'synced', 'and it doesn’t claim to be synced')
    answer()
    current = { name: 'A', sync }
    await settle(sync)
    assert.equal(sync.overall, 'synced')
    assert.ok(requests > 0)
  })

  it('export (audit reproduction): includes records synced from the other device, matches the app and the database, for every store', async () => {
    const a = await open('A')
    const exported = collectTrackerData({ preferences: a.preferences, learning: a.learning, dashboard: a.dashboard, fitness: a.fitness, nutrition: a.nutrition, weight: a.weight, journey: a.journey })
    // What the app shows.
    assert.deepEqual(exported.weight.entries.map((e) => `${e.date}:${e.weightKg}`).sort(), weights(a))
    assert.equal(exported.preferences.profileName, 'Parakh B')
    assert.ok(exported.learning.topics[3]!.completedAt)
    assert.equal(exported.nutrition.days['2026-12-21']!.notes.digestion, 'fine')
    assert.ok(exported['daily-log']['2026-12-21']?.completedItemIds.includes('wake'))
    assert.ok(exported.fitness.sessions.some((x) => x.date === '2026-12-21'))
    // What the database has (every live weigh-in is in the export).
    const db = (await pg.as<{ measured_on: string; weight_kg: number }>(USER, `select measured_on::text, weight_kg from public.weight_history where deleted_at is null`)).map((r) => `${r.measured_on}:${Number(r.weight_kg)}`).sort()
    assert.deepEqual(exported.weight.entries.map((e) => `${e.date}:${e.weightKg}`).sort(), db)
    for (const [key, store] of [['preferences', a.preferences], ['learning', a.learning], ['daily-log', a.dashboard], ['fitness', a.fitness], ['nutrition', a.nutrition], ['weight', a.weight]] as const) {
      assert.deepEqual(exported[key], store.exportState(), `${key}: export equals the store`)
    }
  })

  it('export includes a change made a moment ago that isn’t sent yet (offline)', async () => {
    const a = await open('A', { offline: true })
    assert.ok(a.weight.addEntry('2026-12-18', 70.7, 'offline').ok)
    const exported = collectTrackerData({ preferences: a.preferences, learning: a.learning, dashboard: a.dashboard, fitness: a.fitness, nutrition: a.nutrition, weight: a.weight, journey: a.journey })
    assert.ok(exported.weight.entries.some((e) => e.date === '2026-12-18' && e.note === 'offline'))
    await open('A')
  })

  it('export refuses (instead of being partial) when a store isn’t loaded', () => {
    const fake = { status: 'ready', exportState: () => ({}) as never }
    assert.throws(() => collectTrackerData({ preferences: fake, learning: { ...fake, status: 'error' }, dashboard: fake, fitness: fake, nutrition: fake, weight: fake, journey: fake } as never), /learning/)
  })
})
