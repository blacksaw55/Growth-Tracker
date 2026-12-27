/**
 * Photo files on this device, in their own IndexedDB database (never in the
 * tracker data, localStorage, the JSON export or the offline app cache).
 *
 * Every key starts with its owner ('' = Preview, `u:<id>:` = an account) and
 * every function takes the owner, so one account can't reach another's files.
 *
 * What stays here:
 *   • a photo waiting to be uploaded: always, until the upload is confirmed
 *   • small previews: kept, so the list opens fast
 *   • full photos: kept only while "Keep photos on this device" is on
 */
export const PHOTO_DB = 'my-growth-tracker-photos'

export interface PhotoFile {
  key: string
  owner: string
  fileId: string
  /** Null = only the small preview is here. */
  full: ArrayBuffer | null
  thumb: ArrayBuffer
  /** Not confirmed in the cloud yet: never removed to save space. */
  pending: boolean
  /** This file will take the place of a photo's current one once it is uploaded; until then the old one stays in use. */
  replaces?: { photoId: string; width: number; height: number; bytes: number; hash: string }
}
interface Removal { key: string; owner: string; fileId: string }

const request = <T>(r: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error ?? new Error('Photo storage failed')) })
let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('This browser can’t store photos.'))
    const r = indexedDB.open(PHOTO_DB, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('files', { keyPath: 'key' }).createIndex('owner', 'owner')
      // Cloud files to delete once there is a connection.
      r.result.createObjectStore('removals', { keyPath: 'key' }).createIndex('owner', 'owner')
    }
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); opening = null }
      r.result.onclose = () => (opening = null)
      resolve(r.result)
    }
    r.onerror = () => reject(r.error ?? new Error('Photo storage couldn’t be opened.'))
  }).catch((e: unknown) => { opening = null; throw e })
  return opening
}
async function write(stores: string[], action: (tx: IDBTransaction) => void): Promise<void> {
  const tx = (await open()).transaction(stores, 'readwrite')
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error?.name === 'QuotaExceededError' ? new Error('This device’s storage is full, so the photo couldn’t be saved. Free up some space and try again.') : (tx.error ?? new Error('The photo couldn’t be saved.')))
  })
  action(tx)
  return done
}
const keyOf = (owner: string, fileId: string): string => `${owner}|${fileId}`

export const saveFile = (owner: string, file: Omit<PhotoFile, 'key' | 'owner'>): Promise<void> => write(['files'], (tx) => void tx.objectStore('files').put({ ...file, owner, key: keyOf(owner, file.fileId) } satisfies PhotoFile))
export async function loadFile(owner: string, fileId: string): Promise<PhotoFile | null> {
  return ((await request((await open()).transaction('files').objectStore('files').get(keyOf(owner, fileId)))) as PhotoFile | undefined) ?? null
}
export async function listFiles(owner: string): Promise<PhotoFile[]> {
  return (await request((await open()).transaction('files').objectStore('files').index('owner').getAll(owner))) as PhotoFile[]
}
export const deleteFile = (owner: string, fileId: string): Promise<void> => write(['files'], (tx) => void tx.objectStore('files').delete(keyOf(owner, fileId)))

/** Removes the local file and remembers to delete the cloud copy, in one step. */
export const queueRemoval = (owner: string, fileId: string): Promise<void> => write(['files', 'removals'], (tx) => {
  tx.objectStore('files').delete(keyOf(owner, fileId))
  tx.objectStore('removals').put({ key: keyOf(owner, fileId), owner, fileId } satisfies Removal)
})
export async function listRemovals(owner: string): Promise<string[]> {
  return ((await request((await open()).transaction('removals').objectStore('removals').index('owner').getAll(owner))) as Removal[]).map((r) => r.fileId)
}
export const finishRemoval = (owner: string, fileId: string): Promise<void> => write(['removals'], (tx) => void tx.objectStore('removals').delete(keyOf(owner, fileId)))

/** Copies Preview photos into an account when you import your Preview data. The Preview copies stay. */
export async function copyFiles(from: string, to: string, fileIds: readonly string[]): Promise<number> {
  let copied = 0
  for (const id of fileIds) {
    const file = await loadFile(from, id)
    if (!file?.full || (await loadFile(to, id))) continue
    await saveFile(to, { fileId: id, full: file.full, thumb: file.thumb, pending: true })
    copied += 1
  }
  return copied
}
export async function filesSize(owner: string): Promise<{ count: number; bytes: number; pending: number }> {
  const files = await listFiles(owner)
  return { count: files.length, bytes: files.reduce((s, f) => s + (f.full?.byteLength ?? 0) + f.thumb.byteLength, 0), pending: files.filter((f) => f.pending).length }
}
