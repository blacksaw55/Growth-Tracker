import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { accountNamespace, KEY_PREFIX, storageNamespace } from '@/services/persistence'
import { createPhotoCloud, NoPhotoStorageError, type PhotoCloud } from '@/services/photos/photoCloud'
import * as files from '@/services/photos/photoFiles'
import type { ProcessedPhoto } from '@/services/photos/process'
import type { ActionResult } from '@/types/common'
import type { ProgressPhoto } from '@/types/journey'
import { useAuthStore } from './auth'
import { useJourneyStore, type PhotoInput } from './journey'
import { useSyncStore } from './sync'

const offlineKey = (owner: string): string => `${KEY_PREFIX}${owner}photos-offline`
const keepsOffline = (owner: string): boolean => {
  try {
    return localStorage.getItem(offlineKey(owner)) === 'yes'
  } catch {
    return false
  }
}
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** On sign-out: removes this account's downloaded copies. Photos still waiting to be uploaded always stay. */
export async function dropCachedPhotos(userId: string): Promise<void> {
  const owner = accountNamespace(userId)
  if (keepsOffline(owner)) return
  for (const f of await files.listFiles(owner)) if (!f.pending) await files.deleteFile(owner, f.fileId)
}

export type PhotoState = 'device' | 'waiting' | 'uploading' | 'stored' | 'elsewhere'

/**
 * Progress photo files: saved on this device first, then uploaded to your own
 * private folder. Details (date, caption …) are in the journey store and sync
 * like everything else.
 */
export const usePhotosStore = defineStore('photos', () => {
  const journey = useJourneyStore()
  const sync = useSyncStore()
  const auth = useAuthStore()
  const owner = storageNamespace()
  const isAccount = computed(() => sync.mode === 'account')

  let cloud: PhotoCloud | null = null
  const cloudFor = (): PhotoCloud | null => {
    const client = auth.client()
    if (!isAccount.value || !client || !auth.user) return null
    return (cloud ??= createPhotoCloud(client, auth.user.id))
  }

  const local = ref<Record<string, { pending: boolean; hasFull: boolean; replacesPhoto?: string }>>({})
  const usage = ref<{ count: number; bytes: number; pending: number }>({ count: 0, bytes: 0, pending: 0 })
  const uploading = ref<{ fileId: string; done: number; total: number } | null>(null)
  const error = ref<string | null>(null)
  const keepOffline = ref(keepsOffline(owner))
  const ready = ref(false)

  async function refresh(): Promise<void> {
    const list = await files.listFiles(owner)
    local.value = Object.fromEntries(list.map((f) => [f.fileId, { pending: f.pending, hasFull: f.full !== null, ...(f.replaces ? { replacesPhoto: f.replaces.photoId } : {}) }]))
    usage.value = { count: list.length, bytes: list.reduce((s, f) => s + (f.full?.byteLength ?? 0) + f.thumb.byteLength, 0), pending: list.filter((f) => f.pending).length }
  }

  let started = false
  async function init(): Promise<void> {
    if (started) return
    started = true
    try {
      await refresh()
    } catch (e) {
      error.value = message(e)
    }
    ready.value = true
    if (!isAccount.value) return
    window.addEventListener('online', () => void run())
    // After every successful sync: the details are safe, so files can follow. Also once the login is
    // confirmed: after an offline refresh that happens later than the reconnect and the first sync.
    watch(() => [sync.overall, sync.lastSyncedAt, auth.unverified], () => { if (sync.overall === 'synced') void run() }, { immediate: true })
  }

  const newFileId = (): string => crypto.randomUUID()

  async function add(photo: ProcessedPhoto, details: Pick<PhotoInput, 'date' | 'view' | 'label' | 'caption' | 'notes' | 'measurementId'>): Promise<ActionResult> {
    if (journey.photoWithHash(photo.hash)) return { ok: false, error: 'You’ve already added this photo.' }
    const fileId = newFileId()
    try {
      // File first: a photo is never listed without its picture.
      await files.saveFile(owner, { fileId, full: photo.full, thumb: photo.thumb, pending: isAccount.value })
    } catch (e) {
      return { ok: false, error: message(e) }
    }
    const result = journey.addPhoto({ ...details, fileId, width: photo.width, height: photo.height, bytes: photo.full.byteLength, hash: photo.hash })
    if (!result.ok) await files.deleteFile(owner, fileId)
    await refresh()
    void run()
    return result
  }

  /** The old picture stays in use, and in the cloud, until the new one is confirmed there. */
  async function replace(id: string, photo: ProcessedPhoto): Promise<ActionResult> {
    const current = journey.photos.find((p) => p.id === id)
    if (!current) return { ok: false, error: 'Photo not found.' }
    if (journey.photoWithHash(photo.hash)) return { ok: false, error: 'You’ve already added this photo.' }
    const fileId = newFileId()
    const oldFile = current.fileId // read now: `current` changes with the update below
    const details = { width: photo.width, height: photo.height, bytes: photo.full.byteLength, hash: photo.hash }
    try {
      if (isAccount.value && current.uploaded) {
        // An earlier replacement that never went up is no longer wanted.
        for (const f of await files.listFiles(owner)) if (f.replaces?.photoId === id) await files.deleteFile(owner, f.fileId)
        await files.saveFile(owner, { fileId, full: photo.full, thumb: photo.thumb, pending: true, replaces: { photoId: id, ...details } })
      } else {
        await files.saveFile(owner, { fileId, full: photo.full, thumb: photo.thumb, pending: isAccount.value })
        const result = journey.updatePhoto(id, { fileId, ...details, uploaded: false })
        if (!result.ok) {
          await files.deleteFile(owner, fileId)
          return result
        }
        // In an account the first file may be going up right now, so its cloud copy is cleaned up too.
        if (isAccount.value) await files.queueRemoval(owner, oldFile)
        else await files.deleteFile(owner, oldFile)
      }
    } catch (e) {
      return { ok: false, error: message(e) }
    }
    await refresh()
    void run()
    return { ok: true }
  }

  async function remove(id: string): Promise<ActionResult> {
    const photo = journey.photos.find((p) => p.id === id)
    if (!photo) return { ok: false, error: 'Photo not found.' }
    try {
      for (const f of await files.listFiles(owner)) if (f.replaces?.photoId === id) await files.queueRemoval(owner, f.fileId)
      if (isAccount.value) await files.queueRemoval(owner, photo.fileId)
      else await files.deleteFile(owner, photo.fileId)
    } catch (e) {
      return { ok: false, error: message(e) }
    }
    journey.removePhoto(id)
    await refresh()
    void run()
    return { ok: true }
  }

  // ── Upload queue ─────────────────────────────────────────────────────────
  let running: Promise<void> | null = null
  let again = false
  let retry: ReturnType<typeof setTimeout> | null = null
  let delay = 15_000

  /** Uploads what is waiting and cleans up deleted files. One run at a time; safe to call often. */
  function run(): Promise<void> {
    if (running) {
      again = true
      return running
    }
    running = work().finally(() => {
      running = null
      if (again) {
        again = false
        void run()
      }
    })
    return running
  }

  async function work(): Promise<void> {
    const store = cloudFor()
    if (!store || journey.status !== 'ready' || sync.setupPending || !sync.online || auth.unverified) return
    if (retry) clearTimeout(retry)
    retry = null
    try {
      const waiting = (await files.listFiles(owner)).filter((f) => f.pending && f.full)
      for (const [i, f] of waiting.entries()) {
        const wanted = () => (f.replaces ? journey.photos.some((p) => p.id === f.replaces!.photoId) : journey.photos.some((p) => p.fileId === f.fileId))
        if (wanted()) {
          uploading.value = { fileId: f.fileId, done: i, total: waiting.length }
          await store.upload(f.fileId, f.full as ArrayBuffer, f.thumb)
        }
        if (!wanted()) {
          // Not in the list. Only a completed sync proves it was deleted; until then the list may simply not be loaded.
          if (sync.overall !== 'synced') continue
          // Deleted meanwhile: don't leave a file nobody can see.
          await files.queueRemoval(owner, f.fileId)
          continue
        }
        await files.saveFile(owner, { fileId: f.fileId, thumb: f.thumb, full: keepOffline.value ? f.full : null, pending: false })
        if (f.replaces) {
          const { photoId, ...details } = f.replaces
          const oldFile = journey.photos.find((p) => p.id === photoId)?.fileId
          journey.updatePhoto(photoId, { fileId: f.fileId, ...details, uploaded: true })
          if (oldFile) await files.queueRemoval(owner, oldFile)
        } else {
          const photo = journey.photos.find((p) => p.fileId === f.fileId)
          if (photo) journey.updatePhoto(photo.id, { uploaded: true })
        }
        await refresh()
      }
      // Cloud files are deleted only once the change of details is confirmed,
      // so no device can be left pointing at a file that is gone.
      if (sync.overall === 'synced' && sync.pendingChanges === 0) {
        for (const fileId of await files.listRemovals(owner)) {
          // Still in use (e.g. edited on another device while it was deleted here): keep it.
          if (journey.photos.some((p) => p.fileId === fileId)) continue
          await store.remove(fileId)
          await files.finishRemoval(owner, fileId)
        }
      }
      error.value = null
      delay = 15_000
    } catch (e) {
      error.value = e instanceof NoPhotoStorageError ? e.message : `Photos are saved on this device but not uploaded yet: ${message(e)}`
      retry = setTimeout(() => void run(), delay)
      delay = Math.min(delay * 2, 10 * 60_000)
    } finally {
      uploading.value = null
      await refresh().catch(() => undefined)
    }
  }

  function stateOf(photo: ProgressPhoto): PhotoState {
    if (!isAccount.value) return 'device'
    if (uploading.value?.fileId === photo.fileId) return 'uploading'
    if (local.value[photo.fileId]?.pending) return 'waiting'
    return photo.uploaded ? 'stored' : 'elsewhere'
  }
  const replacementWaiting = (photo: ProgressPhoto): boolean => Object.values(local.value).some((f) => f.replacesPhoto === photo.id)
  /** The full picture can be shown without a connection. */
  const availableOffline = (photo: ProgressPhoto): boolean => local.value[photo.fileId]?.hasFull ?? false

  // ── Reading ──────────────────────────────────────────────────────────────
  /** The picture's data. Callers make a temporary address from it and release it when they are done. */
  async function read(photo: Pick<ProgressPhoto, 'fileId' | 'uploaded'>, thumb: boolean): Promise<ArrayBuffer> {
    const file = await files.loadFile(owner, photo.fileId)
    const have = thumb ? file?.thumb : file?.full
    if (have) return have
    const store = cloudFor()
    if (!store || !photo.uploaded) throw new Error('This photo is still on the device it was added on. It appears here once it is uploaded.')
    if (!sync.online) throw new Error('This photo isn’t saved on this device. Connect to the internet to see it.')
    const data = await store.download(photo.fileId, thumb)
    if (thumb) await files.saveFile(owner, { fileId: photo.fileId, thumb: data, full: file?.full ?? null, pending: false }).catch(() => undefined)
    else if (keepOffline.value) {
      const small = file?.thumb ?? (await store.download(photo.fileId, true))
      await files.saveFile(owner, { fileId: photo.fileId, thumb: small, full: data, pending: false }).catch(() => undefined)
    }
    void refresh().catch(() => undefined)
    return data
  }

  /** On: downloads every photo to this device. Off: removes full copies that are safe in the cloud. */
  async function setKeepOffline(on: boolean): Promise<void> {
    keepOffline.value = on
    localStorage.setItem(offlineKey(owner), on ? 'yes' : 'no')
    error.value = null
    try {
      if (on) for (const p of journey.photos) if (p.uploaded && !availableOffline(p)) await read(p, false)
      if (!on && isAccount.value) for (const f of await files.listFiles(owner)) if (!f.pending && f.full) await files.saveFile(owner, { fileId: f.fileId, thumb: f.thumb, full: null, pending: false })
    } catch (e) {
      error.value = message(e)
    }
    await refresh()
  }

  return { isAccount, ready, init, local, usage, uploading, error, keepOffline, add, replace, remove, run, stateOf, replacementWaiting, availableOffline, read, setKeepOffline }
})
