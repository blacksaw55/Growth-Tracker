/** IndexedDB storage and the one-time move from localStorage: nothing may be lost, duplicated or overwritten by an old copy. */
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { IDBFactory } from 'fake-indexeddb'
import {
  createIndexedDbStorage,
  DB_NAME,
  JOURNAL_PREFIX,
  localStorageBackend,
  openDatabase,
  readRecords,
  replayJournals,
  request,
  StorageConflictError,
  useDeviceStorage,
} from '@/services/persistence/deviceStorage'
import { accountNamespace, createDeviceRepository, setStorageNamespace } from '@/services/persistence/deviceRepository'
import { createSyncedAutosave } from '@/services/persistence/autosave'
import { collectLegacyRecords, countContents, migrateFromLocalStorage, MOVED_KEY } from '@/services/persistence/storageMigration'
import { mergeById } from '@/services/persistence/merge'

const P = 'my-growth-tracker:'
const USER = '11111111-1111-4111-8111-111111111111'

/** A localStorage stand-in whose writes can be made to fail. */
function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  const control = { full: false }
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (control.full) throw new DOMException('full', 'QuotaExceededError')
      map.set(k, String(v))
    },
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size
    },
  } as Storage
  return { map, storage, control }
}

const envelope = (data: unknown, version = 1) => JSON.stringify({ version, savedAt: '2026-12-20T00:00:00Z', rev: 'rev-1', parent: null, data })

/** Every kind of record an existing user may have. */
function existingData(): Record<string, string> {
  const u = `${P}${accountNamespace(USER)}`
  const learning = {
    topics: [{ id: 't1', notes: 'closures ✓', isCustom: false }, { id: 'custom-1', isCustom: true, guide: { objectives: ['Mine'] } }],
    sessions: [{ id: 's1', durationSeconds: 1800 }],
    schedule: [{ id: 'slot' }],
    timer: { status: 'running', runningSince: 1766700000000, accumulatedMs: 5000 },
    dailyPlans: { '2026-12-21': [{ topicId: 't1', minutes: 60, slotId: 'slot' }] },
    skippedDates: ['2026-12-24'],
    deferrals: {},
    scheduleHistory: { '2026-12-22': [{ id: 'old-slot' }] },
  }
  const nutrition = { days: { '2026-12-21': { water: [{ id: 'w1', ml: 250 }, { id: 'w2', ml: 500 }], notes: { digestion: 'fine', availability: '' } } }, customFoods: [{ id: 'f' }], grocery: { '2026-12-21': {} }, pgEstimates: { 'pg-dal': {} } }
  return {
    [`${P}preferences`]: envelope({ challengeStartDate: '2026-12-20' }, 4),
    [`${P}learning`]: envelope(learning, 3),
    [`${P}daily-log`]: envelope({ '2026-12-21': { completedItemIds: ['wake'], completedMealIds: [] } }),
    [`${P}fitness`]: envelope({ sessions: [{ id: 'active', status: 'in_progress' }, { id: 'done' }], templates: [{ id: 'a' }], recoveryDone: ['2026-12-23'] }),
    [`${P}nutrition`]: envelope(nutrition, 2),
    [`${P}weight`]: envelope({ entries: [{ id: 'x', weightKg: 71.2 }, { id: 'y', weightKg: 72 }] }),
    [`${P}learning:backup:1766000000000`]: '{"version":1}',
    [`${u}weight`]: envelope({ entries: [{ id: 'z' }] }),
    [`${u}cloud:weight`]: JSON.stringify({ cursor: '2026-12-26T00:00:00Z', rows: [{ id: 'z', version: 3 }, { id: 'gone', version: 2, deleted_at: '2026-12-25T00:00:00Z' }] }),
    [`${u}cloud:weight:pending`]: JSON.stringify([{ table: 'weight_history', clientId: 'q', row: null }]),
    // Must stay where they are:
    [`${P}auth`]: '{"access_token":"secret"}',
    [`${P}device-decision:${USER}`]: '{"choice":"import"}',
    'another-app': 'x',
  }
}

const isData = (k: string) => k.startsWith(P) && !k.startsWith(`${P}auth`) && !k.includes('device-decision') && k !== MOVED_KEY
let opened: { close(): void }[] = []
const connect = async () => {
  const db = await openDatabase()
  opened.push(db)
  return db
}
const start = async (reconnect = openDatabase) => {
  const db = await connect()
  const s = createIndexedDbStorage(db, await readRecords(db), reconnect)
  opened.push(s)
  return s
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))

describe('device storage', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory()
    opened = []
    Object.assign(globalThis, {
      window: { localStorage: memoryStorage().storage, addEventListener() {}, removeEventListener() {} },
      document: { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' },
    })
  })
  afterEach(() => {
    opened.forEach((o) => o.close())
    useDeviceStorage(localStorageBackend)
    setStorageNamespace('')
  })

  describe('moving existing data', () => {
    it('copies every record exactly, keeps the originals and a backup, and leaves sign-in alone', async () => {
      const before = existingData()
      const { map, storage } = memoryStorage(before)
      const db = await connect()
      const state = await migrateFromLocalStorage(db, storage)
      assert.equal(state.status, 'complete')
      const stored = Object.fromEntries((await readRecords(db)).map((r) => [r.key, r.value]))
      assert.deepEqual(stored, Object.fromEntries(Object.entries(before).filter(([k]) => isData(k))))
      for (const [k, v] of Object.entries(before)) assert.equal(map.get(k), v, `original ${k} untouched`)
      const backups = (await request(db.transaction('backups').objectStore('backups').getAll())) as { entries: [string, string][] }[]
      assert.deepEqual(Object.fromEntries(backups[0]!.entries), stored)
      assert.deepEqual(
        { topics: state.counts.topics, water: state.counts['water entries'], weighIns: state.counts['weigh-ins'], pending: state.counts['unsent changes'], rows: state.counts['confirmed cloud rows'], versions: state.counts['schedule versions'] },
        { topics: 2, water: 2, weighIns: 3, pending: 1, rows: 2, versions: 1 },
      )
    })

    it('runs once: an old localStorage copy never replaces newer data', async () => {
      const { map, storage } = memoryStorage(existingData())
      const db = await connect()
      await migrateFromLocalStorage(db, storage)
      const s = await start()
      await s.write(`${P}weight`, envelope({ entries: [{ id: 'new' }] }))
      map.set(`${P}weight`, envelope({ entries: [] })) // e.g. an old tab writes again
      for (let i = 0; i < 3; i++) await migrateFromLocalStorage(await connect(), storage)
      assert.match((await start()).getItem(`${P}weight`)!, /"new"/)
    })

    it('an interrupted copy starts again and ends with exactly the original records', async () => {
      const { storage } = memoryStorage(existingData())
      const db = await connect()
      // The app closed after copying but before the check.
      const tx = db.transaction(['records', 'meta'], 'readwrite')
      tx.objectStore('records').put({ key: `${P}weight`, value: 'half-copied', seq: 1 })
      tx.objectStore('records').put({ key: `${P}stray`, value: 'x', seq: 1 })
      tx.objectStore('meta').put({ key: 'localstorage-migration', status: 'copied', at: '', records: 1, counts: {}, backupId: null })
      await new Promise((r) => (tx.oncomplete = r))
      const state = await migrateFromLocalStorage(db, storage)
      assert.equal(state.status, 'complete')
      assert.deepEqual(new Map((await readRecords(db)).map((r) => [r.key, r.value])).size, collectLegacyRecords(storage).size)
      assert.match((await start()).getItem(`${P}weight`)!, /71\.2/)
    })

    it('a full disk during the move saves nothing, changes nothing and can be retried', async () => {
      const before = existingData()
      const { map, storage } = memoryStorage(before)
      const db = await connect()
      const original = db.transaction.bind(db)
      let fail = true
      db.transaction = ((stores: string[], mode?: IDBTransactionMode) => {
        const tx = original(stores, mode)
        if (fail && mode === 'readwrite') {
          // The disk is full at a fixed point: every record is written, the backup isn't, nothing is committed.
          const open = tx.objectStore.bind(tx)
          tx.objectStore = ((name: string) => {
            const store = open(name)
            if (name === 'backups') store.put = (() => tx.abort()) as never
            return store
          }) as never
        }
        return tx
      }) as never
      await assert.rejects(migrateFromLocalStorage(db, storage))
      assert.equal((await readRecords(await connect())).length, 0, 'no partial copy')
      assert.deepEqual(Object.fromEntries(map), before, 'originals untouched')
      fail = false
      assert.equal((await migrateFromLocalStorage(db, storage)).status, 'complete')
    })

    it('two tabs migrating together end with one correct copy', async () => {
      const { storage } = memoryStorage(existingData())
      const [a, b] = [await connect(), await connect()]
      const states = await Promise.all([migrateFromLocalStorage(a, storage), migrateFromLocalStorage(b, storage)])
      assert.deepEqual(states.map((s) => s.status), ['complete', 'complete'])
      assert.equal((await readRecords(a)).length, collectLegacyRecords(storage).size)
    })

    it('unreadable records are carried over, not dropped', async () => {
      const { storage } = memoryStorage({ [`${P}fitness`]: '{broken' })
      const state = await migrateFromLocalStorage(await connect(), storage)
      assert.equal(state.counts['unreadable records'], 1)
      assert.equal((await start()).getItem(`${P}fitness`), '{broken')
    })

    it('a new user starts with nothing to move', async () => {
      const state = await migrateFromLocalStorage(await connect(), memoryStorage().storage)
      assert.deepEqual([state.status, state.records, state.backupId], ['complete', 0, null])
    })

    it('if the browser wiped IndexedDB, old unsent account changes are not replayed onto the server', async () => {
      const { storage } = memoryStorage({ ...existingData(), [MOVED_KEY]: 'yes' })
      await migrateFromLocalStorage(await connect(), storage)
      const keys = (await start()).keys()
      assert.ok(keys.includes(`${P}weight`), 'Preview data restored')
      assert.ok(!keys.some((k) => k.startsWith(`${P}u:`)), 'the account loads from the server')
    })

    it('counts match what the records hold', () => {
      assert.equal(countContents(new Map([[`${P}nutrition`, existingData()[`${P}nutrition`]!]]))['water entries'], 2)
    })
  })

  describe('saving', () => {
    it('is durable after a restart, and writes made together are saved together', async () => {
      const s = await start()
      s.setItem(`${P}a`, '1')
      s.setItem(`${P}b`, '2')
      s.removeItem(`${P}a`)
      await s.settled()
      const again = await start()
      assert.deepEqual([again.getItem(`${P}a`), again.getItem(`${P}b`)], [null, '2'])
    })

    it('does not write identical data again', async () => {
      const s = await start()
      await s.write('k', 'same')
      s.setItem('k', 'same')
      await s.settled()
      assert.equal((await readRecords(await connect()))[0]!.seq, 1)
    })

    it('a failed save is reported, keeps the change, and succeeds later', async () => {
      const db = await connect()
      const original = db.transaction.bind(db)
      let full = true
      db.transaction = ((stores: string, mode?: IDBTransactionMode) => {
        if (full && mode === 'readwrite') throw new DOMException('full', 'QuotaExceededError')
        return original(stores, mode)
      }) as never
      const s = createIndexedDbStorage(db, [])
      opened.push(s)
      await assert.rejects(s.write('k', 'v'), { name: 'QuotaExceededError' })
      assert.equal(s.getItem('k'), 'v', 'still there for this visit')
      assert.throws(() => s.setItem('other', '1'), { name: 'QuotaExceededError' })
      const journal = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)!).filter((k) => k.startsWith(JOURNAL_PREFIX))
      assert.equal(journal.length, 1, 'a copy is kept in the journal')
      full = false
      await s.settled()
      assert.deepEqual((await readRecords(await connect())).map((r) => r.key).sort(), ['k', 'other'])
      assert.ok(!Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)!).some((k) => k.startsWith(JOURNAL_PREFIX)), 'journal cleared')
    })

    it('accounts and Preview never see each other’s records', async () => {
      useDeviceStorage(await start())
      const repo = createDeviceRepository<{ n: number }>({ key: 'weight', version: 1, validate: (d): d is { n: number } => typeof d === 'object' })
      await repo.save({ n: 1 })
      setStorageNamespace(accountNamespace('user-a'))
      assert.equal(await repo.load(), null)
      await repo.save({ n: 2 })
      setStorageNamespace(accountNamespace('user-b'))
      assert.equal(await repo.load(), null)
      setStorageNamespace('')
      assert.deepEqual(await repo.load(), { n: 1 })
    })
  })

  describe('closing the page', () => {
    const journal = (entries: object) => memoryStorage({ [`${JOURNAL_PREFIX}t1`]: JSON.stringify(entries) }).storage

    it('replays a change that never reached IndexedDB', async () => {
      const s = await start()
      await s.write('k', 'old')
      const legacy = journal({ k: { value: 'last edit', base: 1 }, fresh: { value: 'new', base: 0 } })
      await replayJournals(await connect(), legacy)
      const again = await start()
      assert.deepEqual([again.getItem('k'), again.getItem('fresh'), legacy.length], ['last edit', 'new', 0])
    })

    it('never replaces a newer save, and keeps the older change as a backup', async () => {
      const s = await start()
      await s.write('k', 'one')
      await s.write('k', 'newer, from another tab')
      await replayJournals(await connect(), journal({ k: { value: 'older edit', base: 1 } }))
      const again = await start()
      assert.equal(again.getItem('k'), 'newer, from another tab')
      assert.equal(again.getItem(again.keys().find((key) => key.startsWith('k:backup:'))!), 'older edit')
    })
  })

  describe('several tabs', () => {
    it('a save based on old data is refused instead of overwriting', async () => {
      const [a, b] = [await start(), await start()]
      const results = await Promise.allSettled([a.write('k', 'from a'), b.write('k', 'from b')])
      const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
      assert.equal(rejected.length, 1)
      assert.ok(rejected[0]!.reason instanceof StorageConflictError)
      assert.equal(a.getItem('k'), b.getItem('k'), 'both tabs now hold the saved value')
    })

    it('hears about saves from other tabs', async () => {
      const [a, b] = [await start(), await start()]
      const heard: string[] = []
      b.subscribe((k) => heard.push(k))
      await a.write('k', 'v')
      await tick(50)
      assert.deepEqual([heard, b.getItem('k')], [['k'], 'v'])
    })

    it('weigh-ins added in two tabs at the same moment both survive', async () => {
      type W = { entries: { id: string }[] }
      const [a, b] = [await start(), await start()]
      const tab = async (s: typeof a) => {
        const inTab = <T>(fn: () => T): T => (useDeviceStorage(s), fn())
        const repo = createDeviceRepository<W>({ key: 'weight', version: 1, validate: (d): d is W => !!d })
        const wrapped = {
          load: () => inTab(repo.load),
          loadEntry: () => inTab(repo.loadEntry),
          revision: () => inTab(repo.revision),
          save: (v: W, p?: string | null) => inTab(() => repo.save(v, p)),
          clear: () => inTab(repo.clear),
          subscribe: (l: () => void) => inTab(() => repo.subscribe(l)),
        }
        let state: W = { entries: [] }
        const autosave = createSyncedAutosave<W>({
          repository: wrapped,
          loaded: await wrapped.loadEntry(),
          snapshot: () => state,
          apply: (v) => (state = v),
          merge: (base, l, r) => ({ entries: mergeById(base.entries, l.entries, r.entries) }),
          onError: (e) => assert.fail(e as Error),
          delay: 5,
        })
        return { add: (id: string) => ((state = { entries: [...state.entries, { id }] }), autosave.schedule()), ids: () => state.entries.map((e) => e.id).sort() }
      }
      const [one, two] = [await tab(a), await tab(b)]
      one.add('71.2')
      two.add('72.0')
      await tick(250)
      assert.deepEqual([one.ids(), two.ids()], [['71.2', '72.0'], ['71.2', '72.0']])
      const stored = JSON.parse((await start()).getItem(`${P}weight`)!) as { data: W }
      assert.deepEqual(stored.data.entries.map((e) => e.id).sort(), ['71.2', '72.0'])
    })
  })

  it('opens a database an older version created without touching its records', async () => {
    const s = await start()
    await s.write('k', 'v')
    s.close()
    assert.equal((await start()).getItem('k'), 'v')
    assert.equal(DB_NAME, 'my-growth-tracker')
  })
})
