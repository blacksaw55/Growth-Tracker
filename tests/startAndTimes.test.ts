/** The sign-in page comes first when signed out, and the old default meal times move once. */
import assert from 'node:assert/strict'
import { after, describe, it, mock } from 'node:test'
import { createTestDatabase } from './support/pgDatabase'
import { setupStores } from './support/storeHarness'

const USER = '88888888-8888-4888-8888-888888888888'
const pg = await createTestDatabase()
await pg.addUser(USER, 'Test')
const h = await setupStores('2026-12-21T03:00:00Z')
const { signedOutRedirect } = await import('@/router/signedOutStart')
const { retimeOldDefaults, createDefaultSlots } = await import('@/data/mealPlan')
const { setStorageNamespace, accountNamespace } = await import('@/services/persistence')
const { useSyncStore } = await import('@/stores/sync')
const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
const { createInitialState: freshLearning } = await import('@/stores/learning')
const { createInitialState: freshFitness } = await import('@/stores/fitness')
const { createInitialState: freshNutrition } = await import('@/stores/nutrition')
const { createDefaultPreferences } = await import('@/stores/preferences')

const flush = () => new Promise<void>((r) => setImmediate(r))
const fakeClient = { channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel: async () => undefined } as never
type Stores = Awaited<ReturnType<typeof h.boot>>
const time = (s: Stores, id: string) => s.nutrition.slots.find((x) => x.id === id)?.time

describe('signed-out start page', () => {
  const page = { name: 'dashboard', meta: {} }
  const signedOut = { configured: true, mode: 'preview', previewChosen: false } as const
  it('opens sign-in first for tracker pages', () => assert.deepEqual(signedOutRedirect(page, signedOut), { name: 'login' }))
  it('opens the tracker once Preview was chosen, when signed in, or without accounts set up', () => {
    assert.equal(signedOutRedirect(page, { ...signedOut, previewChosen: true }), null)
    assert.equal(signedOutRedirect(page, { ...signedOut, mode: 'account' }), null)
    assert.equal(signedOutRedirect(page, { ...signedOut, configured: false }), null)
  })
  it('never redirects the sign-in pages themselves; welcome needs an account', () => {
    assert.equal(signedOutRedirect({ name: 'login', meta: { bare: true } }, signedOut), null)
    assert.deepEqual(signedOutRedirect({ name: 'welcome', meta: { bare: true } }, { ...signedOut, previewChosen: true }), { name: 'login' })
  })
})

describe('old default meal times', () => {
  after(() => h.reset())
  const MARKER = 'meal-times-moved'

  it('moves only times that are still the old default', () => {
    const slots = createDefaultSlots().map((s) => (s.id === 'pre_workout' ? { ...s, time: '06:00' } : s.id === 'breakfast' ? { ...s, time: '09:00' } : s))
    const moved = retimeOldDefaults(slots)
    assert.equal(moved.find((s) => s.id === 'pre_workout')?.time, '06:10')
    assert.equal(moved.find((s) => s.id === 'breakfast')?.time, '09:00')
  })

  it('Preview: saved old times move once, today follows, and a time set back afterwards stays', async () => {
    let s = await h.boot()
    s.nutrition.setSlotTime('pre_workout', '06:00')
    s.nutrition.setSlotTime('breakfast', '08:30')
    await h.save()
    h.memory.delete(`my-growth-tracker:${MARKER}`) // as saved by the previous version
    s = await h.boot()
    assert.deepEqual([time(s, 'pre_workout'), time(s, 'breakfast')], ['06:10', '08:45'])
    assert.equal(s.nutrition.todayMeals.find((m) => m.slotId === 'pre_workout')?.time, '06:10')
    s.nutrition.setSlotTime('pre_workout', '06:00')
    await h.save()
    s = await h.boot()
    assert.equal(time(s, 'pre_workout'), '06:00')
  })

  it('account: waits for the server, keeps a time changed on another device, and syncs the move', async () => {
    const open = async (offline = false) => {
      const conn = pg.transportFor(USER)
      conn.network.offline = offline
      let sync!: ReturnType<typeof useSyncStore>
      setStorageNamespace(accountNamespace(USER))
      const stores = await h.boot(() => {
        sync = useSyncStore()
        sync.activate(USER, fakeClient, conn.transport)
        sync.setupPending = false
      })
      const settle = async () => {
        for (let i = 0; i < 40; i++) {
          mock.timers.tick(500)
          for (let j = 0; j < 10; j++) await flush()
        }
      }
      await settle()
      return { ...stores, sync, network: conn.network, settle }
    }
    const marker = `my-growth-tracker:${accountNamespace(USER)}${MARKER}`
    await writeIntoAccount(
      pg.transportFor(USER).transport,
      USER,
      { preferences: createDefaultPreferences(), learning: freshLearning(), 'daily-log': {}, fitness: freshFitness(), nutrition: freshNutrition(), weight: { entries: [] }, journey: { goals: [], reviews: [], measurements: [], photos: [], reflections: [] } },
      { includeProfile: true, source: 'defaults' },
    )
    h.memory.clear()
    const laptop = await open()
    assert.ok(laptop.nutrition.setSlotTime('pre_workout', '06:00').ok)
    assert.ok(laptop.nutrition.setSlotTime('breakfast', '08:30').ok)
    await laptop.settle()
    await laptop.sync.deactivate()
    h.memory.delete(marker)
    const laptopStorage = new Map(h.memory)

    // The phone (its own storage) picks 7:00 for breakfast.
    h.memory.clear()
    h.memory.set(marker, '1')
    const phone = await open()
    phone.nutrition.setSlotTime('breakfast', '07:00')
    await phone.settle()
    await phone.sync.deactivate()

    h.memory.clear()
    for (const [k, v] of laptopStorage) h.memory.set(k, v)
    const back = await open(true)
    assert.equal(time(back, 'pre_workout'), '06:00', 'nothing moves before the server was read')
    back.network.offline = false
    await back.sync.syncNow()
    await back.settle()
    assert.deepEqual([time(back, 'pre_workout'), time(back, 'breakfast')], ['06:10', '07:00'])
    const rows = await pg.as<{ slot_key: string; meal_time: string }>(USER, "select slot_key, meal_time::text from public.meal_slots where slot_key in ('pre_workout','breakfast') order by slot_key")
    assert.deepEqual(rows.map((r) => r.meal_time.slice(0, 5)), ['07:00', '06:10'])
    await back.sync.deactivate()
  })
})
