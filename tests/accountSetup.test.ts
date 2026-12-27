/**
 * First sign-in: importing this device's Preview data, or seeding defaults,
 * against real PostgreSQL (all migrations, RLS, sync_push / sync_pull).
 */
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'
import { createTestDatabase } from './support/pgDatabase'

const USER_A = '33333333-3333-4333-8333-333333333333'
const USER_B = '44444444-4444-4444-8444-444444444444'
const USER_C = '55555555-5555-4555-8555-555555555555'
const pg = await createTestDatabase()
for (const id of [USER_A, USER_B, USER_C]) await pg.addUser(id)

const h = await setupStores('2026-12-21T03:00:00Z')
const s = await h.boot()
const { writeIntoAccount, accountState, summarize, hasProgress, backupFile, decideSetup } = await import('@/services/cloud/accountSetup')
const { createCloudSync } = await import('@/services/cloud/engine')
const { MAPPERS } = await import('@/services/cloud/mappers')
const { mapperContext } = await import('@/services/cloud/rows')
const { createInitialState: freshLearning } = await import('@/stores/learning')
const { createInitialState: freshFitness } = await import('@/stores/fitness')
const { createInitialState: freshNutrition } = await import('@/stores/nutrition')
const { createDefaultPreferences } = await import('@/stores/preferences')
const { friendlyAuthError } = await import('@/stores/auth')

type Data = Parameters<typeof writeIntoAccount>[2]
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const count = async (userId: string, table: string) => (await pg.as<{ n: number }>(userId, `select count(*)::int n from public.${table}`))[0]?.n ?? -1

/** What a new device would load for the account (decoded from the server). */
async function loadAccount(userId: string): Promise<Data> {
  const out: Record<string, unknown> = {}
  for (const key of ['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight', 'journey'] as const) {
    let state: unknown = null
    const engine = createCloudSync({
      store: key,
      mapper: MAPPERS[key] as never,
      ctx: mapperContext(userId),
      transport: pg.transportFor(userId).transport,
      cache: { load: () => null, save: () => undefined, loadPending: () => null, savePending: () => undefined, clear: () => undefined },
      getState: () => state as never,
      applyState: (next) => void (state = clone(next)),
    })
    await engine.start(false)
    out[key] = state
  }
  return out as unknown as Data
}

const defaults = (): Data => ({
  preferences: createDefaultPreferences(),
  learning: freshLearning(),
  'daily-log': {},
  fitness: freshFitness(),
  nutrition: freshNutrition(),
  weight: { entries: [] },
  journey: { goals: [], reviews: [], measurements: [], photos: [], reflections: [] },
})

let preview: Data

describe('first sign-in: import or start fresh', () => {
  before(async () => {
    // Realistic Preview data, from the real stores.
    const [topic, second] = s.learning.topics
    s.learning.setTopicCompleted(topic!.id, true)
    s.learning.logStudyTime(second!.id, 45, '2026-12-21')
    assert.ok(s.learning.addTopic({ month: 1, week: 1, title: 'My custom topic', description: '', estimatedMinutes: 30, priority: 'medium', guide: { objectives: ['Learn it'], concepts: [], resources: [], exercises: [], interviewQuestions: [], outcome: '', completionCriteria: ['Done'] } } as never).ok)
    s.learning.saveSchedule(s.learning.schedule.filter((slot) => slot.weekday !== 1))
    s.fitness.startWorkout()
    const session = s.fitness.activeSession!
    s.fitness.updateSet(session.id, session.exercises[0]!.id, session.exercises[0]!.sets[0]!.id, { weightKg: 40, reps: 10, done: true })
    s.fitness.finishWorkout(session.id)
    s.nutrition.setMealCompleted('breakfast', true)
    s.nutrition.addWater(250)
    s.nutrition.setMealNote('2026-12-21', 'dinner', 'Dal was watery')
    s.weight.addEntry('2026-12-21', 71.3, 'morning')
    s.dashboard.setScheduleItemCompleted('wake', true)
    s.preferences.setGoals({ ...s.preferences.goals, proteinTargetG: 110 })
    await h.save()
    await h.save()
    preview = Object.fromEntries((['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight'] as const).map((k) => [k, JSON.parse(h.memory.get(`my-growth-tracker:${k}`)!).data])) as unknown as Data
    h.reset()
  })

  it('summarises what this device holds before asking', () => {
    const summary = summarize(preview)
    assert.ok(hasProgress(summary))
    assert.deepEqual([summary.topicsCompleted, summary.customTopics, summary.workouts, summary.waterEntries, summary.weighIns, summary.notes], [1, 1, 1, 1, 1, 1])
    const file = backupFile(preview, 'preview-backup')
    assert.match(file.name, /^my-growth-tracker-preview-backup-\d{4}-\d{2}-\d{2}\.json$/)
    assert.deepEqual(JSON.parse(file.contents).data, preview, 'the backup is complete')
  })

  it('a new account is not initialised and nothing is written before the choice', async () => {
    const state = await accountState(pg.transportFor(USER_A).transport)
    assert.deepEqual([state.initialized, state.hasRows], [false, false])
    assert.equal(await count(USER_A, 'learning_topics'), 0)
  })

  it('an interrupted import leaves the account unmarked, and retrying finishes it without duplicates', async () => {
    const { transport } = pg.transportFor(USER_A)
    let pushes = 0
    const flaky = {
      pull: transport.pull,
      push: async (changes: never[]) => {
        pushes += 1
        if (pushes === 2) throw new TypeError('Failed to fetch')
        return transport.push(changes)
      },
    }
    // Big enough for several batches: add many study sessions.
    const big = clone(preview)
    for (let i = 0; i < 500; i++) big.learning.sessions.push({ id: `bulk-${i}`, topicId: big.learning.topics[1]!.id, date: '2026-12-20', startedAt: '2026-12-20T10:00:00.000Z', durationSeconds: 60, source: 'manual' })
    await assert.rejects(writeIntoAccount(flaky, USER_A, big, { includeProfile: true, source: 'device_import' }))
    let state = await accountState(transport)
    assert.equal(state.initialized, false, 'not marked after a failure')
    assert.ok(state.hasRows, 'the first batch did arrive')

    const result = await writeIntoAccount(transport, USER_A, big, { includeProfile: true, source: 'device_import' })
    assert.ok(result.verified > 0)
    state = await accountState(transport)
    assert.deepEqual([state.initialized, state.source], [true, 'device_import'])
    assert.equal(await count(USER_A, 'learning_sessions'), big.learning.sessions.length)
    assert.equal(await count(USER_A, 'learning_topics'), big.learning.topics.length)
    preview = big
  })

  it('running the import again adds nothing (idempotent)', async () => {
    const before = await count(USER_A, 'learning_sessions')
    const result = await writeIntoAccount(pg.transportFor(USER_A).transport, USER_A, preview, { includeProfile: false, source: 'device_import' })
    assert.equal(result.added, 0)
    assert.equal(await count(USER_A, 'learning_sessions'), before)
  })

  it('the imported account loads on another device exactly as the source, with relationships and history', async () => {
    const loaded = await loadAccount(USER_A)
    assert.deepEqual(clone(loaded.learning), clone(preview.learning))
    assert.deepEqual(clone(loaded.fitness), clone(preview.fitness))
    assert.deepEqual(clone(loaded.weight), clone(preview.weight))
    assert.deepEqual(clone(loaded['daily-log']), clone(preview['daily-log']))
    assert.equal(loaded.preferences.proteinTargetG, 110)
    assert.deepEqual(loaded.learning.scheduleHistory, preview.learning.scheduleHistory, 'Stage 3.1 study history kept')
    const session = loaded.fitness.sessions[0]!
    assert.equal(session.exercises[0]!.sets[0]!.weightKg, 40, 'session → exercise → set relationship kept')
    const day = loaded.nutrition.days['2026-12-21']!
    assert.equal(day.mealNotes.dinner, 'Dal was watery')
    assert.equal(day.water.length, 1)
  })

  it('start fresh: seeds the defaults once — again on another device adds nothing and keeps customisations', async () => {
    const { transport } = pg.transportFor(USER_B)
    await writeIntoAccount(transport, USER_B, defaults(), { includeProfile: true, source: 'defaults' })
    const topics = await count(USER_B, 'learning_topics')
    assert.equal(topics, defaults().learning.topics.length)
    // Customise on "device 1", then "device 2" also runs the fresh set-up.
    await pg.as(USER_B, `update public.learning_topics set notes = 'mine' where client_id = 'm1-w1-closures'`)
    await writeIntoAccount(transport, USER_B, defaults(), { includeProfile: false, source: 'defaults' })
    assert.equal(await count(USER_B, 'learning_topics'), topics)
    const [row] = await pg.as<{ notes: string }>(USER_B, `select notes from public.learning_topics where client_id = 'm1-w1-closures'`)
    assert.equal(row?.notes, 'mine', 'customisation kept')
  })

  it('progress on both devices: "add this device’s records" keeps the account, adds what’s missing, and takes newer edits', async () => {
    const { transport } = pg.transportFor(USER_C)
    // The account (from the phone) has defaults plus one weigh-in.
    const phone = defaults()
    phone.weight.entries.push({ id: 'w-phone', date: '2026-12-20', weightKg: 71, note: 'phone', createdAt: '2026-12-20T02:00:00.000Z', updatedAt: '2026-12-20T02:00:00.000Z' })
    await writeIntoAccount(transport, USER_C, phone, { includeProfile: true, source: 'defaults' })
    // The laptop's Preview data: a completed topic (newer) and its own weigh-in.
    const laptop = clone(preview)
    const result = await writeIntoAccount(transport, USER_C, laptop, { includeProfile: false, source: 'device_import', overlap: 'newer' })
    assert.ok(result.added > 0)
    const loaded = await loadAccount(USER_C)
    const ids = loaded.weight.entries.map((e) => e.id).sort()
    assert.ok(ids.includes('w-phone') && ids.some((id) => id !== 'w-phone'), 'both weigh-ins kept')
    const completed = loaded.learning.topics.filter((t) => t.completedAt).length
    assert.equal(completed, laptop.learning.topics.filter((t) => t.completedAt).length, 'the laptop’s completed topic replaced the untouched default')
    assert.equal(loaded.preferences.proteinTargetG, 120, 'account settings kept (the laptop had 110)')
  })

  it('import into an account with conflicting records (audit reproduction): no unique-rule failure, nothing discarded', async () => {
    const USER_D = '88888888-8888-4888-8888-888888888888'
    await pg.addUser(USER_D)
    const { transport } = pg.transportFor(USER_D)
    // The account, set up on the phone with defaults and then used there.
    const phone = defaults()
    phone.weight.entries.push({ id: 'w-phone', date: '2026-12-21', weightKg: 71, note: 'phone', createdAt: '2026-12-21T02:00:00.000Z', updatedAt: '2026-12-21T02:00:00.000Z' })
    phone.fitness.sessions.push({ id: 'phone-workout', date: '2026-12-21', templateId: 'upper-a', title: 'Upper Body A', status: 'in_progress', startedAt: '2026-12-21T06:00:00.000Z', finishedAt: null, runningSince: 1797000000000, activeMs: 0, exercises: [], notes: '', quick: false, updatedAt: '2026-12-21T06:00:00.000Z' })
    phone.nutrition.days['2026-12-21'] = clone(preview.nutrition.days['2026-12-21']!)
    phone.nutrition.days['2026-12-21']!.logs = { breakfast: { status: 'done', items: null, updatedAt: '2026-12-21T03:30:00.000Z' } }
    phone.nutrition.days['2026-12-21']!.notes = { digestion: 'phone: fine', availability: '' }
    phone.nutrition.days['2026-12-21']!.mealNotes = {}
    phone.nutrition.grocery['2026-12-21'] = { purchased: ['milk'], adjustments: {} }
    await writeIntoAccount(transport, USER_D, phone, { includeProfile: true, source: 'defaults' })

    // This laptop's Preview data: same date, different weigh-in; its own active workout; notes; grocery.
    const laptop = clone(preview)
    laptop.weight.entries = [{ id: 'w-laptop', date: '2026-12-21', weightKg: 71.4, note: 'laptop', createdAt: '2026-12-21T02:10:00.000Z', updatedAt: '2026-12-21T02:10:00.000Z' }]
    laptop.fitness.sessions.push({ id: 'laptop-workout', date: '2026-12-21', templateId: 'lower-a', title: 'Lower Body A', status: 'in_progress', startedAt: '2026-12-21T06:05:00.000Z', finishedAt: null, runningSince: 1797000300000, activeMs: 0, exercises: [], notes: '', quick: false, updatedAt: '2026-12-21T06:05:00.000Z' })
    laptop.nutrition.days['2026-12-21']!.notes = { digestion: 'laptop: bloated', availability: 'no paneer' }
    laptop.nutrition.grocery['2026-12-21'] = { purchased: ['paneer'], adjustments: { milk: 2000 } }

    const result = await writeIntoAccount(transport, USER_D, laptop, { includeProfile: false, source: 'device_import', overlap: 'newer' })
    assert.ok(result.notes.some((n) => /Weigh-in on 2026-12-21/.test(n)), 'the weigh-in clash is explained')
    assert.ok(result.notes.some((n) => /in progress/.test(n)), 'the workout clash is explained')

    const loaded = await loadAccount(USER_D)
    // One weigh-in for the date; the laptop's value and note kept in its note.
    const weighIns = loaded.weight.entries.filter((e) => e.date === '2026-12-21')
    assert.equal(weighIns.length, 1)
    assert.match(weighIns[0]!.note, /phone/)
    assert.match(weighIns[0]!.note, /71\.4 kg/)
    assert.match(weighIns[0]!.note, /laptop/)
    // Exactly one active workout; the laptop's is kept, finished.
    assert.equal(loaded.fitness.sessions.filter((x) => x.status === 'in_progress').length, 1)
    assert.equal(loaded.fitness.sessions.find((x) => x.id === 'laptop-workout')?.status, 'completed')
    // Meal ticked on the phone stays ticked; the laptop's dinner note arrives; both digestion notes kept.
    const day = loaded.nutrition.days['2026-12-21']!
    assert.equal(day.logs.breakfast?.status, 'done')
    assert.equal(day.mealNotes.dinner, 'Dal was watery')
    assert.match(day.notes.digestion, /phone: fine/)
    assert.match(day.notes.digestion, /laptop: bloated/)
    assert.equal(day.notes.availability, 'no paneer')
    // Grocery: both purchases and the laptop's quantity.
    const week = loaded.nutrition.grocery['2026-12-21']!
    assert.deepEqual([...week.purchased].sort(), ['milk', 'paneer'])
    assert.equal(week.adjustments.milk, 2000)

    // Running it again is safe: nothing new, no repeated notes.
    const again = await writeIntoAccount(transport, USER_D, laptop, { includeProfile: false, source: 'device_import', overlap: 'newer' })
    assert.equal(again.added, 0)
    const reloaded = await loadAccount(USER_D)
    assert.equal(reloaded.weight.entries.filter((e) => e.date === '2026-12-21')[0]!.note, weighIns[0]!.note, 'note not repeated')
    assert.equal(reloaded.fitness.sessions.length, loaded.fitness.sessions.length)
  })

  it('accounts stay separate', async () => {
    assert.equal(await count(USER_B, 'weight_history'), 0)
    assert.equal(await count(USER_C, 'learning_sessions') > 0, true)
    assert.equal((await pg.as<{ n: number }>(USER_B, `select count(*)::int n from public.learning_sessions where user_id = '${USER_A}'`))[0]?.n, 0)
  })

  it('start-up decision: confirmed new account, set-up account (one small request), Preview data to decide, and every failure is “unknown”', async () => {
    const NEW = '99999999-9999-4999-8999-999999999999'
    await pg.addUser(NEW)
    const spy = (userId: string) => {
      const { transport } = pg.transportFor(userId)
      const calls: string[][] = []
      return { calls, transport: { push: transport.push, pull: (since: string | null, tables: readonly string[]) => (calls.push([...tables]), transport.pull(since, tables as never)) } }
    }
    const fresh = spy(NEW)
    const d1 = await decideSetup(fresh.transport, { previewDataOnDevice: false, decided: false })
    assert.equal(d1.kind, 'needs-setup')
    assert.equal(d1.kind === 'needs-setup' && d1.initialized, false)

    const done = spy(USER_A)
    assert.deepEqual(await decideSetup(done.transport, { previewDataOnDevice: false, decided: false }), { kind: 'ready' })
    assert.deepEqual(done.calls, [['profiles']], 'an initialised account reads only its profile row')
    assert.equal((await decideSetup(done.transport, { previewDataOnDevice: true, decided: false })).kind, 'needs-setup', 'Preview data here and no choice yet')
    assert.deepEqual(await decideSetup(done.transport, { previewDataOnDevice: true, decided: true }), { kind: 'ready' })

    const offline = pg.transportFor(USER_A)
    offline.network.offline = true
    const d2 = await decideSetup(offline.transport, { previewDataOnDevice: false, decided: false })
    assert.deepEqual([d2.kind, d2.kind === 'unknown' && d2.reason], ['unknown', 'offline'])
    const expired = { push: offline.transport.push, pull: async () => Promise.reject({ code: 'PGRST301', message: 'JWT expired' }) }
    const d3 = await decideSetup(expired, { previewDataOnDevice: false, decided: false })
    assert.deepEqual([d3.kind, d3.kind === 'unknown' && d3.reason], ['unknown', 'auth'])
    const failing = { push: offline.transport.push, pull: async () => Promise.reject({ code: 'XX000', message: 'internal error' }) }
    const d4 = await decideSetup(failing, { previewDataOnDevice: false, decided: false })
    assert.deepEqual([d4.kind, d4.kind === 'unknown' && d4.reason], ['unknown', 'error'])
    const noProfile = { push: offline.transport.push, pull: async () => ({ server_time: new Date().toISOString(), tables: { profiles: [] } }) }
    assert.equal((await decideSetup(noProfile, { previewDataOnDevice: false, decided: false })).kind, 'unknown', 'a missing profile is never treated as a new account')
    // Nothing was written for the brand-new account while deciding.
    assert.equal(await count(NEW, 'learning_topics'), 0)
  })

  it('auth errors read plainly', () => {
    assert.match(friendlyAuthError({ message: 'Invalid login credentials' }), /don’t match/)
    assert.match(friendlyAuthError({ message: 'Email not confirmed' }), /confirm your email/)
    assert.match(friendlyAuthError({ message: 'User already registered' }), /already exists/)
    assert.match(friendlyAuthError({ message: 'Failed to fetch' }), /connection/)
    assert.match(friendlyAuthError({ message: 'Email link is invalid or has expired' }), /expired/)
  })

  after(() => h.reset())
})
