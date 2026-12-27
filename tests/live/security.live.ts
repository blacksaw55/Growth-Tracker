/**
 * LIVE, every synced table: realistic data from the real stores is imported
 * into test account A, loaded on a second session, and then attacked by test
 * account B and by a visitor. Same settings as supabase.live.ts.
 * Only runs when both accounts are empty, so it can safely clean up after itself.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ServerRow, SyncTable } from '@/services/cloud/rows'
import type { JourneyState } from '@/types/journey'
import { fullJourney } from '../support/challengeData'
import { useRealistically } from '../support/realisticUse'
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
const ready = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD', 'TEST_USER_B_EMAIL', 'TEST_USER_B_PASSWORD'].every((k) => env[k])
const liveIt = (name: string, fn: () => Promise<void>) => it(name, { skip: ready ? false : 'not configured — set up .env.local and .env.test.local' }, fn)

// The stores need a browser-like environment and a fixed clock; both are removed before any network use.
const h = await setupStores('2026-12-21T03:00:00Z')
const s = await h.boot()
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext, SYNC_TABLES } = await import('@/services/cloud/rows')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { collectTrackerData } = await import('@/services/cloud/exportData')
const { createSupabaseTransport } = await import('@/services/cloud/supabaseTransport')
const { createCloudSync } = await import('@/services/cloud/engine')
const { isPrivilegedKey } = await import('@/services/cloud/apiKey')
await useRealistically(h, s)
const source = collectTrackerData(s)
// Goals, reviews, measurements, photo details and reflections (Stage 5.2), with times written the way the server returns them.
source.journey = JSON.parse(JSON.stringify({ ...source.journey, ...fullJourney() }), (_k, v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toISOString() : v)) as JourneyState
source.journey.photos[0]!.measurementId = source.journey.measurements[0]!.id
h.reset()
for (const name of ['window', 'document', 'localStorage']) Reflect.deleteProperty(globalThis, name)

const TABLES = SYNC_TABLES.filter((t) => t !== 'profiles')
const LINKS: [child: SyncTable, column: string][] = [
  ['learning_sessions', 'topic_id'], ['template_exercises', 'template_id'], ['workout_schedule', 'template_id'],
  ['workout_sessions', 'template_id'], ['exercises', 'workout_session_id'], ['exercise_sets', 'exercise_id'],
  ['meal_template_items', 'template_id'], ['weekly_meal_plan', 'template_id'], ['meal_food_logs', 'meal_id'],
  ['progress_photos', 'measurement_id'],
]
const newClient = () => createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

async function pullAll(client: SupabaseClient): Promise<Record<SyncTable, ServerRow[]>> {
  const { data, error } = await client.rpc('sync_pull', { p_since: null, p_tables: null })
  assert.ifError(error)
  return (data as { tables: Record<SyncTable, ServerRow[]> }).tables
}

describe('LIVE security and full data, every table', () => {
  let a!: SupabaseClient
  let a2!: SupabaseClient
  let b!: SupabaseClient
  let userA = ''
  let userB = ''
  let mayClean = false
  let rows!: Record<SyncTable, ServerRow[]>
  const profiles = new Map<string, Record<string, unknown>>()

  before(async () => {
    if (!ready) return
    assert.equal(isPrivilegedKey(env.VITE_SUPABASE_ANON_KEY!), false, 'these tests mean nothing with a privileged key')
    ;[a, a2, b] = [newClient(), newClient(), newClient()]
    const signIn = async (c: SupabaseClient, who: 'A' | 'B') => {
      const { data, error } = await c.auth.signInWithPassword({ email: env[`TEST_USER_${who}_EMAIL`]!, password: env[`TEST_USER_${who}_PASSWORD`]! })
      assert.ifError(error)
      return data.user!.id
    }
    ;[userA, , userB] = await Promise.all([signIn(a, 'A'), signIn(a2, 'A'), signIn(b, 'B')])
    for (const [client, id] of [[a, userA], [b, userB]] as const) {
      const existing = await pullAll(client)
      const used = TABLES.filter((t) => existing[t].length)
      assert.deepEqual(used, [], `test account ${id === userA ? 'A' : 'B'} already has data in these tables; use an empty test account`)
      profiles.set(id, existing.profiles[0] as Record<string, unknown>)
    }
    mayClean = true
  })

  liveIt('import: realistic data for every store reaches every table, and again adds nothing', async () => {
    const transport = createSupabaseTransport(a)
    await writeIntoAccount(transport, userA, source, { includeProfile: true, source: 'device_import' })
    const again = await writeIntoAccount(transport, userA, source, { includeProfile: false, source: 'device_import' })
    assert.equal(again.added, 0)
    rows = await pullAll(a)
    assert.deepEqual(SYNC_TABLES.filter((t) => !rows[t].length), [], 'every table has rows')
  })

  liveIt('a second session loads every store exactly as the first saved them', async () => {
    const loaded = Object.fromEntries(await Promise.all((Object.keys(MAPPERS) as (keyof typeof MAPPERS)[]).map(async (key) => {
      let state: unknown = null
      const engine = createCloudSync({
        store: key, mapper: MAPPERS[key] as never, ctx: mapperContext(userA), transport: createSupabaseTransport(a2),
        cache: { load: () => null, save: () => undefined, loadPending: () => null, savePending: () => undefined, clear: () => undefined },
        getState: () => state as never,
        applyState: (next) => void (state = JSON.parse(JSON.stringify(next))),
      })
      await engine.start(false)
      engine.stop()
      return [key, state] as const
    })))
    // A grocery week or day log with nothing in it has no rows, and means the same.
    const expected = JSON.parse(JSON.stringify(source)) as typeof source
    for (const [week, g] of Object.entries(expected.nutrition.grocery)) if (!g.purchased.length && !Object.keys(g.adjustments).length) delete expected.nutrition.grocery[week]
    for (const [day, log] of Object.entries(expected['daily-log'])) if (!log.completedItemIds.length && !log.completedMealIds.length) delete expected['daily-log'][day]
    for (const key of Object.keys(MAPPERS) as (keyof typeof MAPPERS)[]) assert.deepEqual(loaded[key], expected[key], key)
  })

  liveIt('user B can’t read, change, delete, take over or add to user A’s rows in any table', async () => {
    const mine = await pullAll(b)
    for (const t of TABLES) assert.equal(mine[t].length, 0, `${t}: sync_pull shows B nothing of A`)
    await Promise.all(SYNC_TABLES.map(async (t) => {
      const row = rows[t][0]!
      const read = await b.from(t).select('id').eq('id', row.id)
      assert.deepEqual([read.error, read.data], [null, []], `${t}: read`)
      const update = await b.from(t).update({ version: 999 }).eq('id', row.id).select('id')
      assert.deepEqual([update.error, update.data], [null, []], `${t}: update`)
      const del = await b.from(t).delete().eq('id', row.id).select('id')
      if (t === 'profiles') assert.equal(del.error?.code, '42501', 'profiles: nobody may delete')
      else assert.deepEqual([del.error, del.data], [null, []], `${t}: delete`)
      const push = await b.rpc('sync_push', { p_changes: [{ table: t, id: row.id, base_version: row.version, row: {} }] })
      assert.ok(push.error || (push.data as { applied: unknown[] }).applied.length === 0, `${t}: sync_push over A's row`)
      if (t !== 'profiles') {
        // A valid copy of A's row, still owned by A: refused by the ownership rule, not by some other rule.
        const insert = await b.from(t).insert({ ...row, id: randomUUID(), client_id: 'planted' })
        assert.equal(insert.error?.code, '42501', `${t}: insert as A (${insert.error?.message})`)
      }
    }))
  })

  liveIt('rows can’t point at another user’s rows (all 10 links)', async () => {
    await Promise.all(LINKS.map(async ([t, column]) => {
      const original = rows[t].find((r) => (r as Record<string, unknown>)[column])
      assert.ok(original, `${t}.${column}: the sample data uses this link`)
      const { id: _id, user_id: _user, version: _version, updated_at: _updated, ...copy } = original as Record<string, unknown>
      const { error } = await b.rpc('sync_push', { p_changes: [{ table: t, id: randomUUID(), base_version: null, row: { ...copy, client_id: 'cross-user' } }] })
      assert.equal(error?.code, '23503', `${t}.${column}: ${error?.message ?? 'accepted'}`)
    }))
  })

  liveIt('visitors who aren’t signed in are refused on every table and function', async () => {
    const anon = newClient()
    await Promise.all([...SYNC_TABLES, 'daily_habits', 'grocery_weeks'].map(async (t) => {
      assert.equal((await anon.from(t).select('*').limit(1)).error?.code, '42501', `${t}: read`)
      assert.equal((await anon.from(t).insert({})).error?.code, '42501', `${t}: insert`)
    }))
    assert.equal((await anon.rpc('sync_pull', { p_since: null, p_tables: null })).error?.code, '42501')
    assert.equal((await anon.rpc('sync_push', { p_changes: [] })).error?.code, '42501')
  })

  liveIt('Realtime: A’s change reaches A’s other session and never B, even when B asks for A’s rows', async () => {
    const seenByB: unknown[] = []
    let seenByA = 0
    const listen = (c: SupabaseClient, name: string, filter: string | undefined, onEvent: (p: unknown) => void) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${name}: Realtime did not start`)), 15000)
        c.channel(name)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'weight_history', ...(filter ? { filter } : {}) }, onEvent)
          .on('system', {}, (m: { status?: string }) => {
            if (m.status === 'ok') { clearTimeout(timer); resolve() }
          })
          .subscribe()
      })
    await Promise.all([
      listen(a2, 'a-own', `user_id=eq.${userA}`, () => seenByA++),
      listen(b, 'b-spy', `user_id=eq.${userA}`, (p) => seenByB.push(p)),
      listen(b, 'b-spy-all', undefined, (p) => seenByB.push(p)),
    ])
    const { error } = await a.from('weight_history').update({ notes: 'private' }).eq('id', rows.weight_history[0]!.id)
    assert.ifError(error)
    for (let i = 0; i < 50 && !seenByA; i++) await new Promise((r) => setTimeout(r, 200))
    assert.ok(seenByA > 0, 'A’s other session is told')
    await new Promise((r) => setTimeout(r, 2000))
    assert.equal(seenByB.length, 0, 'B is told nothing')
    await Promise.all([a2.removeAllChannels(), b.removeAllChannels()])
  })

  liveIt('after all of that, A’s rows are intact', async () => {
    const now = await pullAll(a)
    for (const t of SYNC_TABLES) assert.deepEqual(now[t].map((r) => [r.id, r.version, r.deleted_at ?? null]).sort(), rows[t].map((r) => [r.id, r.version, r.deleted_at ?? null]).sort(), t)
  })

  after(async () => {
    if (!mayClean) return
    // Both accounts were empty before, so every row is ours. RLS limits each delete to the account's own rows.
    for (const [client, id] of [[a, userA], [b, userB]] as const) {
      for (const t of [...TABLES].reverse()) await client.from(t).delete().eq('user_id', id)
      const { id: _id, created_at: _created, updated_at: _updated, ...profile } = profiles.get(id)!
      await client.from('profiles').update(profile).eq('id', id)
      await client.auth.signOut({ scope: 'local' })
    }
    await a2.auth.signOut({ scope: 'local' })
  })
})
