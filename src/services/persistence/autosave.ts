import type { Repository } from './repository'

export interface Autosave {
  /** Save after `delay` ms of quiet; repeated calls restart the wait. */
  schedule(): void
  /** Save now if a save is pending. */
  flush(): void
}

/**
 * Debounced saving for a store's state. Pending changes are flushed when the
 * page is hidden or unloaded, so a quick refresh never loses the last edit.
 */
export function createAutosave<T>(
  repository: Repository<T>,
  snapshot: () => T,
  onError: (error: unknown) => void,
  delay = 300,
): Autosave {
  let timer: ReturnType<typeof setTimeout> | undefined

  function save(): void {
    timer = undefined
    repository.save(snapshot()).catch(onError)
  }

  function flush(): void {
    if (timer === undefined) return
    clearTimeout(timer)
    save()
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
  }

  return {
    schedule() {
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(save, delay)
    },
    flush,
  }
}

export function describeStorageError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Browser storage is full — recent changes could not be saved.'
  }
  return error instanceof Error ? error.message : 'Changes could not be saved in this browser.'
}
