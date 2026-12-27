/**
 * LIVE checks against a real Supabase project (your *development* project —
 * never production). Opt-in: `npm run test:live`. Skipped when the settings
 * below are missing. Uses two test accounts you create in the dashboard;
 * cleans up every row they wrote at the end.
 *
 * Settings come from .env.local (URL + anon key) and .env.test.local
 * (test accounts) — both git-ignored and never printed:
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 *   TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD
 *   TEST_SIGNUP_EMAIL (optional: an inbox you own, to test registration)
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createCloudSync } from '@/services/cloud/engine'
import { MAPPERS } from '@/services/cloud/mappers'
import { mapperContext, SYNC_TABLES } from '@/services/cloud/rows'
import { writeIntoAccount } from '@/services/cloud/accountSetup'
import { collectTrackerData } from '@/services/cloud/exportData'
import { createSupabaseTransport } from '@/services/cloud/supabaseTransport'
import { classifyError } from '@/services/cloud/transport'
import { friendlyAuthError } from '@/stores/auth'

function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {}
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((l) => /^\s*[A-Z0-9_]+\s*=/.test(l))
      .map((l) => {
        const i = l.indexOf('=')
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]
      }),
  )
}
const env = { ...readEnv('.env.local'), ...readEnv('.env.test.local'), ...process.env } as Record<string, string | undefined>
const url = env.VITE_SUPABASE_URL
const anonKey = env.VITE_SUPABASE_ANON_KEY
const ready = !!(url && anonKey && env.TEST_USER_A_EMAIL && env.TEST_USER_A_PASSWORD && env.TEST_USER_B_EMAIL && env.TEST_USER_B_PASSWORD)
const SKIP = ready ? false : 'not configured — set up .env.local and .env.test.local (README › Testing against Supabase)'
/** Every live test is listed (and counted as skipped) even when the project isn't configured. */
const liveIt = (name: string, fn: () => Promise<void>, extraSkip: string | false = false) => it(name, { skip: SKIP || extraSkip }, fn)

/** A separate "device": its own client and its own (in-memory) session storage. */
function deviceClient(storage = new Map<string, string>()): SupabaseClient {
  return createClient(url!, anonKey!, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v), removeItem: (k) => void storage.delete(k) },
    },
  })
}

async function signIn(client: SupabaseClient, who: 'A' | 'B'): Promise<string> {
  const { data, error } = await client.auth.signInWithPassword({ email: env[`TEST_USER_${who}_EMAIL`]!, password: env[`TEST_USER_${who}_PASSWORD`]! })
  if (error) throw new Error(`Sign-in for test user ${who} failed: ${error.message}`)
  return data.user.id
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Per-"device" storage for the engine's cache and pending queue (survives "reloads"). */
function deviceStorage() {
  let cached: unknown = null
  let queued: unknown = null
  return {
    load: () => (cached ? clone(cached) : null) as never,
    save: (v: unknown) => void (cached = clone(v)),
    loadPending: () => (queued ? clone(queued) : null) as never,
    savePending: (v: unknown) => void (queued = clone(v)),
    clear: () => void ((cached = null), (queued = null)),
  }
}

/** A network that can be cut (real requests otherwise). */
function cuttable(client: SupabaseClient) {
  const real = createSupabaseTransport(client)
  const net = { down: false }
  const guard = () => {
    if (net.down) throw new TypeError('Failed to fetch')
  }
  return { net, transport: { push: async (c: never) => (guard(), real.push(c)), pull: async (since: string | null, t: never) => (guard(), real.pull(since, t)) } }
}

function engineFor(client: SupabaseClient, userId: string, initial: unknown, key: keyof typeof MAPPERS = 'weight', storage = deviceStorage(), transport = createSupabaseTransport(client), startWaitMs?: number) {
  let state = clone(initial)
  const engine = createCloudSync({
    store: key,
    mapper: MAPPERS[key] as never,
    ctx: mapperContext(userId),
    transport,
    cache: storage,
    getState: () => state as never,
    applyState: (next) => void (state = clone(next)),
    debounceMs: 0,
    startWaitMs,
  })
  return { engine, get: () => state as { entries: { id: string; weightKg: number; note: string }[] }, set: (next: unknown) => void (state = clone(next)) }
}

describe('LIVE Supabase (development project)', () => {
  // Created only when configured (a client without a URL can't be built).
  let laptopA!: SupabaseClient
  let phoneA!: SupabaseClient
  let clientB!: SupabaseClient
  let userA = ''
  let userB = ''
  let mayClean = false
  let beforeB: { profiles: Record<string, unknown>[]; study_timer: unknown[] } | null = null
  const entryId = `live-test-${Date.now()}`

  before(async () => {
    if (!ready) return
    laptopA = deviceClient()
    phoneA = deviceClient()
    clientB = deviceClient()
    userA = await signIn(laptopA, 'A')
    await signIn(phoneA, 'A')
    userB = await signIn(clientB, 'B')
    // These tests write and delete rows: never run them over an account someone is using.
    for (const [client, who] of [[laptopA, 'A'], [clientB, 'B']] as const) {
      const { data, error } = await client.rpc('sync_pull', { p_since: null, p_tables: null })
      // Before the migrations exist this fails; the first test explains that.
      if (error) continue
      const used = Object.entries((data as { tables: Record<string, unknown[]> }).tables).filter(([t, rows]) => t !== 'profiles' && rows.length).map(([t]) => t)
      assert.deepEqual(used, [], `test account ${who} already has data; use an empty test account`)
    }
    mayClean = true
    // The import test (B) also writes the settings and the single timer row: remember how they were.
    const { data } = await clientB.rpc('sync_pull', { p_since: null, p_tables: ['profiles', 'study_timer'] })
    beforeB = (data as { tables: typeof beforeB } | null)?.tables ?? null
  })

  liveIt('anonymous visitors get nothing', async () => {
    const anon = deviceClient()
    const rpc = await anon.rpc('sync_pull', { p_since: null, p_tables: null })
    assert.ok(rpc.error, 'sync_pull refused without sign-in')
    assert.notEqual(rpc.error?.code, 'PGRST202', 'migrations are applied (sync_pull exists) — run them first (README › Supabase setup, step 3)')
    const select = await anon.from('weight_history').select('id')
    assert.equal(select.error ? 0 : (select.data ?? []).length, 0)
    const insert = await anon.from('weight_history').insert({ client_id: 'anon', measured_on: '2026-12-21', weight_kg: 70 })
    assert.ok(insert.error, 'anon insert refused')
  })

  liveIt('a session is restored from storage (refresh) and is the same user', async () => {
    const storage = new Map<string, string>()
    const first = deviceClient(storage)
    const id = await signIn(first, 'A')
    const reopened = deviceClient(storage)
    const { data } = await reopened.auth.getSession()
    assert.equal(data.session?.user.id, id)
  })

  liveIt('sync: a weigh-in saved on the laptop reaches the phone through Realtime', async () => {
    const laptop = engineFor(laptopA, userA, { entries: [] })
    const phone = engineFor(phoneA, userA, { entries: [] })
    await laptop.engine.start(false)
    await phone.engine.start(false)

    const received = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No Realtime notice within 15 s — is Realtime enabled for the tables? (migration 0010 adds them to supabase_realtime)')), 15000)
      const channel = phoneA.channel(`live-test-${Date.now()}`)
      channel.on('postgres_changes' as never, { event: '*', schema: 'public', table: 'weight_history', filter: `user_id=eq.${userA}` }, () => {
        clearTimeout(timer)
        void phoneA.removeChannel(channel)
        resolve()
      })
      // SUBSCRIBED comes before the server listens to the database; this notice comes after
      // (the app pulls at this point, so nothing in the gap is missed: see stores/sync.ts).
      channel.on('system' as never, {}, (message: { status?: string }) => {
        if (message.status === 'ok') {
          laptop.set({ entries: [...laptop.get().entries, { id: entryId, date: '2020-01-01', weightKg: 70.5, note: 'live test', createdAt: '2020-01-01T02:00:00.000Z', updatedAt: '2020-01-01T02:00:00.000Z' }] })
          void laptop.engine.sync()
        }
      })
      channel.subscribe()
    })
    await received
    await phone.engine.pull()
    assert.ok(phone.get().entries.some((e) => e.id === entryId))
  })

  liveIt('concurrent edits on two devices merge; deletion propagates', async () => {
    const laptop = engineFor(laptopA, userA, { entries: [] })
    const phone = engineFor(phoneA, userA, { entries: [] })
    await laptop.engine.start(false)
    await phone.engine.start(false)
    laptop.set({ entries: laptop.get().entries.map((e) => (e.id === entryId ? { ...e, note: 'edited on laptop' } : e)) })
    phone.set({ entries: phone.get().entries.map((e) => (e.id === entryId ? { ...e, weightKg: 70.6 } : e)) })
    await laptop.engine.sync()
    await phone.engine.sync()
    await laptop.engine.sync()
    const mine = (d: typeof laptop) => d.get().entries.find((e) => e.id === entryId)
    assert.deepEqual([mine(laptop)?.note, mine(laptop)?.weightKg], ['edited on laptop', 70.6])
    assert.deepEqual([mine(phone)?.note, mine(phone)?.weightKg], ['edited on laptop', 70.6])
  })

  liveIt('user B can’t read, change or delete user A’s rows', async () => {
    const read = await clientB.from('weight_history').select('id').eq('user_id', userA)
    assert.equal((read.data ?? []).length, 0)
    const pulled = await clientB.rpc('sync_pull', { p_since: null, p_tables: ['weight_history'] })
    assert.ok(!(pulled.data as { tables: { weight_history: { user_id: string }[] } }).tables.weight_history.some((r) => r.user_id === userA))
    const update = await clientB.from('weight_history').update({ notes: 'hacked' }).eq('user_id', userA).select('id')
    assert.equal((update.data ?? []).length, 0)
    const del = await clientB.from('weight_history').delete().eq('user_id', userA).select('id')
    assert.equal((del.data ?? []).length, 0)
    const [{ data: row }] = [await laptopA.from('weight_history').select('id, version').eq('client_id', entryId).single()]
    const push = await clientB.rpc('sync_push', { p_changes: [{ table: 'weight_history', id: row!.id, base_version: row!.version, row: { client_id: entryId, notes: 'hacked' } }] })
    assert.ok(push.error || (push.data as { applied: unknown[] }).applied.length === 0, 'B can’t write A’s row through sync_push')
    const fk = await clientB.rpc('sync_push', { p_changes: [{ table: 'learning_sessions', id: crypto.randomUUID(), base_version: null, row: { client_id: 'cross', topic_id: row!.id, session_date: '2020-01-01' } }] })
    assert.ok(fk.error, 'cross-user foreign key refused')
  })

  liveIt('an invalid or expired token is rejected and reported as “sign in again”', async () => {
    const bogus = createClient(url!, anonKey!, { global: { headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4IiwiZXhwIjoxfQ.x' } }, auth: { persistSession: false } })
    const { error } = await bogus.rpc('sync_pull', { p_since: null, p_tables: null })
    assert.ok(error)
    assert.equal(classifyError(error).kind, 'auth')
  })

  liveIt('switching accounts on one device shows only the new account’s data', async () => {
    const shared = deviceClient()
    await signIn(shared, 'A')
    const a = await shared.rpc('sync_pull', { p_since: null, p_tables: ['weight_history'] })
    assert.ok((a.data as { tables: { weight_history: { client_id: string }[] } }).tables.weight_history.some((r) => r.client_id === entryId))
    await shared.auth.signOut({ scope: 'local' })
    await signIn(shared, 'B')
    const b = await shared.rpc('sync_pull', { p_since: null, p_tables: ['weight_history'] })
    assert.ok(!(b.data as { tables: { weight_history: { client_id: string }[] } }).tables.weight_history.some((r) => r.client_id === entryId))
  })

  liveIt('password reset and callback errors are handled', async () => {
    const anon = deviceClient()
    const reset = await anon.auth.resetPasswordForEmail(env.TEST_USER_A_EMAIL!, { redirectTo: 'http://localhost:5173/auth/reset' })
    // Supabase rate-limits reset emails; a rate-limit answer still proves the endpoint works.
    assert.ok(!reset.error || /rate limit|security purposes/i.test(reset.error.message), reset.error?.message)
    const exchange = await anon.auth.exchangeCodeForSession('not-a-real-code')
    assert.ok(exchange.error)
    assert.ok(friendlyAuthError(exchange.error).length > 0)
  })

  liveIt('registration (optional: TEST_SIGNUP_EMAIL)', async () => {
    const anon = deviceClient()
    const { data, error } = await anon.auth.signUp({ email: env.TEST_SIGNUP_EMAIL!, password: `Live-test-${Date.now()}a1`, options: { emailRedirectTo: 'http://localhost:5173/auth/callback' } })
    assert.ok(!error || /already|rate limit/i.test(error.message), error?.message)
    if (!error) assert.ok(data.user)
  }, env.TEST_SIGNUP_EMAIL ? false : 'set TEST_SIGNUP_EMAIL to an inbox you own')

  liveIt('weight across repeated reloads on two devices (audit reproduction, live)', async () => {
    const storageA = deviceStorage()
    const storageB = deviceStorage()
    let a = engineFor(laptopA, userA, { entries: [] }, 'weight', storageA)
    await a.engine.start(false)
    a.set({ entries: [...a.get().entries, { id: 'live-test-w21', date: '2001-12-21', weightKg: 71.2, note: '', createdAt: '2001-12-21T02:00:00.000Z', updatedAt: '2001-12-21T02:00:00.000Z' }] })
    await a.engine.sync()
    const b = engineFor(phoneA, userA, { entries: [] }, 'weight', storageB)
    await b.engine.start(false)
    b.set({ entries: [...b.get().entries, { id: 'live-test-w20', date: '2001-12-20', weightKg: 72, note: '', createdAt: '2001-12-20T02:00:00.000Z', updatedAt: '2001-12-20T02:00:00.000Z' }] })
    await b.engine.sync()
    let aState = a.get()
    for (let reload = 0; reload < 4; reload++) {
      a.engine.stop()
      a = engineFor(laptopA, userA, aState, 'weight', storageA)
      await a.engine.start(true)
      aState = a.get()
      assert.ok(aState.entries.some((e) => e.id === 'live-test-w20'), `reload ${reload + 1}: 72 kg still there`)
      assert.equal(a.engine.status().status, 'idle')
    }
    // As the app opens since 0.5.4: from its own copy at once, and refreshed again before the server has answered.
    for (let reload = 0; reload < 4; reload++) {
      a.engine.stop()
      a = engineFor(laptopA, userA, aState, 'weight', storageA, undefined, 0)
      await a.engine.start(true)
      aState = a.get()
      for (const id of ['live-test-w20', 'live-test-w21']) assert.ok(aState.entries.some((e) => e.id === id), `quick reload ${reload + 1}: ${id} still there`)
    }
    await a.engine.sync()
    assert.equal(a.engine.status().status, 'idle')
    for (const id of ['live-test-w20', 'live-test-w21']) assert.ok(a.get().entries.some((e) => e.id === id), `after the quick reloads: ${id} still there`)
    const { data } = await laptopA.from('weight_history').select('client_id, deleted_at').in('client_id', ['live-test-w20', 'live-test-w21'])
    assert.equal((data ?? []).filter((r) => !r.deleted_at).length, 2, 'nothing marked deleted on the server')
  })

  liveIt('concurrent water entries from two clients are both kept', async () => {
    const day = { isWorkoutDay: false, meals: [], logs: {}, extras: [], water: [], notes: { digestion: '', availability: '' }, mealNotes: {} }
    const empty = { slots: [], templates: [], weeklyPlan: {}, customFoods: [], days: {}, grocery: {}, pgEstimates: {} }
    const laptop = engineFor(laptopA, userA, empty, 'nutrition')
    const phone = engineFor(phoneA, userA, empty, 'nutrition')
    await laptop.engine.start(false)
    await phone.engine.start(false)
    const add = (d: typeof laptop, id: string, ml: number) => {
      const s2 = clone(d.get()) as unknown as { days: Record<string, typeof day> }
      s2.days['2001-01-01'] ??= clone(day)
      s2.days['2001-01-01']!.water.push({ id, ml, at: '2001-01-01T05:00:00.000Z' } as never)
      d.set(s2)
    }
    add(laptop, 'live-test-water-laptop', 500)
    add(phone, 'live-test-water-phone', 250)
    await Promise.all([laptop.engine.sync(), phone.engine.sync()])
    await laptop.engine.sync()
    await phone.engine.sync()
    for (const d of [laptop, phone]) {
      const ids = (clone(d.get()) as unknown as { days: Record<string, typeof day> }).days['2001-01-01']!.water.map((w) => (w as { id: string }).id).sort()
      assert.deepEqual(ids, ['live-test-water-laptop', 'live-test-water-phone'])
    }
  })

  liveIt('an active workout started on two clients: the database keeps exactly one active', async () => {
    const laptop = engineFor(laptopA, userA, { templates: [], schedule: [], sessions: [], dayPlans: {}, recoveryDone: [] }, 'fitness')
    const phone = engineFor(phoneA, userA, { templates: [], schedule: [], sessions: [], dayPlans: {}, recoveryDone: [] }, 'fitness')
    await laptop.engine.start(false)
    await phone.engine.start(false)
    const active = (id: string) => ({ id, date: '2001-01-01', templateId: null, title: 'Live test', status: 'in_progress', startedAt: '2001-01-01T06:00:00.000Z', finishedAt: null, runningSince: 978328800000, activeMs: 0, exercises: [], notes: '', quick: false, updatedAt: '2001-01-01T06:00:00.000Z' })
    laptop.set({ ...(clone(laptop.get()) as object), sessions: [active('live-test-workout-laptop')] })
    await laptop.engine.sync()
    phone.set({ ...(clone(phone.get()) as object), sessions: [active('live-test-workout-phone')] })
    // Without the store's clash resolver the second active workout must be refused by the database.
    await phone.engine.sync()
    assert.notEqual(phone.engine.status().status, 'idle', 'a second active workout is refused, never reported as synced')
    const { data } = await laptopA.from('workout_sessions').select('client_id').eq('status', 'in_progress').is('deleted_at', null)
    assert.equal((data ?? []).length, 1)
    phone.engine.stop()
  })

  liveIt('network drop and reconnection: changes wait, then sync', async () => {
    const storage = deviceStorage()
    const { net, transport } = cuttable(laptopA)
    let d = engineFor(laptopA, userA, { entries: [] }, 'weight', storage, transport as never)
    await d.engine.start(false)
    net.down = true
    d.set({ entries: [...d.get().entries, { id: 'live-test-offline', date: '2001-02-01', weightKg: 70, note: 'offline', createdAt: '2001-02-01T02:00:00.000Z', updatedAt: '2001-02-01T02:00:00.000Z' }] })
    await d.engine.sync()
    assert.equal(d.engine.status().status, 'offline')
    const kept = d.get()
    d.engine.stop()
    d = engineFor(laptopA, userA, kept, 'weight', storage, transport as never)
    net.down = false
    await d.engine.start(true)
    assert.equal(d.engine.status().status, 'idle')
    const { data } = await laptopA.from('weight_history').select('client_id').eq('client_id', 'live-test-offline')
    assert.equal((data ?? []).length, 1)
  })

  liveIt('export equals what the server holds', async () => {
    const d = engineFor(laptopA, userA, { entries: [] })
    await d.engine.start(false)
    const ready2 = { status: 'ready', exportState: () => ({}) as never }
    const exported = collectTrackerData({ preferences: ready2, learning: ready2, dashboard: ready2, fitness: ready2, nutrition: ready2, journey: ready2, weight: { status: 'ready', exportState: () => clone(d.get()) as never } } as never)
    const { data } = await laptopA.from('weight_history').select('client_id').is('deleted_at', null)
    assert.deepEqual(exported.weight.entries.map((e) => e.id).sort(), (data ?? []).map((r) => r.client_id).sort())
  })

  liveIt('local data import into a test account (B), with a same-date clash, then a safe re-run', async () => {
    const transportB = createSupabaseTransport(clientB)
    const empty = { templates: [], schedule: [], sessions: [], dayPlans: {}, recoveryDone: [] }
    const base = {
      preferences: { profileName: 'Live test', challengeStartDate: '2001-01-01', challengeLengthDays: 120, startWeightKg: 71, targetWeightKg: 75, calorieTarget: null, proteinTargetG: 120, timeZone: 'Asia/Kolkata', weeklyGoalMinutes: 600, weeklyTopicGoal: 4, eggsEnabled: false, excludedFoodIds: [], groceryIncludeOptional: true, waterTargetMl: 3000, goalHistory: { '2001-01-01': { proteinTargetG: 120, calorieTarget: null, waterTargetMl: 3000, weeklyGoalMinutes: 600, weeklyTopicGoal: 4, startWeightKg: 71, targetWeightKg: 75, challengeStartDate: '2001-01-01', challengeLengthDays: 120 } } },
      learning: { topics: [], sessions: [], schedule: [], timer: { status: 'idle', topicId: null, startedAt: null, runningSince: null, accumulatedMs: 0 }, dailyPlans: {}, skippedDates: [], deferrals: {}, scheduleHistory: {} },
      'daily-log': {},
      fitness: empty,
      nutrition: { slots: [], templates: [], weeklyPlan: {}, customFoods: [], days: {}, grocery: {}, pgEstimates: {} },
    }
    await writeIntoAccount(transportB, userB, { ...base, weight: { entries: [{ id: 'live-test-import-cloud', date: '2001-03-01', weightKg: 70, note: 'cloud', createdAt: '2001-03-01T02:00:00.000Z', updatedAt: '2001-03-01T02:00:00.000Z' }] } } as never, { includeProfile: true, source: 'defaults' })
    const device = { ...base, weight: { entries: [{ id: 'live-test-import-device', date: '2001-03-01', weightKg: 70.4, note: 'device', createdAt: '2001-03-01T02:10:00.000Z', updatedAt: '2001-03-01T02:10:00.000Z' }] } }
    const result = await writeIntoAccount(transportB, userB, device as never, { includeProfile: false, source: 'device_import', overlap: 'newer' })
    assert.ok(result.notes.some((n) => /Weigh-in/.test(n)))
    const again = await writeIntoAccount(transportB, userB, device as never, { includeProfile: false, source: 'device_import', overlap: 'newer' })
    assert.equal(again.added, 0)
    const { data } = await clientB.from('weight_history').select('client_id, notes').eq('measured_on', '2001-03-01').is('deleted_at', null)
    assert.equal((data ?? []).length, 1)
    assert.match(String(data?.[0]?.notes), /70\.4 kg/)
    const { data: goals } = await clientB.from('goal_versions').select('client_id, protein_target_g').is('deleted_at', null)
    assert.deepEqual(goals, [{ client_id: '2001-01-01', protein_target_g: 120 }], 'goal history reaches the account once')
  })

  after(async () => {
    if (!mayClean) return
    // Remove every row the test accounts wrote (RLS: each can only delete its own).
    for (const client of [laptopA, clientB]) {
      for (const table of [...SYNC_TABLES].reverse()) {
        if (table === 'profiles') continue
        await client.from(table).delete().like('client_id', 'live-test-%')
        // Test-only dates (year 2001) used by day-keyed rows.
        await client.from(table).delete().like('client_id', '2001-%')
      }
      if (client === clientB && beforeB) {
        if (!beforeB.study_timer.length) await client.from('study_timer').delete().eq('user_id', userB)
        const { id: _id, created_at: _created, updated_at: _updated, ...profile } = beforeB.profiles[0]!
        await client.from('profiles').update(profile).eq('id', userB)
      }
      await client.auth.signOut({ scope: 'local' })
    }
    await phoneA.auth.signOut({ scope: 'local' })
  })
})
