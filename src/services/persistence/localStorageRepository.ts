import type { Repository } from './repository'
import { isRecord } from './validators'

const KEY_PREFIX = 'my-growth-tracker:'

interface Envelope {
  version: number
  savedAt: string
  data: unknown
}

export interface LocalStorageRepositoryOptions<T> {
  /** Storage key without the app prefix, e.g. `learning`. */
  key: string
  /** Bump when the stored shape changes incompatibly. */
  version: number
  /** Runtime check for data read back from storage. */
  validate: (data: unknown) => data is T
  /**
   * Upgrades data saved by an older version (`fromVersion` < `version`).
   * Return `null` if it cannot be upgraded. The original is backed up first.
   */
  migrate?: (data: unknown, fromVersion: number) => unknown
}

function storage(): Storage {
  if (typeof window === 'undefined' || !window.localStorage) {
    throw new Error('Local storage is not available in this browser.')
  }
  return window.localStorage
}

/**
 * Versioned, validated JSON storage in `localStorage`.
 *
 * - Data is wrapped in `{ version, savedAt, data }`.
 * - Corrupt or unrecognised data is **backed up** under `<key>:backup:<timestamp>`
 *   before `load()` returns `null`, so a bad read never silently destroys data.
 * - `save()` runs synchronously inside the promise executor, so it can be
 *   flushed safely from a `pagehide` handler.
 */
export function createLocalStorageRepository<T>(options: LocalStorageRepositoryOptions<T>): Repository<T> {
  const storageKey = `${KEY_PREFIX}${options.key}`

  /** Keeps only the 3 newest backups of this key so upgrades never fill the quota. */
  function pruneBackups(): void {
    try {
      const prefix = `${storageKey}:backup:`
      const keys = Object.keys(storage())
        .filter((k) => k.startsWith(prefix))
        .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))
      for (const key of keys.slice(3)) storage().removeItem(key)
    } catch {
      // best effort
    }
  }

  function backup(raw: string, reason: string): void {
    console.warn(`[storage] ${storageKey}: ${reason}. A backup copy was kept.`)
    try {
      storage().setItem(`${storageKey}:backup:${Date.now()}`, raw)
    } catch {
      // Backup is best effort (e.g. quota exceeded).
    }
    pruneBackups()
  }

  return {
    async load() {
      const raw = storage().getItem(storageKey)
      if (raw === null) return null

      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        backup(raw, 'stored JSON could not be parsed')
        return null
      }

      if (!isRecord(parsed) || typeof parsed.version !== 'number' || parsed.version > options.version) {
        backup(raw, 'stored data has an unknown version')
        return null
      }

      let data: unknown = parsed.data
      if (parsed.version < options.version) {
        if (!options.migrate) {
          backup(raw, `stored data is version ${parsed.version} and cannot be upgraded`)
          return null
        }
        // Keep the pre-upgrade copy, then upgrade in memory; the next save writes the new version.
        backup(raw, `upgrading stored data from version ${parsed.version} to ${options.version}`)
        data = options.migrate(parsed.data, parsed.version)
      }

      if (!options.validate(data)) {
        backup(raw, 'stored data failed validation')
        return null
      }
      return data
    },

    save(value) {
      return new Promise<void>((resolve, reject) => {
        try {
          const envelope: Envelope = { version: options.version, savedAt: new Date().toISOString(), data: value }
          storage().setItem(storageKey, JSON.stringify(envelope))
          resolve()
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      })
    },

    async clear() {
      storage().removeItem(storageKey)
    },

    subscribe(listener) {
      if (typeof window === 'undefined') return () => {}
      // `storage` events fire only in *other* tabs of the same origin.
      const onStorage = (event: StorageEvent) => {
        if (event.key === storageKey && event.newValue !== null) listener()
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
  }
}
