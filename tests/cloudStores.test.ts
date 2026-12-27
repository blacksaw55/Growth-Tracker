/**
 * The real Pinia stores in account mode, synced through the real SQL
 * (PGlite with every migration). Device 1 uses the app; device 2 starts
 * with an empty browser and must load the same account from the server.
 */
import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'
import { createTestDatabase } from './support/pgDatabase'
import { setupStores } from './support/storeHarness'

const USER = '66666666-6666-4666-8666-666666666666'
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

/** A stand-in for the Supabase client: only Realtime's channel API is used by the sync store. */
const systemListeners: ((message: { status: string }) => void)[] = []
const fakeClient = {
  channel: () => ({
    on(type: string, _filter: unknown, callback: (message: { status: string }) => void) {
      if (type === 'system') systemListeners.push(callback)
      return this
    },
    subscribe() { return this },
  }),
  removeChannel: async () => undefined,
} as never

const flush = () => new Promise<void>((r) => setImmediate(r))
async function settle() {
  for (let i = 0; i < 20; i++) {
    h.memory.size // keep
    await flush()
  }
}

/** Boots the app for the account on a "device" whose browser storage is `memory`. */
async function bootDevice(options: { setupPending?: boolean; offline?: boolean } = {}) {
  setStorageNamespace(accountNamespace(USER))
  let sync!: ReturnType<typeof useSyncStore>
  const stores = await h.boot(() => {
    sync = useSyncStore()
    const conn = pg.transportFor(USER)
    conn.network.offline = options.offline ?? false
    sync.activate(USER, fakeClient, conn.transport)
    sync.setupPending = options.setupPending ?? false
  })
  return { ...stores, sync }
}

async function waitForSync(sync: ReturnType<typeof useSyncStore>) {
  for (let i = 0; i < 200; i++) {
    // Debounced pushes (400 ms) run on the mocked clock.
    const { mock } = await import('node:test')
    mock.timers.tick(500)
    await settle()
    if (sync.overall === 'synced') return
  }
  throw new Error(`Sync did not settle: ${sync.overall} ${sync.lastError ?? ''}`)
}

describe('stores × cloud sync', () => {
  after(() => h.reset())

  it('refuses to sync before the account’s first-time choice is made (nothing written)', async () => {
    const device = await bootDevice({ setupPending: true })
    assert.equal(device.learning.status, 'error')
    assert.match(device.learning.persistError ?? '', /set-up/i)
    const [row] = await pg.as<{ n: number }>(USER, 'select count(*)::int n from public.learning_topics')
    assert.equal(row?.n, 0)
  })

  it('device 1: set up, use the app, everything syncs', async () => {
    h.memory.clear()
    await writeIntoAccount(pg.transportFor(USER).transport, USER, {
      preferences: createDefaultPreferences(),
      learning: freshLearning(),
      'daily-log': {},
      fitness: freshFitness(),
      nutrition: freshNutrition(),
      weight: { entries: [] },
      journey: { goals: [], reviews: [], measurements: [], photos: [], reflections: [] },
    }, { includeProfile: true, source: 'defaults' })
    const d = await bootDevice()
    for (const store of [d.preferences, d.learning, d.fitness, d.nutrition, d.weight, d.dashboard]) assert.equal(store.status, 'ready', store.persistError ?? '')
    d.learning.setTopicCompleted(d.learning.topics[0]!.id, true)
    assert.ok(d.nutrition.setMealCompleted('breakfast', true).ok)
    assert.ok(d.nutrition.addWater(500).ok)
    assert.ok(d.weight.addEntry('2026-12-21', 71.2).ok)
    assert.ok(d.dashboard.setScheduleItemCompleted('wake', true).ok)
    assert.ok(d.preferences.setProfileName('Parakh A').ok)
    await waitForSync(d.sync)
    assert.equal(d.sync.pendingChanges, 0)
  })

  it('device 2 (empty browser): loads the same account from the server', async () => {
    h.memory.clear()
    const d = await bootDevice()
    await waitForSync(d.sync)
    assert.equal(d.preferences.profile.name, 'Parakh A')
    assert.equal(d.learning.completedTopics.length, 1)
    assert.equal(d.nutrition.todayMeals.find((m) => m.slotId === 'breakfast')?.status, 'done')
    assert.equal(d.nutrition.waterToday.loggedMl, 500)
    assert.equal(d.weight.latest?.weightKg, 71.2)
    assert.equal(d.dashboard.schedule.find((i) => i.id === 'wake')?.completed, true)
    // Loading defaults on top of the server's data wrote nothing back.
    assert.equal(d.sync.pendingChanges, 0)
  })

  it('a change made just before Realtime starts listening is still picked up (found live, Stage 4.2)', async () => {
    const d = await bootDevice()
    await waitForSync(d.sync)
    // Another device saves while the channel is joined but the server isn't listening yet: no notice is ever sent.
    const [row] = await pg.as<{ id: string; version: number }>(USER, `select id, version::int from public.weight_history where measured_on = '2026-12-21'`)
    await pg.as(USER, 'select public.sync_push($1::jsonb)', [JSON.stringify([{ table: 'weight_history', id: row!.id, base_version: row!.version, row: { weight_kg: 71.9 } }])])
    await settle()
    assert.equal(d.weight.latest?.weightKg, 71.2, 'nothing announced the change')
    systemListeners.at(-1)!({ status: 'ok' })
    for (let i = 0; i < 50; i++) await settle()
    assert.equal(d.weight.latest?.weightKg, 71.9)
  })

  it('a new device with no connection shows an error instead of empty data', async () => {
    h.memory.clear()
    const d = await bootDevice({ offline: true })
    assert.equal(d.learning.status, 'error')
    assert.match(d.learning.persistError ?? '', /offline|load/i)
    // The layout shows a "couldn't load" screen instead of any page with default data.
    assert.match(d.sync.loadError ?? '', /offline|load/i)
    assert.equal(h.memory.has(`my-growth-tracker:${accountNamespace(USER)}learning`), false, 'no defaults saved for the account')
  })
})
