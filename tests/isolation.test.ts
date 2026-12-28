/**
 * Two accounts on an isolated database: a real PostgreSQL inside this test with every migration and
 * security rule, never Supabase. The same attacks as tests/live/security.live.ts, on every synced table.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import type { ServerRow, SyncTable } from '@/services/cloud/rows'
import type { JourneyState } from '@/types/journey'
import { fullJourney } from './support/challengeData'
import { useTestProject } from './support/liveTarget'
import { createTestDatabase } from './support/pgDatabase'
import { useRealistically } from './support/realisticUse'
import { setupStores } from './support/storeHarness'

const h = await setupStores('2026-12-21T03:00:00Z')
const s = await h.boot()
const { SYNC_TABLES } = await import('@/services/cloud/rows')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { collectTrackerData } = await import('@/services/cloud/exportData')
await useRealistically(h, s)
const source = collectTrackerData(s)
source.journey = JSON.parse(JSON.stringify({ ...source.journey, ...fullJourney() })) as JourneyState
source.journey.photos[0]!.measurementId = source.journey.measurements[0]!.id
h.reset()
// The database runs outside the stores' browser stand-in.
for (const name of ['window', 'document', 'localStorage']) Reflect.deleteProperty(globalThis, name)

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const TABLES = SYNC_TABLES.filter((t) => t !== 'profiles')
const code = (p: Promise<unknown>) => p.then(() => 'accepted', (e: { code?: string }) => e.code ?? String(e))

describe('two accounts, every table', () => {
  let t!: Awaited<ReturnType<typeof createTestDatabase>>
  let rows!: Record<SyncTable, ServerRow[]>
  const pull = async (user: string) => (await t.transportFor(user).transport.pull(null, [...SYNC_TABLES])).tables as Record<SyncTable, ServerRow[]>
  const push = (user: string, change: Record<string, unknown>) => t.as<{ r: { applied: unknown[] } }>(user, 'select public.sync_push($1::jsonb) as r', [JSON.stringify([change])])

  before(async () => {
    t = await createTestDatabase()
    await t.addUser(A)
    await t.addUser(B)
    const { transport } = t.transportFor(A)
    await writeIntoAccount(transport, A, source, { includeProfile: true, source: 'device_import' })
    assert.equal((await writeIntoAccount(transport, A, source, { includeProfile: false, source: 'device_import' })).added, 0, 'importing again adds nothing')
    rows = await pull(A)
    assert.deepEqual(SYNC_TABLES.filter((x) => !rows[x].length), [], 'every table has rows of A')
  })
  after(() => t.close())

  it('B can’t read, change, delete, overwrite or plant rows of A', async () => {
    const seen = await pull(B)
    for (const table of TABLES) assert.equal(seen[table].length, 0, `${table}: sync shows B nothing`)
    for (const table of SYNC_TABLES) {
      const row = rows[table][0]!
      assert.deepEqual(await t.as(B, `select id from public.${table} where id = $1`, [row.id]), [], `${table}: read`)
      assert.deepEqual(await t.as(B, `update public.${table} set version = 999 where id = $1 returning id`, [row.id]), [], `${table}: change`)
      const del = t.as(B, `delete from public.${table} where id = $1 returning id`, [row.id])
      if (table === 'profiles') assert.equal(await code(del), '42501', 'profiles: nobody may delete')
      else assert.deepEqual(await del, [], `${table}: delete`)
      const pushed = await push(B, { table, id: row.id, base_version: row.version, row: {} }).catch(() => null)
      assert.ok(!pushed || pushed[0]!.r.applied.length === 0, `${table}: overwrite through sync`)
      if (table === 'profiles') continue
      const planted = JSON.stringify({ ...row, id: randomUUID(), client_id: 'planted' })
      assert.equal(await code(t.as(B, `insert into public.${table} select * from jsonb_populate_record(null::public.${table}, $1::jsonb)`, [planted])), '42501', `${table}: plant a row as A`)
    }
  })

  it('B’s rows can’t point at rows of A', async () => {
    const links: [SyncTable, string][] = [
      ['learning_sessions', 'topic_id'], ['template_exercises', 'template_id'], ['workout_schedule', 'template_id'], ['workout_sessions', 'template_id'], ['exercises', 'workout_session_id'],
      ['exercise_sets', 'exercise_id'], ['meal_template_items', 'template_id'], ['weekly_meal_plan', 'template_id'], ['meal_food_logs', 'meal_id'], ['progress_photos', 'measurement_id'],
    ]
    for (const [table, column] of links) {
      const original = rows[table].find((r) => (r as Record<string, unknown>)[column]) as Record<string, unknown> | undefined
      assert.ok(original, `${table}.${column}: the sample data uses this link`)
      const { id: _id, user_id: _user, version: _version, updated_at: _updated, ...copy } = original
      assert.equal(await code(push(B, { table, id: randomUUID(), base_version: null, row: { ...copy, client_id: 'cross-user' } })), '23503', `${table}.${column}`)
    }
  })

  it('a visitor is refused on every table and function', async () => {
    for (const table of SYNC_TABLES) assert.equal(await code(t.as(null, `select id from public.${table} limit 1`)), '42501', table)
    assert.equal(await code(t.as(null, 'select public.sync_pull(null, null)')), '42501')
    assert.equal(await code(t.as(null, `select public.sync_push('[]'::jsonb)`)), '42501')
  })

  it('after all of that, A’s rows are exactly as they were', async () => assert.deepEqual(await pull(A), rows))
})

it('the live tests never run on the live site’s project, or on the app’s own', () => {
  const users = { TEST_USER_A_EMAIL: 'a', TEST_USER_A_PASSWORD: 'a', TEST_USER_B_EMAIL: 'b', TEST_USER_B_PASSWORD: 'b' }
  assert.match(useTestProject({ ...users, VITE_SUPABASE_URL: 'https://app.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })!, /no separate test project/)
  assert.match(useTestProject({ ...users, TEST_SUPABASE_URL: 'https://fdktesqkmbxcdwktefsp.supabase.co', TEST_SUPABASE_ANON_KEY: 'k' })!, /live site/)
  assert.match(useTestProject({ ...users, TEST_SUPABASE_URL: 'https://app.supabase.co', TEST_SUPABASE_ANON_KEY: 'k', VITE_SUPABASE_URL: 'https://APP.supabase.co/' })!, /your app uses/)
  const env: Record<string, string | undefined> = { ...users, TEST_SUPABASE_URL: 'https://test.supabase.co', TEST_SUPABASE_ANON_KEY: 't', VITE_SUPABASE_URL: 'https://app.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' }
  assert.equal(useTestProject(env), null)
  assert.equal(env.VITE_SUPABASE_URL, 'https://test.supabase.co')
})
