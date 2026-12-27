/**
 * Prepares a photo on this device: turned the right way up, cropped if you
 * asked, made smaller, and saved as a new JPEG. Re-drawing it leaves out
 * everything the camera added (EXIF, GPS location). Only light and size are
 * touched: nothing in the picture is altered.
 */
import { checkDimensions, checkFile, hasMetadata, sniffFormat } from './validate'

export const FULL_SIDE = 1600
export const THUMB_SIDE = 320

export interface Crop { x: number; y: number; width: number; height: number }
export interface ProcessedPhoto { full: ArrayBuffer; thumb: ArrayBuffer; width: number; height: number; hash: string }

export async function openPhoto(file: Blob): Promise<ImageBitmap> {
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer())
  const problem = checkFile(file, head)
  if (problem) throw new Error(problem)
  let bitmap: ImageBitmap
  try {
    // Applies the camera's rotation, so the picture is upright from here on.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(sniffFormat(head) === 'heic' ? 'This browser can’t open HEIC photos. On iPhone, choose Settings → Camera → Formats → Most Compatible, or share the photo as JPEG.' : 'This photo is damaged or can’t be opened.')
  }
  const size = checkDimensions(bitmap.width, bitmap.height)
  if (size) {
    bitmap.close()
    throw new Error(size)
  }
  return bitmap
}

function canvasFor(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t process photos.')
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

/** The picture turned by quarter turns, no larger than `side`. */
export function turned(source: ImageBitmap, quarterTurns: number, side = Infinity): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(source.width, source.height))
  const w = source.width * scale
  const h = source.height * scale
  const sideways = Math.abs(quarterTurns) % 2 === 1
  const { canvas, ctx } = canvasFor(sideways ? h : w, sideways ? w : h)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((quarterTurns * Math.PI) / 2)
  ctx.drawImage(source, -w / 2, -h / 2, w, h)
  return canvas
}

const jpeg = (canvas: HTMLCanvasElement, quality: number): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob.arrayBuffer()) : reject(new Error('This photo couldn’t be saved.'))), 'image/jpeg', quality))

function resized(source: HTMLCanvasElement, crop: Crop, side: number): HTMLCanvasElement {
  const sw = crop.width * source.width
  const sh = crop.height * source.height
  const scale = Math.min(1, side / Math.max(sw, sh))
  const { canvas, ctx } = canvasFor(sw * scale, sh * scale)
  ctx.drawImage(source, crop.x * source.width, crop.y * source.height, sw, sh, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** `crop` in shares of the turned picture (0–1). */
export async function processPhoto(bitmap: ImageBitmap, quarterTurns: number, crop: Crop = { x: 0, y: 0, width: 1, height: 1 }): Promise<ProcessedPhoto> {
  const upright = turned(bitmap, quarterTurns)
  const full = resized(upright, crop, FULL_SIDE)
  const thumb = resized(full, { x: 0, y: 0, width: 1, height: 1 }, THUMB_SIDE)
  const [fullData, thumbData] = await Promise.all([jpeg(full, 0.85), jpeg(thumb, 0.75)])
  // A safety net: a file with camera details is never stored or uploaded.
  if (hasMetadata(new Uint8Array(fullData)) || hasMetadata(new Uint8Array(thumbData))) throw new Error('The photo’s location details couldn’t be removed, so it wasn’t saved.')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', fullData))
  return { full: fullData, thumb: thumbData, width: full.width, height: full.height, hash: Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') }
}
