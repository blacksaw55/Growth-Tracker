/** Photo files in Supabase Storage: a private bucket, reached only with the signed-in user's own session. No public links exist. */
import type { AppSupabaseClient } from '@/services/cloud/supabase'

export const PHOTO_BUCKET = 'progress-photos'
export const photoPath = (userId: string, fileId: string, thumb = false): string => `${userId}/${fileId}${thumb ? '-thumb' : ''}.jpg`

export interface PhotoCloud {
  upload(fileId: string, full: ArrayBuffer, thumb: ArrayBuffer): Promise<void>
  download(fileId: string, thumb: boolean): Promise<ArrayBuffer>
  remove(fileId: string): Promise<void>
}

/** The private bucket hasn't been set up in this project yet. */
export class NoPhotoStorageError extends Error {
  constructor() {
    super('Private photo storage isn’t set up in this project yet. Photos stay on this device until it is.')
    this.name = 'NoPhotoStorageError'
  }
}
function toError(error: { message: string }): Error {
  return /bucket not found/i.test(error.message) ? new NoPhotoStorageError() : new Error(error.message)
}

export function createPhotoCloud(client: AppSupabaseClient, userId: string): PhotoCloud {
  const bucket = client.storage.from(PHOTO_BUCKET)
  const put = async (path: string, data: ArrayBuffer) => {
    const { error } = await bucket.upload(path, data, { contentType: 'image/jpeg', cacheControl: '0', upsert: false })
    // An earlier try already saved this exact file (ids are never reused), and only its answer was lost.
    if (error && !/already exists|duplicate/i.test(error.message)) throw toError(error)
  }
  return {
    // The small one first: once the full photo is there, both are.
    async upload(fileId, full, thumb) {
      await put(photoPath(userId, fileId, true), thumb)
      await put(photoPath(userId, fileId), full)
    },
    async download(fileId, thumb) {
      const { data, error } = await bucket.download(photoPath(userId, fileId, thumb))
      if (error) throw toError(error)
      return data.arrayBuffer()
    },
    async remove(fileId) {
      const { error } = await bucket.remove([photoPath(userId, fileId), photoPath(userId, fileId, true)])
      if (error) throw toError(error)
    },
  }
}
