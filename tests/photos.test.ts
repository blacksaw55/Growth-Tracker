/** Photo files: checks, the upload queue, replacing, deleting, and nobody else's photos. The cloud is a stand-in with the same rules. */
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, beforeEach, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'
import type { ProcessedPhoto } from '@/services/photos/process'

const h = await setupStores('2026-12-21T03:00:00Z')
const { setStorageNamespace, accountNamespace } = await import('@/services/persistence')
const { useSyncStore } = await import('@/stores/sync')
const { useAuthStore } = await import('@/stores/auth')
const { useJourneyStore } = await import('@/stores/journey')
const { usePhotosStore, dropCachedPhotos } = await import('@/stores/photos')
const files = await import('@/services/photos/photoFiles')
const { checkDimensions, checkFile, hasMetadata, MAX_INPUT_BYTES, sniffFormat } = await import('@/services/photos/validate')
const { crc32, makeZip } = await import('@/services/photos/archive')

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
const wait = async () => { for (let i = 0; i < 60; i++) await new Promise<void>((r) => setImmediate(r)) }
const picture = (n: number): ProcessedPhoto => ({ full: new Uint8Array([0xff, 0xd8, 0xff, n]).buffer, thumb: new Uint8Array([0xff, 0xd8, n]).buffer, width: 900, height: 1200, hash: `hash-${n}` })
const details = { date: '2026-12-20', view: 'front', label: '', caption: '', notes: '', measurementId: null } as const

/** Files by path; like the real bucket it refuses to overwrite and lets a user reach only their own folder. */
const cloud = new Map<string, ArrayBuffer>()
const uploads: string[] = []
let failing: string | null = null
const clientFor = (userId: string) => ({ storage: { from: (bucket: string) => {
  assert.equal(bucket, 'progress-photos')
  const own = (path: string) => assert.ok(path.startsWith(`${userId}/`), 'only the own folder')
  return {
    async upload(path: string, data: ArrayBuffer, o: { contentType: string; upsert: boolean }) {
      own(path)
      assert.deepEqual([o.contentType, o.upsert], ['image/jpeg', false])
      uploads.push(path)
      if (failing) return { error: { message: failing } }
      if (cloud.has(path)) return { error: { message: 'The resource already exists' } }
      cloud.set(path, data)
      return { error: null }
    },
    async download(path: string) { own(path); const d = cloud.get(path); return d ? { data: new Blob([d]), error: null } : { data: null, error: { message: 'Object not found' } } },
    async remove(paths: string[]) { paths.forEach(own); if (failing) return { error: { message: failing } }; paths.forEach((p) => cloud.delete(p)); return { error: null } },
  }
} } })

async function signIn(userId: string | null, state = 'synced') {
  setStorageNamespace(userId ? accountNamespace(userId) : '')
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const sync = useSyncStore()
  const auth = useAuthStore()
  Object.assign(auth, { client: () => (userId ? clientFor(userId) : null) })
  auth.user = userId ? ({ id: userId } as never) : null
  const network = { online: true }
  Object.defineProperties(sync, { mode: { get: () => (userId ? 'account' : 'preview') }, overall: { get: () => (network.online ? state : 'offline') }, online: { get: () => network.online }, pendingChanges: { get: () => 0 }, setupPending: { get: () => false } })
  const journey = useJourneyStore()
  journey.status = 'ready'
  const photos = usePhotosStore()
  await photos.init()
  await wait()
  return { photos, journey, network }
}

describe('checking a picked file', () => {
  const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])))
  const jpeg = bytes(0xff, 0xd8, 0xff, 0xe0)
  it('goes by the real format, not the name', () => {
    assert.equal(sniffFormat(jpeg), 'jpeg')
    assert.equal(sniffFormat(bytes(0x89, 'PNG')), 'png')
    assert.equal(sniffFormat(bytes('RIFF', 0, 0, 0, 0, 'WEBP')), 'webp')
    assert.equal(sniffFormat(bytes(0, 0, 0, 24, 'ftypheic')), 'heic')
    assert.equal(checkFile({ size: 10, type: 'image/jpeg' }, jpeg), null)
    assert.match(checkFile({ size: 10, type: 'image/jpeg' }, bytes('<html>'))!, /isn’t a photo/)
    assert.match(checkFile({ size: 10, type: 'image/gif' }, bytes('GIF89a'))!, /GIF/)
    assert.match(checkFile({ size: 10, type: 'image/svg+xml' }, bytes('<svg'))!, /isn’t a photo/)
  })
  it('limits size and dimensions', () => {
    assert.match(checkFile({ size: MAX_INPUT_BYTES + 1, type: 'image/jpeg' }, jpeg)!, /limit is 25 MB/)
    assert.match(checkFile({ size: 0, type: 'image/jpeg' }, jpeg)!, /empty/)
    assert.match(checkDimensions(100, 900)!, /too small/)
    assert.match(checkDimensions(20000, 20000)!, /too many/)
    assert.equal(checkDimensions(3000, 4000), null)
  })
  it('finds camera and location details in a JPEG', () => {
    const seg = (marker: number, body: number[]) => [0xff, marker, 0, body.length + 2, ...body]
    assert.equal(hasMetadata(new Uint8Array([0xff, 0xd8, ...seg(0xe0, [1, 2]), 0xff, 0xda, 0, 2])), false)
    assert.equal(hasMetadata(new Uint8Array([0xff, 0xd8, ...seg(0xe0, [1, 2]), ...seg(0xe1, [69, 120]), 0xff, 0xda, 0, 2])), true)
  })
})

describe('photo files', () => {
  after(() => h.reset())
  beforeEach(async () => {
    await wait() // the previous test's uploads
    cloud.clear()
    uploads.length = 0
    failing = null
    h.memory.clear()
    for (const owner of ['', accountNamespace(A), accountNamespace(B)]) {
      for (const f of await files.listFiles(owner)) await files.deleteFile(owner, f.fileId)
      for (const id of await files.listRemovals(owner)) await files.finishRemoval(owner, id)
    }
  })

  it('uploads both sizes to the own folder, once, then keeps only the preview here', async () => {
    const { photos, journey } = await signIn(A)
    assert.ok((await photos.add(picture(1), details)).ok)
    await wait()
    const id = journey.photos[0]!.fileId
    assert.deepEqual([...cloud.keys()].sort(), [`${A}/${id}-thumb.jpg`, `${A}/${id}.jpg`])
    assert.equal(journey.photos[0]!.uploaded, true)
    await Promise.all([photos.run(), photos.run(), photos.run()])
    assert.equal(uploads.length, 2, 'never uploaded twice')
    const local = await files.loadFile(accountNamespace(A), id)
    assert.deepEqual([local!.full, local!.pending], [null, false])
    assert.equal(photos.stateOf(journey.photos[0]!), 'stored')
    assert.equal((await photos.read(journey.photos[0]!, false)).byteLength, 4)
  })
  it('the same photo can’t be added twice', async () => {
    const { photos, journey } = await signIn(A)
    await photos.add(picture(1), details)
    const again = await photos.add(picture(1), { ...details, view: 'side' })
    assert.equal(again.ok, false)
    assert.equal(journey.photos.length, 1)
  })
  it('offline: kept here, uploaded later', async () => {
    const { photos, journey, network } = await signIn(A)
    network.online = false
    await photos.add(picture(2), details)
    await wait()
    assert.deepEqual([cloud.size, photos.stateOf(journey.photos[0]!), photos.availableOffline(journey.photos[0]!)], [0, 'waiting', true])
    network.online = true
    await photos.run()
    assert.deepEqual([cloud.size, journey.photos[0]!.uploaded], [2, true])
  })
  it('added offline, page refreshed: goes up as soon as the login is confirmed again', async () => {
    const { photos, journey } = await signIn(A)
    const auth = useAuthStore()
    auth.unverified = true
    await photos.add(picture(30), details)
    await wait()
    assert.equal(cloud.size, 0, 'nothing is sent before the login is confirmed')
    const synced = (at: string) => { useSyncStore().statuses.journey = { status: 'synced', lastSyncedAt: at, pending: 0, error: null } as never }
    synced('2026-12-21T03:00:01.000Z')
    await wait()
    assert.deepEqual([auth.unverified, cloud.size], [true, 0], 'no login on this device: a sync time proves nothing')
    auth.session = { user: { id: A } } as never
    synced('2026-12-21T02:59:00.000Z')
    await wait()
    assert.deepEqual([auth.unverified, cloud.size], [true, 0], 'a time remembered from an earlier visit proves nothing')
    synced('2026-12-21T03:00:02.000Z')
    await wait()
    assert.equal(auth.unverified, false)
    assert.deepEqual([cloud.size, journey.photos[0]!.uploaded], [2, true])
  })
  it('a failed upload keeps the photo and says so; a retry finishes it', async () => {
    const { photos, journey } = await signIn(A)
    failing = 'server error'
    await photos.add(picture(3), details)
    await wait()
    assert.match(photos.error!, /not uploaded yet: server error/)
    assert.equal(journey.photos[0]!.uploaded, false)
    failing = 'Bucket not found'
    await photos.run()
    assert.match(photos.error!, /isn’t set up/)
    failing = null
    // The first answer may have been lost after the file arrived: that isn't an error.
    cloud.set(`${A}/${journey.photos[0]!.fileId}-thumb.jpg`, picture(3).thumb)
    await photos.run()
    assert.deepEqual([photos.error, journey.photos[0]!.uploaded, cloud.size], [null, true, 2])
  })
  it('replacing: the old photo stays until the new one is confirmed', async () => {
    const { photos, journey } = await signIn(A)
    await photos.add(picture(4), details)
    await wait()
    const old = journey.photos[0]!.fileId
    failing = 'server error'
    assert.ok((await photos.replace(journey.photos[0]!.id, picture(5))).ok)
    await wait()
    assert.equal(journey.photos[0]!.fileId, old)
    assert.ok(cloud.has(`${A}/${old}.jpg`))
    assert.equal(photos.replacementWaiting(journey.photos[0]!), true)
    failing = null
    await photos.run()
    const now = journey.photos[0]!
    assert.notEqual(now.fileId, old)
    assert.deepEqual([now.hash, now.uploaded, [...cloud.keys()].sort()], ['hash-5', true, [`${A}/${now.fileId}-thumb.jpg`, `${A}/${now.fileId}.jpg`]])
  })
  it('replacing before the first upload finished leaves only the new files', async () => {
    const { photos, journey, network } = await signIn(A)
    network.online = false
    await photos.add(picture(20), details)
    await photos.replace(journey.photos[0]!.id, picture(21))
    network.online = true
    await photos.run()
    const id = journey.photos[0]!.fileId
    assert.deepEqual([[...cloud.keys()].sort(), (await files.listFiles(accountNamespace(A))).length], [[`${A}/${id}-thumb.jpg`, `${A}/${id}.jpg`], 1])
  })
  it('deleting: gone here at once, and from the cloud when it can be reached', async () => {
    const { photos, journey } = await signIn(A)
    await photos.add(picture(6), details)
    await wait()
    failing = 'server error'
    assert.ok((await photos.remove(journey.photos[0]!.id)).ok)
    await wait()
    assert.deepEqual([journey.photos.length, cloud.size, (await files.listFiles(accountNamespace(A))).length, (await files.listRemovals(accountNamespace(A))).length], [0, 2, 0, 1])
    failing = null
    await photos.run()
    assert.deepEqual([cloud.size, (await files.listRemovals(accountNamespace(A))).length], [0, 0])
  })
  it('deleted while waiting to upload: no file is left behind', async () => {
    const { photos, journey, network } = await signIn(A)
    network.online = false
    await photos.add(picture(7), details)
    await photos.remove(journey.photos[0]!.id)
    network.online = true
    await photos.run()
    assert.equal(cloud.size, 0)
    assert.equal(photos.usage.count, 0)
  })
  it('another account and Preview see nothing; signing out clears downloaded copies but never unsent photos', async () => {
    const a = await signIn(A)
    await a.photos.add(picture(8), details)
    await wait()
    a.network.online = false
    await a.photos.add(picture(9), { ...details, view: 'side' })
    await dropCachedPhotos(A)
    assert.deepEqual((await files.listFiles(accountNamespace(A))).map((f) => f.pending), [true])
    const id = a.journey.photos.find((p) => p.hash === 'hash-9')!.fileId
    for (const who of [B, null]) {
      const { photos } = await signIn(who)
      assert.deepEqual([photos.usage.count, Object.keys(photos.local).length], [0, 0])
      await assert.rejects(photos.read({ fileId: id, uploaded: false }, false))
      await assert.rejects(photos.read({ fileId: id, uploaded: true }, false))
    }
    // Back in A, but its list couldn't be loaded: the waiting photo must not be taken for a deleted one.
    const back = await signIn(A, 'error')
    await back.photos.run()
    assert.equal(back.photos.usage.pending, 1)
    assert.equal((await files.listRemovals(accountNamespace(A))).length, 0)
  })
  it('"keep on this device" is your choice and survives signing out', async () => {
    const { photos, journey, network } = await signIn(A)
    await photos.add(picture(10), details)
    await wait()
    assert.equal(photos.availableOffline(journey.photos[0]!), false)
    network.online = false
    await assert.rejects(photos.read(journey.photos[0]!, false), /Connect to the internet/)
    network.online = true
    await photos.setKeepOffline(true)
    network.online = false
    assert.equal((await photos.read(journey.photos[0]!, false)).byteLength, 4)
    await dropCachedPhotos(A)
    assert.equal((await files.listFiles(accountNamespace(A))).length, 1)
    await photos.setKeepOffline(false)
    assert.equal(photos.availableOffline(journey.photos[0]!), false)
  })
  it('Preview keeps photos here only, and importing copies them without removing the originals', async () => {
    const { photos, journey } = await signIn(null)
    await photos.add(picture(11), details)
    await wait()
    assert.deepEqual([photos.stateOf(journey.photos[0]!), cloud.size], ['device', 0])
    const id = journey.photos[0]!.fileId
    assert.equal(await files.copyFiles('', accountNamespace(A), [id, 'missing']), 1)
    assert.equal(await files.copyFiles('', accountNamespace(A), [id]), 0, 'not twice')
    assert.equal((await files.loadFile(accountNamespace(A), id))!.pending, true)
    assert.ok((await files.loadFile('', id))!.full)
  })
  it('the JSON export lists photos and holds no pictures', async () => {
    const { photos, journey } = await signIn(A)
    await photos.add(picture(12), details)
    const text = JSON.stringify(journey.exportState())
    assert.match(text, /"view":"front"/)
    assert.doesNotMatch(text, /base64|data:image|"full"|"thumb"/)
  })
  it('the ZIP backup holds the exact files', async () => {
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
    const zip = Buffer.from(await makeZip([{ name: 'a.jpg', data: new Uint8Array([1, 2, 3]) }, { name: 'é.jpg', data: new Uint8Array([4]) }]).arrayBuffer())
    assert.equal(zip.readUInt32LE(0), 0x04034b50)
    const end = zip.length - 22
    assert.deepEqual([zip.readUInt32LE(end), zip.readUInt16LE(end + 10)], [0x06054b50, 2])
    assert.equal(zip.readUInt32LE(zip.readUInt32LE(end + 16)), 0x02014b50)
  })
  it('photos can never end up in the offline app cache or in logs', () => {
    const sw = readFileSync('src/sw.ts', 'utf8')
    assert.doesNotMatch(sw, /storage\/v1|runtimeCaching|CacheFirst|StaleWhileRevalidate/)
    for (const f of ['stores/photos.ts', 'services/photos/photoCloud.ts', 'services/photos/photoFiles.ts', 'services/photos/process.ts']) assert.doesNotMatch(readFileSync(`src/${f}`, 'utf8'), /console\.|getPublicUrl|service_role/, f)
  })
})
