/** A backup holds one owner's data: Preview or one account. Nothing of anyone else, wherever it is stored. */
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { IDBFactory } from 'fake-indexeddb'
import { AUTH_STORAGE_KEY, recoveryOwner } from '@/services/cloud/offlineAccount'
import { accountNamespace } from '@/services/persistence/deviceRepository'
import { JOURNAL_PREFIX, openDatabase, readRecords } from '@/services/persistence/deviceStorage'
import { migrateFromLocalStorage, ownerOf, rawBackup } from '@/services/persistence/storageMigration'

const P = 'my-growth-tracker:'
const [A, B] = ['aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222']
const [nsA, nsB] = [accountNamespace(A), accountNamespace(B)]
let map: Map<string, string>
let storage: Storage

const saved = (secret: string) => JSON.stringify({ version: 1, savedAt: '2026-12-20T00:00:00Z', rev: 'r', parent: null, data: { entries: [{ id: secret, note: secret }] } })
/** Each owner's marker appears in every place their data can be. */
const everywhere = (ns: string, who: string) => ({
  [`${P}${ns}weight`]: saved(`${who}-old`),
  [`${P}${ns}weight:backup:1766000000000`]: saved(`${who}-earlier`),
  ...(ns ? { [`${P}${ns}cloud:weight`]: JSON.stringify({ rows: [{ id: `${who}-cloud` }] }), [`${P}${ns}cloud:weight:pending`]: JSON.stringify([{ clientId: `${who}-pending` }]) } : {}),
})
const put = async (key: string, value: string) => {
  const db = await openDatabase()
  const tx = db.transaction('records', 'readwrite')
  tx.objectStore('records').put({ key, value, seq: 2 })
  await new Promise((ok) => (tx.oncomplete = ok))
  db.close()
}
const signIn = (id: string) => map.set(AUTH_STORAGE_KEY, JSON.stringify({ access_token: 'token-secret', refresh_token: 'token-secret', expires_at: 1, user: { id } }))

describe('backup privacy', () => {
  beforeEach(async () => {
    globalThis.indexedDB = new IDBFactory()
    map = new Map(Object.entries({ ...everywhere('', 'preview'), ...everywhere(nsA, 'alice'), ...everywhere(nsB, 'bob'), [`${P}device-decision:${A}`]: '{}', 'other-app': 'x' }))
    storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size } } as Storage
    Object.assign(globalThis, { window: { localStorage: storage }, localStorage: storage })
    const db = await openDatabase()
    await migrateFromLocalStorage(db, storage)
    db.close()
    // Newer saves in the database, and one journal holding several owners' unsaved changes.
    for (const [ns, who] of [['', 'preview'], [nsA, 'alice'], [nsB, 'bob']] as const) await put(`${P}${ns}learning`, saved(`${who}-new`))
    map.set(`${JOURNAL_PREFIX}tab`, JSON.stringify(Object.fromEntries([['', 'preview'], [nsA, 'alice'], [nsB, 'bob']].map(([ns, who]) => [`${P}${ns}fitness`, { value: saved(`${who}-journal`), base: 0 }]))))
  })

  const only = (text: string, who: string) => {
    for (const other of ['preview', 'alice', 'bob']) if (other !== who) assert.ok(!text.includes(`${other}-`), `${who}'s backup holds data of ${other}`)
    for (const [name, id] of [['alice', A], ['bob', B]] as const) if (name !== who) assert.ok(!text.includes(id), `${who}'s backup names account ${name}`)
    assert.doesNotMatch(text, /token-secret|other-app|device-decision/)
    const places = ['old', 'earlier', 'new', 'journal', ...(who === 'preview' ? [] : ['cloud', 'pending'])]
    for (const place of places) assert.ok(text.includes(`${who}-${place}`), `${who}'s own “${place}” data is in the backup`)
  }

  it('after account A signs out, Preview exports only Preview data', async () => {
    signIn(A)
    map.delete(AUTH_STORAGE_KEY)
    only(await rawBackup(''), 'preview')
  })
  it('account B can’t export account A’s data, and A still gets all of its own', async () => {
    signIn(B)
    only(await rawBackup(nsB), 'bob')
    signIn(A)
    only(await rawBackup(nsA), 'alice')
  })
  it('the recovery screen follows the same rule, even when the database can’t be opened', async () => {
    assert.equal(recoveryOwner(), '', 'signed out: Preview')
    signIn(A)
    assert.equal(recoveryOwner(), nsA, 'an expired sign-in is still account A')
    globalThis.indexedDB = { open: () => { throw new Error('broken') } } as never
    const text = await rawBackup(recoveryOwner())
    const backup = JSON.parse(text) as { databaseRead: boolean; indexedDb: unknown[] }
    assert.deepEqual([backup.databaseRead, backup.indexedDb], [false, []])
    assert.ok(text.includes('alice-old') && text.includes('alice-journal'))
    assert.doesNotMatch(text, /preview-|bob-/)
    map.set(AUTH_STORAGE_KEY, '{damaged')
    assert.equal(recoveryOwner(), '', 'an unreadable sign-in never opens an account')
  })
  it('a damaged journal is left out and counted, because its owner is unknown', async () => {
    map.set(`${JOURNAL_PREFIX}broken`, `{"${P}${nsB}weight": bob-broken`)
    const text = await rawBackup(nsA)
    assert.equal((JSON.parse(text) as { leftOut: number }).leftOut, 1)
    assert.doesNotMatch(text, /bob-/)
    assert.ok(map.has(`${JOURNAL_PREFIX}broken`), 'it stays on the device')
  })
  it('similar-looking ids and damaged keys never match another owner', () => {
    assert.equal(ownerOf(`${P}u:${A}:weight`), nsA)
    assert.notEqual(ownerOf(`${P}u:${A}0:weight`), nsA)
    assert.notEqual(ownerOf(`${P}u::weight`), '')
  })
  it('making a backup changes and deletes nothing, including the migration backup', async () => {
    const state = async () => {
      const db = await openDatabase()
      const all = await new Promise((ok) => { const r = db.transaction('backups').objectStore('backups').getAll(); r.onsuccess = () => ok(r.result) })
      const out = JSON.stringify([await readRecords(db), all, [...map]])
      db.close()
      return out
    }
    const before = await state()
    for (const owner of ['', nsA, nsB]) await rawBackup(owner)
    assert.equal(await state(), before)
    assert.ok(before.includes('localstorage-'), 'the migration backup is still there')
  })
})
