import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it } from 'node:test'
import { manifest } from '@/pwa/manifest'

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url))
/** Width and height from the PNG header. */
const pngSize = (path: string): string => {
  const b = file(path)
  assert.equal(b.subarray(1, 4).toString(), 'PNG', path)
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`
}

it('the manifest has what browsers need to install the app', () => {
  assert.deepEqual([manifest.name, manifest.short_name, manifest.display, manifest.start_url, manifest.scope], ['My Growth Tracker', 'Growth Tracker', 'standalone', '/', '/'])
  for (const purpose of ['any', 'maskable']) for (const size of ['192x192', '512x512']) assert.ok(manifest.icons.some((i) => i.purpose === purpose && i.sizes === size), `${purpose} ${size}`)
})
it('every icon is a real PNG of the stated size', () => {
  for (const icon of manifest.icons) assert.equal(pngSize(`public${icon.src}`), icon.sizes)
  assert.equal(pngSize('public/icons/apple-touch-icon.png'), '180x180')
  assert.match(file('index.html').toString(), /rel="apple-touch-icon"/)
})
it('the service worker stores app files only and waits for you before updating', () => {
  const sw = file('src/sw.ts').toString()
  assert.doesNotMatch(sw, /workbox-strategies|caches\.open|cache\.put/, 'no runtime caching: private responses can never be stored')
  assert.equal(sw.match(/skipWaiting\(\)/g)?.length, 1)
  assert.match(sw, /SKIP_WAITING'\) void self\.skipWaiting/)
})
