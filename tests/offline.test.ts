/** Working offline with an account: restart from this device's copy, log in every module, reconnect without loss, duplicates or overwriting. */
import assert from 'node:assert/strict'
import { after, describe, it, mock } from 'node:test'
import { createTestDatabase } from './support/pgDatabase'
import { setupStores } from './support/storeHarness'

const USER = '33333333-3333-4333-8333-333333333333'
const pg = await createTestDatabase()
await pg.addUser(USER)
const h = await setupStores('2026-12-21T03:00:00Z')
// Real timers from here on; only the date stays fixed (a Monday, so there is a workout to log).
h.reset()
mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2026-12-21T04:00:00Z') })
const { createCloudSync } = await import('@/services/cloud/engine')
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext } = await import('@/services/cloud/rows')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { createSupabaseTransport } = await import('@/services/cloud/supabaseTransport')
const { useSyncStore } = await import('@/stores/sync')
const { setStorageNamespace, accountNamespace } = await import('@/services/persistence')
const { savedUser, within } = await import('@/services/cloud/offlineAccount')
const { todayISO } = h

type Stores = Awaited<ReturnType<typeof h.boot>>
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fakeClient = { channel: () => ({ on: () => undefined, subscribe: () => undefined }), removeChannel: () => undefined } as never

/** A device: its own saved storage and network. `open()` is an app start, `close()` ends it (saving what's pending). */
function device() {
  const conn = pg.transportFor(USER)
  let disk = new Map<string, string>()
  let sync: ReturnType<typeof useSyncStore> | null = null
  return {
    network: conn.network,
    async open(): Promise<Stores> {
      h.memory.clear()
      for (const [k, v] of disk) h.memory.set(k, v)
      setStorageNamespace(accountNamespace(USER))
      return h.boot(() => {
        sync = useSyncStore()
        sync.activate(USER, fakeClient, conn.transport)
        sync.setupPending = false
      })
    },
    sync: () => sync!,
    async close(): Promise<void> {
      await wait(450)
      sync!.savePendingAll()
      if (!conn.network.offline) await sync!.flushAll()
      for (const e of [sync!]) await e.deactivate()
      disk = new Map(h.memory)
    },
  }
}
const live = async (table: string) => (await pg.as<{ n: number }>(USER, `select count(*)::int as n from public.${table} where deleted_at is null`))[0]!.n

describe('offline with an account', () => {
  after(async () => {
    setStorageNamespace('')
    mock.timers.reset()
    // Its internal timer never settles once it has seen the fixed clock.
    await pg.close()
  })
  const phone = device()
  const laptop = device()

  it('starts from this device’s copy, logs in every module, and keeps it over repeated offline restarts', async () => {
    const seed = await h.boot()
    await writeIntoAccount(pg.transportFor(USER).transport, USER, clone({ preferences: seed.preferences.exportState(), learning: seed.learning.exportState(), 'daily-log': seed.dashboard.exportState(), fitness: seed.fitness.exportState(), nutrition: seed.nutrition.exportState(), weight: seed.weight.exportState(), journey: seed.journey.exportState() }), { includeProfile: true, source: 'defaults' })
    await phone.open()
    await phone.close()
    await laptop.open()
    await laptop.close()

    phone.network.offline = true
    let s = await phone.open()
    assert.equal(s.learning.status, 'ready')
    assert.equal(phone.sync().overall, 'offline', 'never “Synced” without the server')
    assert.ok(phone.sync().lastSyncedAt, 'still knows when it last synced')
    const today = todayISO.value
    s.learning.logStudyTime(s.learning.topics[0]!.id, 40, today)
    s.learning.setTopicCompleted(s.learning.topics[0]!.id, true)
    s.learning.startTimer(s.learning.topics[1]!.id)
    s.fitness.startWorkout()
    const workout = s.fitness.activeSession!
    s.fitness.updateSet(workout.id, workout.exercises[0]!.id, workout.exercises[0]!.sets[0]!.id, { weightKg: 42.5, reps: 8, done: true })
    s.fitness.finishWorkout(workout.id)
    s.nutrition.addWater(250)
    s.nutrition.addWater(500)
    s.nutrition.setMealCompleted('breakfast', true)
    s.weight.addEntry(today, 71.6)
    s.dashboard.setScheduleItemCompleted('wake', true)
    await phone.close()

    for (let i = 0; i < 3; i++) {
      s = await phone.open()
      assert.equal(s.nutrition.waterToday.loggedMl, 750, `restart ${i + 1}`)
      assert.equal(s.weight.entries.length, 1)
      assert.equal(s.learning.timer.status, 'running', 'the study timer keeps running')
      assert.ok(phone.sync().pendingChanges > 0)
      await phone.close()
    }
    assert.equal(await live('water_entries'), 0, 'nothing reached the server yet')
  })

  it('reconnecting sends each change exactly once, however often it syncs', async () => {
    phone.network.offline = false
    const s = await phone.open()
    await Promise.all([phone.sync().syncNow(), phone.sync().syncNow(), phone.sync().syncNow()])
    assert.equal(phone.sync().overall, 'synced')
    assert.equal(phone.sync().pendingChanges, 0)
    assert.deepEqual([await live('water_entries'), await live('weight_history'), await live('workout_sessions'), await live('learning_sessions')], [2, 1, 1, 1])
    assert.equal(s.nutrition.waterToday.loggedMl, 750)
    await phone.close()
  })

  it('a device that starts the day offline doesn’t reset what another device already did', async () => {
    // The laptop hasn't seen any of it; offline it plans the day by itself, then reconnects.
    laptop.network.offline = true
    let s = await laptop.open()
    s.nutrition.addWater(300)
    await laptop.close()
    laptop.network.offline = false
    s = await laptop.open()
    await laptop.sync().syncNow()
    assert.equal(s.nutrition.today!.logs.breakfast?.status, 'done', 'breakfast ticked on the phone stays ticked')
    assert.equal(s.nutrition.waterToday.loggedMl, 1050, 'water from both devices')
    await laptop.close()
    const p = await phone.open()
    await phone.sync().syncNow()
    assert.equal(p.nutrition.today!.logs.breakfast?.status, 'done')
    assert.equal(p.nutrition.waterToday.loggedMl, 1050)
    await phone.close()
  })

  it('an offline deletion stays deleted, also after a stale device syncs', async () => {
    phone.network.offline = true
    let s = await phone.open()
    s.weight.deleteEntry(s.weight.entries[0]!.id)
    s.nutrition.undoLastWater()
    await phone.close()
    phone.network.offline = false
    s = await phone.open()
    await phone.sync().syncNow()
    await phone.close()
    const l = await laptop.open()
    await laptop.sync().syncNow()
    assert.deepEqual([l.weight.entries.length, await live('weight_history')], [0, 0])
    await laptop.close()
    s = await phone.open()
    assert.equal(s.weight.entries.length, 0)
    await phone.close()
  })

  it('goal changes are dated and reach the other device', async () => {
    let s = await phone.open()
    s.preferences.setGoals({ ...s.preferences.goals, proteinTargetG: 135 })
    await wait(20)
    await phone.close()
    s = await laptop.open()
    await laptop.sync().syncNow()
    assert.equal(s.preferences.goalsOn(todayISO.value).goals.proteinTargetG, 135)
    assert.equal(s.preferences.goalsOn(todayISO.value).known, true)
    assert.equal(s.preferences.goalsOn('2020-01-01').known, false)
    await laptop.close()
  })
})

describe('sessions while offline', () => {
  const engineFor = (transport: never, onStatus: (s: { status: string; error: string | null }) => void) =>
    createCloudSync({ store: 'weight', mapper: MAPPERS.weight, ctx: mapperContext(USER), transport, cache: { load: () => null, save() {}, loadPending: () => null, savePending() {}, clear() {} }, getState: () => ({ entries: [] }), applyState() {}, onStatus })

  it('an expired session asks to sign in again and never sends an anonymous request', async () => {
    let calls = 0
    const client = { auth: { getSession: async () => ({ data: { session: null }, error: null }) }, rpc: async () => (calls++, { data: null, error: null }) }
    const seen: { status: string; error: string | null }[] = []
    const engine = engineFor(createSupabaseTransport(client as never) as never, (s) => seen.push(s))
    await engine.sync()
    assert.equal(calls, 0)
    assert.match(seen.at(-1)!.error!, /Sign in again.*kept on this device/)
    engine.stop()
  })

  it('a session that can’t be refreshed yet counts as offline, not as an error', async () => {
    const client = { auth: { getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } }) }, rpc: () => assert.fail('no request without a session') }
    const seen: { status: string }[] = []
    const engine = engineFor(createSupabaseTransport(client as never) as never, (s) => seen.push(s))
    await engine.sync()
    assert.equal(seen.at(-1)!.status, 'offline')
    engine.stop()
  })

  it('a database without the goal_versions table still syncs everything else', async () => {
    const asked: string[][] = []
    const client = {
      auth: { getSession: async () => ({ data: { session: {} }, error: null }) },
      rpc: async (_: string, args: { p_tables: string[] }) => {
        asked.push(args.p_tables)
        return args.p_tables.includes('goal_versions') ? { data: null, error: { code: '22023', message: 'Unknown sync table: goal_versions' } } : { data: { server_time: '2026-12-21T00:00:00Z', tables: { profiles: [] } }, error: null }
      },
    }
    const transport = createSupabaseTransport(client as never)
    await transport.pull(null, ['profiles', 'goal_versions'])
    await transport.pull(null, ['profiles', 'goal_versions'])
    assert.deepEqual(asked, [['profiles', 'goal_versions'], ['profiles'], ['profiles']])
  })

  it('only reads who was signed in; a removed session means signed out', () => {
    h.memory.set('my-growth-tracker:auth', JSON.stringify({ user: { id: USER }, expires_at: 1 }))
    assert.deepEqual([savedUser()?.user.id, savedUser()?.expired], [USER, true])
    h.memory.delete('my-growth-tracker:auth')
    assert.equal(savedUser(), null)
  })

  it('start-up doesn’t wait for a server that doesn’t answer', async () => {
    assert.equal(await within(new Promise(() => undefined), 10, 'local copy'), 'local copy')
  })
})
