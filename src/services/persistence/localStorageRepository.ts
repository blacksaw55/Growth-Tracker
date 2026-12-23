import { createId } from '@/utils/id'
import type { Repository, StoredEntry } from './repository'
import { isRecord } from './validators'

export const KEY_PREFIX = 'my-growth-tracker:'

/**
 * Which copy of the data the repositories use. '' = Preview mode (the keys
 * the app has always used). Signed in, each account gets its own
 * `u:<user id>:` keys, so accounts on one device never see each other's data
 * and the preview data is never touched. Set once at start-up, before any
 * store loads (switching accounts reloads the page).
 */
let namespace = ''

export function setStorageNamespace(next: string): void {
  namespace = next
}

export const storageNamespace = (): string => namespace

/** Runs `read` against another copy (e.g. Preview data while signed in). Reads only. */
export async function readFromNamespace<T>(other: string, read: () => Promise<T>): Promise<T> {
  const previous = namespace
  namespace = other
  try {
    return await read()
  } finally {
    namespace = previous
  }
}

export const accountNamespace = (userId: string): string => `u:${userId}:`

interface Envelope {
  version: number
  savedAt: string
  /** Id of this save (added in Stage 2.1; older envelopes have none). */
  rev?: string
  /** Revision this save was based on. */
  parent?: string | null
  data: unknown
}

const revisionOf = (envelope: Record<string, unknown>): string | null =>
  typeof envelope.rev === 'string' ? envelope.rev : typeof envelope.savedAt === 'string' ? `saved:${envelope.savedAt}` : null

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
  const storageKey = (): string => `${KEY_PREFIX}${namespace}${options.key}`

  /** Keeps only the 3 newest backups of this key so upgrades never fill the quota. */
  function pruneBackups(): void {
    try {
      const prefix = `${storageKey()}:backup:`
      const keys = Object.keys(storage())
        .filter((k) => k.startsWith(prefix))
        .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))
      for (const key of keys.slice(3)) storage().removeItem(key)
    } catch {
      // best effort
    }
  }

  function backup(raw: string, reason: string): void {
    console.warn(`[storage] ${storageKey()}: ${reason}. A backup copy was kept.`)
    try {
      storage().setItem(`${storageKey()}:backup:${Date.now()}`, raw)
    } catch {
      // Backup is best effort (e.g. quota exceeded).
    }
    pruneBackups()
  }

  async function loadEntry(): Promise<StoredEntry<T> | null> {
    const raw = storage().getItem(storageKey())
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
    const upgraded = parsed.version < options.version
    if (upgraded) {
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
    return { value: data, revision: revisionOf(parsed), parent: typeof parsed.parent === 'string' ? parsed.parent : null, upgraded }
  }

  return {
    async load() {
      return (await loadEntry())?.value ?? null
    },

    loadEntry,

    revision() {
      const raw = storage().getItem(storageKey())
      if (raw === null) return null
      try {
        const parsed: unknown = JSON.parse(raw)
        return isRecord(parsed) ? revisionOf(parsed) : null
      } catch {
        return null
      }
    },

    save(value, parent = null) {
      return new Promise<string>((resolve, reject) => {
        try {
          const rev = createId('rev')
          const envelope: Envelope = { version: options.version, savedAt: new Date().toISOString(), rev, parent, data: value }
          storage().setItem(storageKey(), JSON.stringify(envelope))
          resolve(rev)
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      })
    },

    async clear() {
      storage().removeItem(storageKey())
    },

    subscribe(listener) {
      if (typeof window === 'undefined') return () => {}
      // `storage` events fire only in *other* tabs of the same origin.
      const onStorage = (event: StorageEvent) => {
        if (event.key === storageKey() && event.newValue !== null) listener()
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
  }
}
