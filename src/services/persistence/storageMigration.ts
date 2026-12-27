/**
 * One-time move from localStorage to IndexedDB (Stage 5), and opening the
 * device storage at start-up.
 *
 *   1. Find every tracker record in localStorage (all accounts and Preview).
 *   2. Check each one and count what it holds.
 *   3. In ONE transaction: save an untouched backup, copy the records, and
 *      note that the copy still has to be verified.
 *   4. Read everything back and compare it, byte for byte and by count.
 *   5. Only then mark the migration complete.
 *
 * Nothing in localStorage is changed or removed: it stays as a second
 * backup. Once complete it is never read again, so an old copy can't
 * overwrite newer data. A failure at any step leaves the app closed with a
 * "try again" screen; it never continues with empty data.
 */
import {
  committed,
  createIndexedDbStorage,
  JOURNAL_PREFIX,
  KEY_PREFIX,
  localStorageBackend,
  openDatabase,
  readRecords,
  replayJournals,
  request,
  storageKeys,
  useDeviceStorage,
  type DeviceStorage,
  type StoredRecord,
  type JournalEntry,
} from './deviceStorage'

const STORES = 'preferences|learning|daily-log|fitness|nutrition|weight|journey'
const DATA_KEY = new RegExp(`^${KEY_PREFIX}(u:[^:]+:)?((${STORES})(:backup:\\d+)?|cloud:(${STORES})(:pending)?)$`)
/** In localStorage: this browser's data has moved. Guards against re-importing the old copy if IndexedDB is ever lost. */
export const MOVED_KEY = `${KEY_PREFIX}storage-moved`

export interface MigrationState {
  key: 'localstorage-migration'
  status: 'copied' | 'complete'
  at: string
  records: number
  /** What was found, per kind of data (shown in Settings). */
  counts: Record<string, number>
  backupId: string | null
}

/** The saved data couldn't be opened or moved. The originals are untouched. */
export class StorageOpenError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'StorageOpenError'
  }
}

export const isTrackerDataKey = (key: string): boolean => DATA_KEY.test(key)

/** Every tracker record in localStorage, exactly as stored. */
export function collectLegacyRecords(storage: Storage): Map<string, string> {
  const found = new Map<string, string>()
  for (const key of storageKeys(storage)) {
    const value = isTrackerDataKey(key) ? storage.getItem(key) : null
    if (value !== null) found.set(key, value)
  }
  return found
}

const size = (v: unknown): number => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0)

/** Counts what the records contain, to compare before and after. Unreadable records are counted too, never skipped. */
export function countContents(records: ReadonlyMap<string, string>): Record<string, number> {
  const counts: Record<string, number> = {}
  const add = (name: string, n: number) => (counts[name] = (counts[name] ?? 0) + n)
  for (const [key, raw] of records) {
    if (/:backup:\d+$/.test(key)) {
      add('earlier backups', 1)
      continue
    }
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>
    } catch {
      add('unreadable records', 1)
      continue
    }
    if (key.endsWith(':pending')) {
      add('unsent changes', size(parsed))
      continue
    }
    if (key.includes(':cloud:')) {
      add('confirmed cloud rows', size(parsed?.rows))
      continue
    }
    const data = (parsed?.data ?? {}) as Record<string, unknown>
    switch (key.split(':').at(-1)) {
      case 'learning':
        add('topics', size(data.topics))
        add('study sessions', size(data.sessions))
        add('schedule versions', size(data.scheduleHistory))
        add('daily plans', size(data.dailyPlans))
        break
      case 'fitness':
        add('workouts', size(data.sessions))
        add('workout templates', size(data.templates))
        add('recovery days', size(data.recoveryDone))
        break
      case 'nutrition':
        add('nutrition days', size(data.days))
        add('custom foods', size(data.customFoods))
        add('grocery weeks', size(data.grocery))
        add('PG estimates', size(data.pgEstimates))
        for (const day of Object.values((data.days ?? {}) as Record<string, { water?: unknown }>)) add('water entries', size(day?.water))
        break
      case 'weight':
        add('weigh-ins', size(data.entries))
        break
      case 'daily-log':
        add('checklist days', size(data))
        break
      case 'preferences':
        add('settings', 1)
        break
    }
  }
  return counts
}

const readState = async (db: IDBDatabase): Promise<MigrationState | null> =>
  ((await request(db.transaction('meta').objectStore('meta').get('localstorage-migration'))) as MigrationState | undefined) ?? null

/** Copies in one transaction. Returns false when another tab finished the migration first. */
async function copy(db: IDBDatabase, source: Map<string, string>): Promise<boolean> {
  const tx = db.transaction(['records', 'backups', 'meta'], 'readwrite')
  const done = committed(tx)
  done.catch(() => undefined)
  const state = (await request(tx.objectStore('meta').get('localstorage-migration'))) as MigrationState | undefined
  if (state?.status === 'complete') {
    await done
    return false
  }
  const at = new Date().toISOString()
  const records = tx.objectStore('records')
  // An earlier attempt was never verified and the app never ran on it: start clean.
  records.clear()
  for (const [key, value] of source) records.put({ key, value, seq: 1 } satisfies StoredRecord)
  const backupId = source.size ? `localstorage-${at}` : null
  if (backupId) tx.objectStore('backups').put({ id: backupId, createdAt: at, entries: [...source] })
  tx.objectStore('meta').put({ key: 'localstorage-migration', status: 'copied', at, records: source.size, counts: countContents(source), backupId } satisfies MigrationState)
  await done
  return true
}

/** Every record must read back identical, with nothing missing or added. */
async function verify(db: IDBDatabase, source: Map<string, string>): Promise<string | null> {
  const stored = new Map((await readRecords(db)).map((r) => [r.key, r.value]))
  if (stored.size !== source.size) return `expected ${source.size} records, found ${stored.size}`
  for (const [key, value] of source) if (stored.get(key) !== value) return `“${key.slice(KEY_PREFIX.length + ownerOf(key).length)}” was not copied correctly`
  const before = JSON.stringify(countContents(source))
  if (JSON.stringify(countContents(new Map([...source.keys()].map((k) => [k, stored.get(k) as string])))) !== before) return 'the number of entries differs'
  return null
}

async function markComplete(db: IDBDatabase): Promise<void> {
  const tx = db.transaction('meta', 'readwrite')
  const done = committed(tx)
  done.catch(() => undefined)
  const store = tx.objectStore('meta')
  const state = (await request(store.get('localstorage-migration'))) as MigrationState
  store.put({ ...state, status: 'complete' } satisfies MigrationState)
  await done
}

export async function migrateFromLocalStorage(db: IDBDatabase, storage: Storage): Promise<MigrationState> {
  const setMarker = () => {
    try {
      storage.setItem(MOVED_KEY, new Date().toISOString())
    } catch {
      // localStorage full: the state in IndexedDB is what counts.
    }
  }
  const existing = await readState(db)
  if (existing?.status === 'complete') {
    if (!storage.getItem(MOVED_KEY)) setMarker()
    return existing
  }

  let problem: string | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    let source = collectLegacyRecords(storage)
    if (storage.getItem(MOVED_KEY)) {
      // IndexedDB was cleared after the move. For Preview data the old copy is
      // the best that's left. Accounts load fresh from the server instead:
      // their old unsent changes may be long out of date.
      source = new Map([...source].filter(([key]) => !key.startsWith(`${KEY_PREFIX}u:`)))
    }
    if (!(await copy(db, source))) break
    problem = await verify(db, source)
    // Another tab may have completed the move and already be saving.
    if (problem && (await readState(db))?.status === 'complete') problem = null
    else if (!problem) await markComplete(db)
    if (!problem) break
  }
  if (problem) throw new StorageOpenError(`Your data couldn’t be moved to the new storage (${problem}).`)
  setMarker()
  return (await readState(db)) as MigrationState
}

/** Two tabs opening at once must not migrate at the same time. */
function exclusively<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? (locks.request(`${KEY_PREFIX}migration`, work) as Promise<T>) : work()
}

let migration: MigrationState | null = null
/** What the move to IndexedDB copied on this device (for Settings). */
export const migrationState = (): MigrationState | null => migration

let opening: Promise<DeviceStorage> | null = null

/** Opens the device storage, migrating first if needed. Must finish before any store loads. Safe to call again after an error. */
export function openDeviceStorage(): Promise<DeviceStorage> {
  opening ??= open().catch((error: unknown) => {
    opening = null
    throw error
  })
  return opening
}

async function open(): Promise<DeviceStorage> {
  const legacy = window.localStorage
  let db: IDBDatabase
  try {
    if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available in this browser.')
    db = await openDatabase()
  } catch (error) {
    if (legacy.getItem(MOVED_KEY)) {
      // The data is in IndexedDB. Falling back would show an old copy as if it were current.
      throw new StorageOpenError('Your saved data couldn’t be opened. Nothing was deleted.', error)
    }
    console.warn('[storage] IndexedDB is unavailable; using localStorage.', error)
    useDeviceStorage(localStorageBackend)
    return localStorageBackend
  }
  try {
    migration = await exclusively(() => migrateFromLocalStorage(db, legacy))
    await replayJournals(db, legacy)
    const storage = createIndexedDbStorage(db, await readRecords(db))
    useDeviceStorage(storage)
    return storage
  } catch (error) {
    db.close()
    if (error instanceof StorageOpenError) throw error
    const full = error instanceof DOMException && error.name === 'QuotaExceededError'
    throw new StorageOpenError(full ? 'There isn’t enough free space to open your tracker safely. Free up some space and try again.' : 'Your saved data couldn’t be opened. Nothing was deleted.', error)
  }
}

/** Whose record this is: '' for Preview data, `u:<user id>:` for an account's. */
export const ownerOf = (key: string): string => key.slice(KEY_PREFIX.length).match(/^u:[^:]*:/)?.[0] ?? ''

/**
 * Everything one owner has on this device, exactly as stored: IndexedDB, the
 * old localStorage copy, and changes journaled while a page was closing.
 *
 * `owner` is '' for Preview or `accountNamespace(user id)`. Other owners'
 * records are never included, not even their names: `leftOut` only counts
 * journals too damaged to tell whose they are. Those stay on the device.
 */
export async function rawBackup(owner: string): Promise<string> {
  const mine = (key: string) => key.startsWith(KEY_PREFIX) && ownerOf(key) === owner
  const local = window.localStorage
  const legacy = Object.fromEntries([...collectLegacyRecords(local)].filter(([key]) => mine(key)))
  const journals: Record<string, JournalEntry>[] = []
  let leftOut = 0
  for (const key of storageKeys(local).filter((k) => k.startsWith(JOURNAL_PREFIX))) {
    try {
      const entries = Object.entries(JSON.parse(local.getItem(key) ?? '{}') as Record<string, JournalEntry>).filter(([k]) => mine(k))
      if (entries.length) journals.push(Object.fromEntries(entries))
    } catch {
      leftOut++
    }
  }
  let records: StoredRecord[] = []
  let databaseRead = true
  try {
    const db = await openDatabase()
    try {
      records = (await readRecords(db)).filter((r) => mine(r.key))
    } finally {
      db.close()
    }
  } catch {
    databaseRead = false // Only the localStorage copy can be read.
  }
  return JSON.stringify({ app: 'my-growth-tracker', format: 'raw', scope: owner ? 'account' : 'preview', exportedAt: new Date().toISOString(), databaseRead, leftOut, indexedDb: records, localStorage: legacy, journals }, null, 2)
}
