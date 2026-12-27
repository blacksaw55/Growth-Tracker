/** Stage 5.2 records through the real store, the real sync engine and the real SQL: two devices, offline edits, and who may read what. */
import assert from 'node:assert/strict'
import { after, describe, it, mock } from 'node:test'
import { createTestDatabase } from './support/pgDatabase'
import { setupStores } from './support/storeHarness'

const USER = '77777777-7777-4777-8777-777777777777'
const OTHER = '88888888-8888-4888-8888-888888888888'
const pg = await createTestDatabase()
await pg.addUser(USER)
await pg.addUser(OTHER)
const h = await setupStores('2026-12-21T03:00:00Z')
const { setStorageNamespace, accountNamespace } = await import('@/services/persistence')
const { useSyncStore } = await import('@/stores/sync')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { journeyMapper } = await import('@/services/cloud/mappers/journey')
const { mapperContext } = await import('@/services/cloud/rows')
const { fullJourney } = await import('./support/challengeData')
const { emptyJourney } = await import('@/types/journey')
const { isJourneyState } = await import('@/services/persistence/validators')
const fakeClient = { channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel: async () => undefined } as never
type Transport = ReturnType<typeof pg.transportFor>['transport']

const NEW_TABLES = ['challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections']
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r)) }

async function device(storage: Map<string, string>, options: { offline?: boolean; wrap?: (t: Transport) => Transport } = {}) {
  h.memory.clear()
  for (const [k, v] of storage) h.memory.set(k, v)
  setStorageNamespace(accountNamespace(USER))
  const conn = pg.transportFor(USER)
  conn.network.offline = options.offline ?? false
  let sync!: ReturnType<typeof useSyncStore>
  const stores = await h.boot(() => {
    sync = useSyncStore()
    sync.activate(USER, fakeClient, options.wrap ? options.wrap(conn.transport) : conn.transport)
    sync.setupPending = false
  })
  const settle = async (until: () => boolean) => {
    for (let i = 0; i < 100; i++) {
      mock.timers.tick(500)
      await flush()
      if (until()) return
    }
    throw new Error(`Did not settle: ${sync.overall}, ${sync.pendingChanges} pending, ${sync.lastError ?? ''}`)
  }
  return { ...stores, sync, conn, synced: () => settle(() => sync.overall === 'synced'), settle, close: async () => { await flush(); mock.timers.tick(1000); await flush(); await sync.deactivate(); return new Map(h.memory) } }
}
const goalInput = { area: 'personal', kind: 'increase', measure: 'manual', ref: '', title: 'Read books', description: '', unit: 'books', startValue: 0, startIsManual: true, startDate: '2026-12-01', priority: 'medium', notes: '', target: 5, targetMax: null, deadline: null } as const
const session = { date: '2026-12-20', time: null, unit: 'cm', values: { chest: 95 }, conditions: '', notes: '' } as const

describe('journey records', () => {
  let one = new Map<string, string>()
  let two = new Map<string, string>()
  after(() => h.reset())

  it('state → rows → state loses nothing', () => {
    const state = { ...emptyJourney(), ...fullJourney() }
    state.photos[0]!.measurementId = 'm1'
    const ctx = mapperContext(USER)
    const rows: Record<string, Record<string, unknown>[]> = {}
    for (const r of journeyMapper.encode(state, ctx)) (rows[r.table] ??= []).push(JSON.parse(JSON.stringify(r.row)))
    const back = journeyMapper.decode(rows, ctx)
    const sorted = (s: typeof state) => JSON.parse(JSON.stringify(s, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toISOString() : v)))
    assert.deepEqual(sorted(back), sorted(state))
    assert.ok(isJourneyState(back))
  })

  it('the store checks what you enter', async () => {
    h.memory.clear()
    setStorageNamespace('')
    const { journey: j } = await h.boot()
    const bad = (r: { ok: boolean }) => assert.equal(r.ok, false)
    bad(j.saveGoal({ ...goalInput, title: ' ' }))
    bad(j.saveGoal({ ...goalInput, target: null }))
    bad(j.saveGoal({ ...goalInput, target: 0 }))
    bad(j.saveMeasurement({ ...session, values: {} }))
    bad(j.saveMeasurement({ ...session, values: { chest: 0 } }))
    bad(j.saveMeasurement({ ...session, date: '2026-12-22' }))
    bad(j.saveMeasurement({ ...session, values: { chest: 500 } }))
    bad(j.saveReflection('2026-12-22', { focus: 'x' }, {}))
    bad(j.saveReflection('2026-12-28', { focus: 'x' }, {}))
    assert.ok(j.saveMeasurement({ ...session, values: { waist: 81 } }).ok, 'one value is enough')
    assert.ok(j.saveGoal(goalInput).ok)
    const id = j.goals[0]!.id
    assert.ok(j.saveGoal({ ...goalInput, target: 9 }, id).ok)
    assert.deepEqual([j.goals[0]!.original.target, j.goals[0]!.history['2026-12-21']!.target], [5, 9])
    bad(j.saveGoal({ ...goalInput, kind: 'complete' }, id))
    bad(j.logGoalProgress(id, '2026-12-22', 1))
    j.saveReviewDraft('day-7', 'milestone', 7, { notes: 'draft' })
    assert.equal(j.reviewFor('day-7')!.reviewedAt, null, 'a draft is not a review')
    bad(j.completeReview('day-60', 'milestone', 60, {}, { takenAt: '', from: '2026-11-02', to: '2026-12-31', metrics: {}, goalsAchieved: [] }))
    // Saved, and there again after a reload.
    await h.save()
    await h.save()
    const again = await h.boot()
    assert.deepEqual([again.journey.goals.length, again.journey.measurements.length, again.journey.reviews.length], [1, 1, 1])
  })

  it('device 1 → database → device 2', async () => {
    const { createDefaultPreferences } = await import('@/stores/preferences')
    const [learning, fitness, nutrition] = [await import('@/stores/learning'), await import('@/stores/fitness'), await import('@/stores/nutrition')]
    await writeIntoAccount(pg.transportFor(USER).transport, USER, { preferences: createDefaultPreferences(), learning: learning.createInitialState(), 'daily-log': {}, fitness: fitness.createInitialState(), nutrition: nutrition.createInitialState(), weight: { entries: [] }, journey: emptyJourney() }, { includeProfile: true, source: 'defaults' })
    const a = await device(new Map())
    assert.ok(a.journey.saveGoal(goalInput).ok)
    const m = a.journey.saveMeasurement(session)
    assert.ok(a.journey.addPhoto({ date: '2026-12-20', view: 'front', label: '', caption: '', notes: '', measurementId: m.id!, fileId: '00000000-0000-4000-8000-000000000001', width: 10, height: 20, bytes: 5, hash: 'h' }).ok)
    assert.ok(a.journey.saveReflection('2026-12-14', { wentWell: 'Good week' }, { focus: 4 }).ok)
    a.journey.saveReviewDraft('day-1', 'milestone', 1, { notes: 'Start' })
    await a.synced()
    one = await a.close()
    const b = await device(new Map())
    await b.synced()
    assert.deepEqual([b.journey.goals.length, b.journey.measurements[0]!.values, b.journey.photos[0]!.measurementId, b.journey.reflections[0]!.answers, b.journey.reviews[0]!.answers], [1, { chest: 95 }, m.id, { wentWell: 'Good week' }, { notes: 'Start' }])
    two = await b.close()
  })

  it('offline writing survives refreshes and arrives once; both devices’ edits are kept', async () => {
    const offline = await device(one, { offline: true })
    assert.equal(offline.journey.status, 'ready')
    assert.ok(offline.journey.saveReflection('2026-12-07', { learned: 'Typed offline' }, {}).ok)
    assert.ok(offline.journey.logGoalProgress(offline.journey.goals[0]!.id, '2026-12-20', 2).ok)
    await flush()
    mock.timers.tick(1000)
    await flush()
    assert.notEqual(offline.sync.overall, 'synced')
    one = await offline.close()
    // Meanwhile the other device writes something else.
    const other = await device(two)
    assert.ok(other.journey.saveMeasurement({ ...session, date: '2026-12-21', values: { chest: 95.5 } }).ok)
    await other.synced()
    two = await other.close()
    for (let i = 0; i < 3; i++) one = await (await device(one, { offline: true })).close()
    const back = await device(one)
    await back.synced()
    assert.deepEqual([back.journey.reflections.length, back.journey.measurements.length, back.journey.goals[0]!.progress], [2, 2, { '2026-12-20': 2 }])
    one = await back.close()
    const b = await device(two)
    await b.synced()
    assert.equal(b.journey.reflectionFor('2026-12-07')!.answers.learned, 'Typed offline')
    two = await b.close()
    const [n] = await pg.as<{ r: number; m: number }>(USER, 'select (select count(*)::int from public.weekly_reflections) r, (select count(*)::int from public.body_measurements) m')
    assert.deepEqual(n, { r: 2, m: 2 })
  })

  it('deleting a measurement keeps the photo, on every device', async () => {
    const a = await device(one)
    await a.synced()
    a.journey.deleteMeasurement(a.journey.photos[0]!.measurementId!)
    await a.synced()
    one = await a.close()
    const b = await device(two)
    await b.synced()
    assert.deepEqual([b.journey.photos.length, b.journey.photos[0]!.measurementId, b.journey.measurements.length], [1, null, 1])
    two = await b.close()
  })

  it('a server without the new tables: records wait, are shown as unsent, and go up after the update', async () => {
    // What an older server answers: it doesn't know the tables.
    const old = (t: Transport): Transport => ({
      push: (changes) => { assert.ok(!changes.some((c) => NEW_TABLES.includes(c.table)), 'never sent to a server without them'); return t.push(changes) },
      pull: async (since, tables) => {
        const known = (tables ?? []).filter((x) => !NEW_TABLES.includes(x))
        const result = (await t.pull(since, known)) as { missing?: string[] }
        return { ...result, missing: [...(result.missing ?? []), ...(tables ?? []).filter((x) => NEW_TABLES.includes(x))] } as never
      },
    })
    const fresh = [...one].filter(([k]) => !k.includes('cloud:journey'))
    const a = await device(new Map(fresh), { wrap: old })
    assert.ok(a.journey.saveReflection('2026-11-30', { notes: 'Before the update' }, {}).ok)
    await a.settle(() => a.sync.pendingChanges > 0)
    assert.notEqual(a.sync.overall, 'synced', 'never claims to be synced')
    one = await a.close()
    const after = await device(one)
    await after.synced()
    assert.ok(after.journey.reflectionFor('2026-11-30'))
    one = await after.close()
    assert.equal((await pg.as(USER, `select 1 from public.weekly_reflections where week_start = '2026-11-30' and deleted_at is null`)).length, 1)
  })
})

describe('who may read what', () => {
  it('another account can’t read, change, delete or link to these records', async () => {
    for (const t of NEW_TABLES) {
      assert.ok((await pg.as(USER, `select 1 from public.${t}`)).length > 0, t)
      assert.equal((await pg.as(OTHER, `select 1 from public.${t}`)).length, 0, t)
      assert.equal((await pg.as(OTHER, `update public.${t} set version = 99 returning 1`)).length, 0, t)
      assert.equal((await pg.as(OTHER, `delete from public.${t} returning 1`)).length, 0, t)
      await assert.rejects(pg.as(null, `select 1 from public.${t}`), /permission denied/, t)
    }
    const [m] = await pg.as<{ id: string }>(USER, 'select id from public.body_measurements limit 1')
    await assert.rejects(pg.as(OTHER, `insert into public.progress_photos (client_id, taken_on, view, measurement_id, file_id, width, height, byte_size) values ('x', '2026-12-01', 'front', $1, gen_random_uuid(), 1, 1, 1)`, [m!.id]), /foreign key/)
    await assert.rejects(pg.as(OTHER, `insert into public.weekly_reflections (user_id, client_id, week_start) values ($1, 'x', '2026-12-07')`, [USER]), /row-level security/)
  })

  it('photo files: a private bucket, and only the owner’s own folder', async () => {
    const [bucket] = (await pg.db.query<Record<string, unknown>>(`select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = 'progress-photos'`)).rows
    assert.deepEqual(bucket, { public: false, size: 5242880, types: ['image/jpeg'] })
    const file = '00000000-0000-4000-8000-000000000001'
    const put = (as: string | null, name: string) => pg.as(as, `insert into storage.objects (bucket_id, name) values ('progress-photos', $1) returning name`, [name])
    await put(USER, `${USER}/${file}.jpg`)
    await put(USER, `${USER}/${file}-thumb.jpg`)
    for (const [who, name] of [[OTHER, `${USER}/${file.replace(/1$/, '2')}.jpg`], [null, `${USER}/${file.replace(/1$/, '3')}.jpg`], [USER, `${file}.jpg`], [USER, `${USER}/x/${file}.jpg`], [USER, `${USER}/holiday.jpg`], [USER, `${USER}/${file}.png`]] as const) await assert.rejects(put(who, name), /row-level security/, name)
    assert.equal((await pg.as(USER, 'select 1 from storage.objects')).length, 2)
    for (const who of [OTHER, null]) {
      assert.equal((await pg.as(who, 'select 1 from storage.objects')).length, 0)
      assert.equal((await pg.as(who, 'delete from storage.objects returning 1')).length, 0)
      assert.equal((await pg.as(who, `update storage.objects set name = 'x' returning 1`)).length, 0)
    }
    assert.equal((await pg.as(USER, 'delete from storage.objects returning 1')).length, 2)
  })
})
