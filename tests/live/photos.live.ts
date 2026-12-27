/**
 * LIVE photo storage with test account A: the private bucket and its rules, using the app's own upload code.
 * The "photo" is a few made-up bytes. Every file is removed afterwards; nothing else is touched.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { createPhotoCloud, PHOTO_BUCKET, photoPath } from '@/services/photos/photoCloud'

const env: Record<string, string | undefined> = {}
for (const file of ['.env.local', '.env.test.local']) {
  if (!existsSync(file)) continue
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) env[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '')
  }
}
Object.assign(env, process.env)
const ready = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD'].every((k) => env[k])

describe('LIVE private photo storage', { skip: ready ? false : 'not configured — set up .env.local and .env.test.local' }, () => {
  const connect = () => createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const owner = connect()
  const visitor = connect()
  const file = randomUUID()
  const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, n, 0xff, 0xd9]).buffer
  let userId = ''
  before(async () => {
    const { data, error } = await owner.auth.signInWithPassword({ email: env.TEST_USER_A_EMAIL!, password: env.TEST_USER_A_PASSWORD! })
    assert.equal(error, null)
    userId = data.user!.id
  })
  after(async () => {
    if (userId) await owner.storage.from(PHOTO_BUCKET).remove([photoPath(userId, file, false), photoPath(userId, file, true)])
    await owner.auth.signOut({ scope: 'local' })
  })
  const bucket = (c = owner) => c.storage.from(PHOTO_BUCKET)

  it('the app uploads both sizes, twice is harmless, and the bytes come back unchanged', async () => {
    const cloud = createPhotoCloud(owner, userId)
    await cloud.upload(file, jpeg(1), jpeg(2))
    await cloud.upload(file, jpeg(1), jpeg(2))
    assert.deepEqual(new Uint8Array(await cloud.download(file, false)), new Uint8Array(jpeg(1)))
    assert.deepEqual(new Uint8Array(await cloud.download(file, true)), new Uint8Array(jpeg(2)))
  })
  it('there is no public address, and a visitor can’t download, list, add or delete', async () => {
    const path = photoPath(userId, file, false)
    assert.ok((await fetch(bucket().getPublicUrl(path).data.publicUrl)).status >= 400)
    assert.ok((await bucket(visitor).download(path)).error)
    assert.deepEqual((await bucket(visitor).list(userId)).data ?? [], [])
    assert.ok((await bucket(visitor).upload(photoPath(userId, randomUUID(), false), jpeg(1), { contentType: 'image/jpeg' })).error)
    await bucket(visitor).remove([path])
    assert.equal((await bucket().download(path)).error, null, 'still there')
  })
  it('nothing can be written into another person’s folder or under another name', async () => {
    const put = (path: string) => bucket().upload(path, jpeg(1), { contentType: 'image/jpeg' })
    for (const path of [photoPath(randomUUID(), randomUUID(), false), `${userId}/holiday.jpg`, `${randomUUID()}.jpg`, `${userId}/x/${randomUUID()}.jpg`]) assert.ok((await put(path)).error, path.replace(userId, '<own>'))
  })
  it('only JPEG up to 5 MB', async () => {
    assert.ok((await bucket().upload(photoPath(userId, randomUUID(), false), jpeg(1), { contentType: 'image/png' })).error)
    assert.ok((await bucket().upload(photoPath(userId, randomUUID(), false), new Uint8Array(5 * 1024 * 1024 + 1).buffer, { contentType: 'image/jpeg' })).error)
  })
  it('deleting removes both files', async () => {
    await createPhotoCloud(owner, userId).remove(file)
    assert.deepEqual((await bucket().list(userId)).data, [])
  })
})
