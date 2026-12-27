/**
 * Real Pinia stores against an in-memory localStorage and a mocked clock.
 * Call `setupStores(now)` once per test file, before anything imports a store.
 */
import { mock } from 'node:test'

export async function setupStores(nowIso: string) {
  const memory = new Map<string, string>()
  const localStorageShim = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, String(v)),
    removeItem: (k: string) => void memory.delete(k),
    clear: () => memory.clear(),
    key: (i: number) => [...memory.keys()][i] ?? null,
    get length() {
      return memory.size
    },
  }
  Object.assign(globalThis, {
    window: { localStorage: localStorageShim, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) },
    localStorage: localStorageShim,
    document: { addEventListener() {}, visibilityState: 'visible', createElement: () => ({}) },
  })
  mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: new Date(nowIso) })

  const { createPinia, setActivePinia } = await import('pinia')
  const { todayISO } = await import('@/composables/useNow')
  const { usePreferencesStore } = await import('@/stores/preferences')
  const { useLearningStore } = await import('@/stores/learning')
  const { useFitnessStore } = await import('@/stores/fitness')
  const { useNutritionStore } = await import('@/stores/nutrition')
  const { useWeightStore } = await import('@/stores/weight')
  const { useJourneyStore } = await import('@/stores/journey')
  const { useDashboardStore } = await import('@/stores/dashboard')

  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

  /** Like AppLayout: preferences, then learning/fitness/weight, then nutrition/dashboard. */
  /** `prepare` runs in the new Pinia before any store loads (e.g. to sign in an account). */
  async function boot(prepare?: () => void) {
    setActivePinia(createPinia())
    prepare?.()
    const stores = {
      preferences: usePreferencesStore(),
      learning: useLearningStore(),
      fitness: useFitnessStore(),
      nutrition: useNutritionStore(),
      weight: useWeightStore(),
      dashboard: useDashboardStore(),
      journey: useJourneyStore(),
    }
    await stores.preferences.init()
    await Promise.all([stores.learning.init(), stores.fitness.init(), stores.weight.init(), stores.journey.init()])
    await Promise.all([stores.nutrition.init(), stores.dashboard.init()])
    await flush()
    return stores
  }

  /** Lets debounced autosaves run. */
  async function save() {
    mock.timers.tick(1000)
    await flush()
    await flush()
  }

  async function advanceDays(days: number) {
    mock.timers.tick(days * 24 * 60 * 60 * 1000)
    await flush()
    await flush()
  }

  return { memory, todayISO, boot, save, advanceDays, reset: () => mock.timers.reset() }
}
