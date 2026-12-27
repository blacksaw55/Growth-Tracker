/**
 * Where tracker data is kept on this device.
 *
 * Everything above this file (repositories, autosave, the sync engine's
 * cache) uses a small synchronous key → JSON interface. Two back ends:
 *
 *   IndexedDB     the normal one (Stage 5). `openDeviceStorage()` loads every
 *                 record into memory at start-up; writes go to memory at once
 *                 and to IndexedDB in one transaction right after.
 *   localStorage  used only when IndexedDB isn't available and this browser
 *                 was never moved to it (and by unit tests).
 *
 * Rules that keep data safe:
 *   • All writes made in the same moment share one transaction, so related
 *     records are saved together or not at all.
 *   • `write()` resolves only once IndexedDB has committed.
 *   • Each record has a counter. `write()` refuses to replace a save from
 *     another tab that this tab hasn't seen (`StorageConflictError`); the
 *     autosave then merges and tries again.
 *   • Changes made while the page is closing are also put in a small
 *     synchronous journal and replayed at the next start, because a browser
 *     may stop an unfinished IndexedDB transaction.
 *   • A failed write stays queued, is journaled, and is retried.
 *
 * Supabase's own session stays in localStorage (managed by supabase-js).
 */

export const KEY_PREFIX = 'my-growth-tracker:'
export const DB_NAME = 'my-growth-tracker'
/** Bump to add object stores or indexes; see `upgradeSchema`. */
export const DB_VERSION = 1
export const JOURNAL_PREFIX = `${KEY_PREFIX}journal:`
const CHANNEL_NAME = `${KEY_PREFIX}storage`
const RETRY_MS = 5000

export interface StoredRecord {
  key: string
  value: string
  /** Raised by every write; detects saves from other tabs. */
  seq: number
}

/** Another tab saved this record first. The caller must merge and retry. */
export class StorageConflictError extends Error {
  constructor(key: string) {
    super(`${key} was changed in another tab.`)
    this.name = 'StorageConflictError'
  }
}

export interface DeviceStorage {
  readonly kind: 'indexeddb' | 'localstorage'
  getItem(key: string): string | null
  /** Saves without waiting; throws when the last attempt to save failed (e.g. storage full). */
  setItem(key: string, value: string): void
  removeItem(key: string): void
  keys(): string[]
  /** Saves and resolves when the data is durable. Rejects with `StorageConflictError` or the storage error. */
  write(key: string, value: string): Promise<void>
  /** Resolves when nothing is waiting to be written; rejects if it can't be written. */
  settled(): Promise<void>
  /** Called with the key when another tab changed it. */
  subscribe(listener: (key: string) => void): () => void
}

// ── IndexedDB helpers ───────────────────────────────────────────────────────

export const request = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'))
  })

export const committed = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('The browser cancelled a save.'))
    tx.onerror = () => undefined // `abort` follows
  })

/** Adds what each version introduced. Runs inside one upgrade transaction: it applies completely or not at all. */
function upgradeSchema(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    /** Tracker data: one row per storage key. */
    db.createObjectStore('records', { keyPath: 'key' })
    /** Untouched copies taken before a migration. Never deleted automatically. */
    db.createObjectStore('backups', { keyPath: 'id' })
    /** Migration state. */
    db.createObjectStore('meta', { keyPath: 'key' })
  }
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (action: () => void) => {
      if (done) return
      done = true
      clearTimeout(timer)
      action()
    }
    const timer = setTimeout(
      () => finish(() => reject(new Error('The browser’s storage didn’t respond. Close other tabs of this app and try again.'))),
      10_000,
    )
    const open = indexedDB.open(DB_NAME, DB_VERSION)
    open.onupgradeneeded = (event) => upgradeSchema(open.result, event.oldVersion)
    open.onsuccess = () => {
      if (done) open.result.close()
      finish(() => resolve(open.result))
    }
    open.onerror = () => finish(() => reject(open.error ?? new Error('IndexedDB could not be opened.')))
  })
}

// ── localStorage back end ───────────────────────────────────────────────────

function local(): Storage {
  if (typeof window === 'undefined' || !window.localStorage) throw new Error('Local storage is not available in this browser.')
  return window.localStorage
}

/** Keys of a Storage object (works for the browser's and for simple test doubles). */
export const storageKeys = (s: Storage): string[] => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => k !== null)

export const localStorageBackend: DeviceStorage = {
  kind: 'localstorage',
  getItem: (key) => local().getItem(key),
  setItem: (key, value) => local().setItem(key, value),
  removeItem: (key) => local().removeItem(key),
  keys: () => storageKeys(local()),
  write: (key, value) =>
    new Promise<void>((resolve, reject) => {
      // Synchronous on purpose, so it also completes from a `pagehide` handler.
      try {
        local().setItem(key, value)
        resolve()
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    }),
  settled: () => Promise.resolve(),
  subscribe(listener) {
    if (typeof window === 'undefined') return () => {}
    // `storage` events fire only in *other* tabs of the same origin.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.newValue !== null) listener(event.key)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  },
}

// ── IndexedDB back end ──────────────────────────────────────────────────────

interface Waiter {
  resolve: () => void
  reject: (error: unknown) => void
}
interface DirtyEntry {
  value: string | null
  /** Refuse to replace a save this tab hasn't seen. */
  guarded: boolean
  waiters: Waiter[]
}
export interface JournalEntry {
  value: string | null
  /** Counter of the record this change was based on. */
  base: number
}

const createTabId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/** `connect` reopens the database when the browser drops the connection. */
export function createIndexedDbStorage(initial: IDBDatabase, records: StoredRecord[], connect: () => Promise<IDBDatabase> = openDatabase) {
  let db: IDBDatabase | null = null
  const values = new Map<string, string>()
  /** Counter this tab last saw for each record (0 = never stored). */
  const seen = new Map<string, number>()
  for (const r of records) {
    values.set(r.key, r.value)
    seen.set(r.key, r.seq)
  }
  let dirty = new Map<string, DirtyEntry>()
  let inFlight = new Map<string, DirtyEntry>()
  let running: Promise<void> | null = null
  let failure: Error | null = null
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let closing = false
  const journalKey = `${JOURNAL_PREFIX}${createTabId()}`
  let journaled = false
  const listeners = new Set<(key: string) => void>()

  function adopt(connection: IDBDatabase): void {
    db = connection
    // A newer version of the app needs to upgrade: step aside. This tab's
    // later changes are journaled and replayed by the new version.
    connection.onversionchange = () => {
      connection.close()
      if (db === connection) db = null
    }
    connection.onclose = () => {
      if (db === connection) db = null
    }
  }
  adopt(initial)

  // ── Journal ────────────────────────────────────────────────────────────
  function writeJournal(): void {
    try {
      const entries: Record<string, JournalEntry> = {}
      for (const [key, e] of [...inFlight, ...dirty]) entries[key] = { value: e.value, base: seen.get(key) ?? 0 }
      if (Object.keys(entries).length) {
        local().setItem(journalKey, JSON.stringify(entries))
        journaled = true
      } else if (journaled) {
        local().removeItem(journalKey)
        journaled = false
      }
    } catch {
      // Best effort: the IndexedDB transaction itself normally completes.
    }
  }

  // ── Writing ────────────────────────────────────────────────────────────
  async function commit(batch: Map<string, DirtyEntry>): Promise<{ conflicts: Map<string, StoredRecord | null>; seqs: Map<string, number> }> {
    if (!db) adopt(await connect())
    const tx = (db as IDBDatabase).transaction('records', 'readwrite')
    const done = committed(tx)
    // Reported through `done`; avoids an unhandled rejection when a request fails first.
    done.catch(() => undefined)
    const store = tx.objectStore('records')
    const conflicts = new Map<string, StoredRecord | null>()
    const seqs = new Map<string, number>()
    await Promise.all(
      [...batch].map(async ([key, entry]) => {
        const current = ((await request(store.get(key))) as StoredRecord | undefined) ?? null
        const stored = current?.seq ?? 0
        if (entry.guarded && stored !== (seen.get(key) ?? 0)) {
          conflicts.set(key, current)
          return
        }
        if (entry.value === null) {
          store.delete(key)
          seqs.set(key, 0)
        } else {
          store.put({ key, value: entry.value, seq: stored + 1 } satisfies StoredRecord)
          seqs.set(key, stored + 1)
        }
      }),
    )
    await done
    return { conflicts, seqs }
  }

  async function run(): Promise<void> {
    while (dirty.size) {
      const batch = dirty
      dirty = new Map()
      inFlight = batch
      try {
        let result
        try {
          result = await commit(batch)
        } catch (error) {
          // The browser may drop idle connections (Safari): reconnect once.
          if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error
          db = null
          result = await commit(batch)
        }
        inFlight = new Map()
        failure = null
        const written: string[] = []
        for (const [key, seq] of result.seqs) {
          seen.set(key, seq)
          written.push(key)
          batch.get(key)?.waiters.forEach((w) => w.resolve())
        }
        for (const [key, current] of result.conflicts) {
          // Take the other tab's save; the caller merges its own change into it.
          const newer = dirty.get(key)
          dirty.delete(key)
          if (current) values.set(key, current.value)
          else values.delete(key)
          seen.set(key, current?.seq ?? 0)
          const waiters = [...(batch.get(key)?.waiters ?? []), ...(newer?.waiters ?? [])]
          waiters.forEach((w) => w.reject(new StorageConflictError(key)))
          if (current) listeners.forEach((listener) => listener(key))
        }
        if (written.length) channel?.postMessage(written)
        if (journaled) writeJournal()
      } catch (error) {
        failure = error instanceof Error ? error : new Error(String(error))
        inFlight = new Map()
        // Nothing of this batch was saved: put it back (newer values win) and keep a copy.
        for (const [key, entry] of batch) {
          entry.waiters.forEach((w) => w.reject(failure))
          if (!dirty.has(key)) dirty.set(key, { ...entry, waiters: [] })
        }
        writeJournal()
        retryTimer ??= setTimeout(() => {
          retryTimer = undefined
          flush()
        }, RETRY_MS)
        ;(retryTimer as unknown as { unref?: () => void }).unref?.()
        return
      }
    }
  }

  function flush(): void {
    running ??= Promise.resolve()
      .then(run)
      .finally(() => {
        running = null
        if (dirty.size && !failure) flush()
      })
  }

  function put(key: string, value: string | null, guarded: boolean, waiter?: Waiter): void {
    const existing = dirty.get(key)
    dirty.set(key, { value, guarded, waiters: [...(existing?.waiters ?? []), ...(waiter ? [waiter] : [])] })
    if (value === null) values.delete(key)
    else values.set(key, value)
    if (closing) writeJournal()
    flush()
  }

  // ── Other tabs ─────────────────────────────────────────────────────────
  /** Reads records another tab says it changed. IndexedDB decides, not the message, so order doesn't matter. */
  async function refresh(keys: string[]): Promise<void> {
    const wanted = keys.filter((key) => !dirty.has(key) && !inFlight.has(key))
    if (!wanted.length) return
    if (!db) adopt(await connect())
    const store = (db as IDBDatabase).transaction('records').objectStore('records')
    const rows = await Promise.all(wanted.map((key) => request(store.get(key) as IDBRequest<StoredRecord | undefined>)))
    wanted.forEach((key, i) => {
      if (dirty.has(key) || inFlight.has(key)) return // changed here meanwhile: the write check handles it
      const row = rows[i]
      if ((row?.seq ?? 0) === (seen.get(key) ?? 0)) return
      seen.set(key, row?.seq ?? 0)
      if (row) values.set(key, row.value)
      else values.delete(key)
      if (row) listeners.forEach((listener) => listener(key))
    })
  }

  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME)
  if (channel) {
    channel.onmessage = (event: MessageEvent<string[]>) => void refresh(event.data).catch(() => undefined)
    ;(channel as unknown as { unref?: () => void }).unref?.()
  }

  const onHide = () => {
    closing = true
    writeJournal()
  }
  const onShow = () => {
    if (!closing) return
    closing = false
    // Back from the browser's page cache: catch up with what other tabs saved.
    void refresh([...values.keys()]).catch(() => undefined)
  }
  const onVisibility = () => (document.visibilityState === 'hidden' ? onHide() : onShow())
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onShow)
    document.addEventListener('visibilitychange', onVisibility)
  }

  const storage: DeviceStorage & { close(): void } = {
    kind: 'indexeddb',
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (values.get(key) !== value || dirty.has(key)) put(key, value, false)
      if (failure) throw failure
    },
    removeItem(key) {
      if (values.has(key)) put(key, null, false)
    },
    keys: () => [...values.keys()],
    write: (key, value) => new Promise<void>((resolve, reject) => put(key, value, true, { resolve, reject })),
    async settled() {
      while (running) await running
      if (dirty.size) {
        failure = null
        flush()
        while (running) await running
      }
      if (failure) throw failure
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    close() {
      channel?.close()
      clearTimeout(retryTimer)
      db?.close()
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onHide)
        window.removeEventListener('pageshow', onShow)
        document.removeEventListener?.('visibilitychange', onVisibility)
      }
    },
  }
  return storage
}

/**
 * Replays changes saved while an earlier page was closing. A change is
 * applied only if the record is still the one it was based on; if another
 * tab saved later, that save stays and the journaled copy is kept as a
 * backup record instead of being dropped.
 */
export async function replayJournals(db: IDBDatabase, storage: Storage): Promise<void> {
  const keys = storageKeys(storage).filter((k) => k.startsWith(JOURNAL_PREFIX))
  for (const journal of keys) {
    let entries: Record<string, JournalEntry>
    try {
      entries = JSON.parse(storage.getItem(journal) ?? '{}') as Record<string, JournalEntry>
    } catch {
      continue // unreadable: left in place
    }
    const tx = db.transaction('records', 'readwrite')
    const done = committed(tx)
    done.catch(() => undefined)
    const store = tx.objectStore('records')
    for (const [key, entry] of Object.entries(entries)) {
      const current = ((await request(store.get(key))) as StoredRecord | undefined) ?? null
      if ((current?.value ?? null) === entry.value) continue // it was saved after all
      if ((current?.seq ?? 0) === entry.base) {
        if (entry.value === null) store.delete(key)
        else store.put({ key, value: entry.value, seq: entry.base + 1 } satisfies StoredRecord)
      } else if (entry.value !== null) {
        const id = `${key}:backup:${Date.now()}`
        store.put({ key: id, value: entry.value, seq: 1 } satisfies StoredRecord)
      }
    }
    await done
    storage.removeItem(journal)
  }
}

export async function readRecords(db: IDBDatabase): Promise<StoredRecord[]> {
  return (await request(db.transaction('records').objectStore('records').getAll())) as StoredRecord[]
}

// ── The storage in use ──────────────────────────────────────────────────────

let current: DeviceStorage = localStorageBackend

export const deviceStorage = (): DeviceStorage => current

/** Set once at start-up, before any store loads (see `openDeviceStorage`). */
export function useDeviceStorage(storage: DeviceStorage): void {
  current = storage
}
