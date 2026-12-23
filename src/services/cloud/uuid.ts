/**
 * Deterministic UUIDs (RFC 4122 version 5, SHA-1) so every app record maps to
 * the same database id on every device and on every retry:
 *   id = uuidv5(namespace = user id, name = `${table}:${client id}`)
 * Re-running an import or a seed can therefore never create duplicates, and
 * relationships are rebuilt without a lookup table. Synchronous and
 * dependency-free (a small SHA-1, used only for ids — not for security).
 */

function sha1(bytes: Uint8Array): Uint8Array {
  const ml = bytes.length * 8
  const withPadding = new Uint8Array((((bytes.length + 9 + 63) >> 6) << 6))
  withPadding.set(bytes)
  withPadding[bytes.length] = 0x80
  const view = new DataView(withPadding.buffer)
  view.setUint32(withPadding.length - 4, ml >>> 0)
  view.setUint32(withPadding.length - 8, Math.floor(ml / 2 ** 32))
  let h0 = 0x67452301
  let h1 = 0xefcdab89
  let h2 = 0x98badcfe
  let h3 = 0x10325476
  let h4 = 0xc3d2e1f0
  const w = new Uint32Array(80)
  for (let offset = 0; offset < withPadding.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4)
    for (let i = 16; i < 80; i++) {
      const x = (w[i - 3] as number) ^ (w[i - 8] as number) ^ (w[i - 14] as number) ^ (w[i - 16] as number)
      w[i] = (x << 1) | (x >>> 31)
    }
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + (w[i] as number)) >>> 0
      e = d
      d = c
      c = (b << 30) | (b >>> 2)
      b = a
      a = temp
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
  }
  const out = new Uint8Array(20)
  const outView = new DataView(out.buffer)
  ;[h0, h1, h2, h3, h4].forEach((h, i) => outView.setUint32(i * 4, h))
  return out
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

function parseUuid(uuid: string): Uint8Array {
  const clean = uuid.replace(/-/g, '')
  if (!/^[0-9a-f]{32}$/i.test(clean)) throw new Error(`Not a UUID: ${uuid}`)
  return Uint8Array.from(clean.match(/../g) as string[], (b) => parseInt(b, 16))
}

export function uuidv5(name: string, namespaceUuid: string): string {
  const ns = parseUuid(namespaceUuid)
  const nameBytes = new TextEncoder().encode(name)
  const input = new Uint8Array(ns.length + nameBytes.length)
  input.set(ns)
  input.set(nameBytes, ns.length)
  const hash = sha1(input).slice(0, 16)
  hash[6] = ((hash[6] as number) & 0x0f) | 0x50
  hash[8] = ((hash[8] as number) & 0x3f) | 0x80
  const h = hex(hash)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** The database id of an app record for one user. Profiles use the user id itself. */
export function recordId(userId: string, table: string, clientId: string): string {
  return table === 'profiles' ? userId : uuidv5(`${table}:${clientId}`, userId)
}
