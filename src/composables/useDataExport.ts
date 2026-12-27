import { ref } from 'vue'
import { collectTrackerData } from '@/services/cloud/exportData'
import { useAuthStore } from '@/stores/auth'
import { useDashboardStore } from '@/stores/dashboard'
import { useFitnessStore } from '@/stores/fitness'
import { useJourneyStore } from '@/stores/journey'
import { useLearningStore } from '@/stores/learning'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import { useSyncStore } from '@/stores/sync'
import { useWeightStore } from '@/stores/weight'

/**
 * Everything you see right now — including changes from your other devices
 * and changes not sent yet — as JSON. Pending changes are saved first.
 */
export function useDataExport() {
  const auth = useAuthStore()
  const sync = useSyncStore()
  const stores = {
    preferences: usePreferencesStore(),
    learning: useLearningStore(),
    dashboard: useDashboardStore(),
    fitness: useFitnessStore(),
    nutrition: useNutritionStore(),
    weight: useWeightStore(),
    journey: useJourneyStore(),
  }
  const exporting = ref(false)
  const exportError = ref<string | null>(null)

  async function exportData(): Promise<void> {
    exporting.value = true
    exportError.value = null
    try {
      sync.savePendingAll()
      if (auth.mode === 'account' && sync.online) await Promise.race([sync.flushAll(), new Promise((r) => setTimeout(r, 3000))])
      const { backupFile, downloadFile } = await import('@/services/cloud/accountSetup')
      downloadFile(backupFile(collectTrackerData(stores), auth.mode === 'account' ? 'account-export' : 'preview-export'))
    } catch (error) {
      exportError.value = error instanceof Error ? error.message : String(error)
    } finally {
      exporting.value = false
    }
  }
  return { exporting, exportError, exportData }
}
