import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import {
  createSyncedAutosave,
  describeStorageError,
  mergeWeightState,
  weightRepository,
  type StoredEntry,
} from '@/services/persistence'
import { checkPlateau, monthlyAverages, resolveDuplicateWeighIns, round1, sortEntries, WEIGHT_LIMITS, weeklyAverages, weightProgress } from '@/services/weight'
import type { ActionResult, LoadStatus } from '@/types/common'
import type { WeightState } from '@/types/weight'
import { isISODate } from '@/utils/date'
import { createId } from '@/utils/id'
import { usePreferencesStore } from './preferences'
import type { CloudSync } from '@/services/cloud/engine'
import { cloudLoadError, useSyncStore } from './sync'

const fail = (error: string): ActionResult => ({ ok: false, error })

/**
 * Body-weight log: one weigh-in per date. No history is invented — before
 * the first entry the app shows your starting weight as a baseline only.
 */
export const useWeightStore = defineStore('weight', () => {
  useNow()
  const preferences = usePreferencesStore()

  const state = ref<WeightState>({ entries: [] })
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<WeightState> | null = null
    try {
      loaded = await weightRepository.loadEntry()
      if (loaded) state.value = structuredClone(loaded.value)
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    const autosave = createSyncedAutosave({
      repository: weightRepository,
      loaded,
      snapshot: () => state.value,
      apply: (merged) => (state.value = merged),
      merge: mergeWeightState,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(state, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    // Signed in: connect to the account (first load on this device comes from the server).
    if (status.value === 'ready') {
      try {
        cloud = await useSyncStore().connect<WeightState>('weight', {
          getState: () => state.value,
          applyState: (next) => (state.value = structuredClone(next)),
          hasLocalCopy: loaded !== null,
          // Two devices logged the same date: keep the synced weigh-in, note the other value.
          resolveUnique: (constraint, isSynced) => {
            if (constraint !== 'weight_history_one_per_day') return false
            const next = resolveDuplicateWeighIns(state.value.entries, (id) => isSynced('weight_history', id), new Date().toISOString())
            if (next) state.value.entries = next
            return next !== null
          },
        })
      } catch (error) {
        status.value = 'error'
        persistError.value = cloudLoadError(error)
        return
      }
    }
  }

  const entries = computed(() => sortEntries(state.value.entries))
  /** Newest first, for the history list. */
  const recentFirst = computed(() => [...entries.value].reverse())
  const latest = computed(() => entries.value.at(-1) ?? null)

  function validate(date: string, weightKg: number, note: string, ignoreId?: string): string | null {
    if (!isISODate(date)) return 'Choose a valid date.'
    if (date > todayISO.value) return 'You can’t log a weight for a future date.'
    if (!Number.isFinite(weightKg) || weightKg < WEIGHT_LIMITS.min || weightKg > WEIGHT_LIMITS.max) {
      return `Weight must be between ${WEIGHT_LIMITS.min} and ${WEIGHT_LIMITS.max} kg.`
    }
    if (note.length > 200) return 'Keep the note under 200 characters.'
    if (state.value.entries.some((e) => e.date === date && e.id !== ignoreId)) return 'There is already a weigh-in for this date — edit that one instead.'
    return null
  }

  function addEntry(date: string, weightKg: number, note = ''): ActionResult {
    const error = validate(date, weightKg, note)
    if (error) return fail(error)
    const now = new Date().toISOString()
    state.value.entries.push({ id: createId('weight'), date, weightKg: round1(weightKg), note: note.trim(), createdAt: now, updatedAt: now })
    return { ok: true }
  }

  function updateEntry(id: string, date: string, weightKg: number, note = ''): ActionResult {
    const entry = state.value.entries.find((e) => e.id === id)
    if (!entry) return fail('Entry not found.')
    const error = validate(date, weightKg, note, id)
    if (error) return fail(error)
    Object.assign(entry, { date, weightKg: round1(weightKg), note: note.trim(), updatedAt: new Date().toISOString() })
    return { ok: true }
  }

  function deleteEntry(id: string): void {
    state.value.entries = state.value.entries.filter((e) => e.id !== id)
  }

  const todayEntry = computed(() => state.value.entries.find((e) => e.date === todayISO.value) ?? null)
  const progress = computed(() => weightProgress(entries.value, preferences.goals.startWeightKg, preferences.goals.targetWeightKg))
  const weekly = computed(() => weeklyAverages(entries.value))
  const monthly = computed(() => monthlyAverages(entries.value))
  const plateau = computed(() => checkPlateau(entries.value, todayISO.value))

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): WeightState => JSON.parse(JSON.stringify(state.value)) as WeightState

  return {
    exportState,
    status,
    persistError,
    init,
    entries,
    recentFirst,
    latest,
    todayEntry,
    addEntry,
    updateEntry,
    deleteEntry,
    progress,
    weekly,
    monthly,
    plateau,
  }
})
