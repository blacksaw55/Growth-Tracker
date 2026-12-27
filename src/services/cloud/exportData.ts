/**
 * The complete current tracker data for the JSON export: taken from the
 * running stores (what you see, including changes received from your other
 * devices and changes not yet sent) — not from the browser's saved copy.
 */
import type { TrackerData } from './accountSetup'

interface Exportable<T> {
  status: string
  exportState: () => T
}

export interface ExportSources {
  preferences: Exportable<TrackerData['preferences']>
  learning: Exportable<TrackerData['learning']>
  dashboard: Exportable<TrackerData['daily-log']>
  fitness: Exportable<TrackerData['fitness']>
  nutrition: Exportable<TrackerData['nutrition']>
  weight: Exportable<TrackerData['weight']>
  journey: Exportable<TrackerData['journey']>
}

/** Throws if any store isn't loaded (an export must never be partial). */
export function collectTrackerData(stores: ExportSources): TrackerData {
  const notReady = Object.entries(stores).filter(([, s]) => s.status !== 'ready').map(([name]) => name)
  if (notReady.length) throw new Error(`Can’t export yet: ${notReady.join(', ')} ${notReady.length === 1 ? 'isn’t' : 'aren’t'} loaded. Reload and try again.`)
  return {
    preferences: stores.preferences.exportState(),
    learning: stores.learning.exportState(),
    'daily-log': stores.dashboard.exportState(),
    fitness: stores.fitness.exportState(),
    nutrition: stores.nutrition.exportState(),
    weight: stores.weight.exportState(),
    journey: stores.journey.exportState(),
  }
}
