import { StorageConflictError } from './deviceStorage'
import type { Repository, StoredEntry } from './repository'

export interface Autosave {
  /** Save after `delay` ms of quiet; repeated calls restart the wait. */
  schedule(): void
  /** Save now if a save is pending. */
  flush(): void
}

export interface SyncedAutosaveOptions<T> {
  repository: Repository<T>
  /** What `repository.loadEntry()` returned when the store loaded (`null` if nothing was stored). */
  loaded: StoredEntry<T> | null
  /** The store's current state. */
  snapshot: () => T
  /** Replaces the store's state with a merged value (after another tab saved). */
  apply: (value: T) => void
  /** Three-way merge: `base` is the last state both sides agreed on. */
  merge: (base: T, local: T, remote: T) => T
  onError: (error: unknown) => void
  delay?: number
}

/** Content of recent revisions, so a save based on an older one can still be merged against it. */
const HISTORY_SIZE = 20

/**
 * Debounced saving that stays correct with the app open in several tabs.
 *
 * - **Merge, never replace.** When another tab saves, this tab merges that
 *   save with its own unsaved changes (three-way, against the state both
 *   last agreed on). Two actions taken in two tabs at nearly the same time
 *   both survive, e.g. completing a topic in one and starting the timer in
 *   the other.
 * - **Check before writing.** Each save first checks whether another tab
 *   wrote in the meantime and merges that in, so a save never overwrites a
 *   change it has not seen.
 * - **Revision ids.** Each save records the revision it was based on. If
 *   two saves still cross, the tab that reads the other's save merges
 *   against their real common ancestor, so its own change is kept.
 * - **No echo.** Content storage already holds is never written again, so
 *   two tabs never keep re-saving each other's updates.
 *
 * Pending changes are flushed when the page is hidden or unloaded. Storage
 * work for one store runs one step at a time.
 */
export function createSyncedAutosave<T>(options: SyncedAutosaveOptions<T>): Autosave {
  const { repository, loaded, snapshot, apply, merge, onError, delay = 300 } = options

  // What this tab believes storage holds: the revision it last wrote or merged, and its content.
  let baseRevision = loaded?.revision ?? null
  let baseJson = JSON.stringify(loaded ? loaded.value : snapshot())
  // Nothing stored yet, or stored in an older format: the first save must write.
  let mustWrite = !loaded || loaded.upgraded

  const history = new Map<string, string>()
  const remember = (revision: string | null, json: string) => {
    if (!revision) return
    history.delete(revision)
    history.set(revision, json)
    if (history.size > HISTORY_SIZE) history.delete(history.keys().next().value as string)
  }
  remember(baseRevision, baseJson)

  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<void> = Promise.resolve()
  const serialized = (work: () => Promise<void>): void => {
    queue = queue.then(work).catch(onError)
  }

  /** Merges in another tab's save if storage changed since this tab last looked. */
  async function reconcile(): Promise<void> {
    if (repository.revision() === baseRevision) return
    const entry = await repository.loadEntry()
    if (!entry) return // cleared or unreadable: keep this tab's data; the next save restores it
    const remoteJson = JSON.stringify(entry.value)
    const localJson = JSON.stringify(snapshot())

    let merged: T
    if (localJson === baseJson && entry.parent === baseRevision) {
      // Nothing unsaved here, and the other tab built on what this tab last
      // saved: take its save as is.
      merged = entry.value
    } else {
      // The other tab's change was based on `parent`. If this tab knows that
      // revision it is the true common ancestor; this also covers the other
      // tab having overwritten a save it never saw (this tab's change is
      // merged back in). Otherwise it descends from what this tab last saw.
      const ancestorJson = (entry.parent !== null ? history.get(entry.parent) : undefined) ?? baseJson
      merged = merge(JSON.parse(ancestorJson) as T, JSON.parse(localJson) as T, JSON.parse(remoteJson) as T)
    }
    const mergedJson = JSON.stringify(merged)

    baseRevision = entry.revision
    baseJson = remoteJson
    mustWrite = false
    remember(entry.revision, remoteJson)
    if (mergedJson !== localJson) apply(merged)
    // The merge kept changes the other tab has not seen yet: save them.
    if (mergedJson !== remoteJson) schedule()
  }

  async function save(): Promise<void> {
    await reconcile()
    // A plain copy: the state may change again while the save is being committed.
    const json = JSON.stringify(snapshot())
    if (!mustWrite && json === baseJson) return // storage already holds exactly this
    let revision: string
    try {
      revision = await repository.save(JSON.parse(json) as T, baseRevision)
    } catch (error) {
      if (!(error instanceof StorageConflictError)) throw error
      // Another tab saved in between; nothing was overwritten. Merge its save and write again.
      mustWrite = true
      return save()
    }
    baseRevision = revision
    baseJson = json
    mustWrite = false
    remember(revision, json)
  }

  function schedule(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      serialized(save)
    }, delay)
  }

  function flush(): void {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    // This reaches the storage's memory and closing-page journal in microtasks, before the page unloads.
    serialized(save)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
  }
  repository.subscribe(() => serialized(reconcile))

  return { schedule, flush }
}

export function describeStorageError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Browser storage is full — recent changes could not be saved.'
  }
  return error instanceof Error ? error.message : 'Changes could not be saved in this browser.'
}
