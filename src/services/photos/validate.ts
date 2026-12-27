/** Checks a picked file before anything is done with it: the real format (from its first bytes), its size and its dimensions. */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024
export const MIN_SIDE = 200
export const MAX_PIXELS = 60_000_000

export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'heic' | 'gif' | 'unknown'

export function sniffFormat(bytes: Uint8Array): ImageFormat {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to))
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (ascii(0, 4) === 'GIF8') return 'gif'
  if (ascii(4, 8) === 'ftyp' && /^(heic|heix|hevc|heim|heis|mif1|msf1|avif)/.test(ascii(8, 12))) return 'heic'
  return 'unknown'
}

/** Null when the file can be used. HEIC may still open (Safari can read it), so the browser decides. */
export function checkFile(file: { size: number; type: string }, head: Uint8Array): string | null {
  if (!file.size) return 'This file is empty.'
  if (file.size > MAX_INPUT_BYTES) return `This photo is ${(file.size / 1024 / 1024).toFixed(0)} MB. The limit is 25 MB.`
  const format = sniffFormat(head)
  if (format === 'gif') return 'GIF files can’t be used. Choose a JPEG, PNG or WebP photo.'
  if (format === 'unknown') return 'This isn’t a photo this app can read. Choose a JPEG, PNG or WebP photo.'
  if (file.type && !file.type.startsWith('image/')) return 'This file isn’t a photo.'
  return null
}

export function checkDimensions(width: number, height: number): string | null {
  if (Math.min(width, height) < MIN_SIDE) return `This photo is too small (${width} × ${height}). At least ${MIN_SIDE} pixels a side is needed.`
  if (width * height > MAX_PIXELS) return 'This photo has too many pixels to process on this device.'
  return null
}

/** True when a JPEG carries camera details (EXIF, XMP, comments), which may hold a location. */
export function hasMetadata(jpeg: Uint8Array): boolean {
  let i = 2
  while (i + 4 <= jpeg.length && jpeg[i] === 0xff) {
    const marker = jpeg[i + 1] as number
    if (marker === 0xda) return false // picture data starts
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) return true
    i += 2 + (((jpeg[i + 2] as number) << 8) | (jpeg[i + 3] as number))
  }
  return false
}
