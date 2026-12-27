/** A plain ZIP (no compression: JPEGs are compressed already), made on this device for your own photo backup. */
const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (const b of data) c = (table[(c ^ b) & 0xff] as number) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function makeZip(entries: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  for (const { name, data } of entries) {
    const label = new TextEncoder().encode(name)
    const fields = new DataView(new ArrayBuffer(26))
    fields.setUint16(0, 20, true) // version
    fields.setUint16(2, 0x0800, true) // UTF-8 names
    fields.setUint16(8, 0x21, true) // 1 Jan 1980: no real time is given away
    fields.setUint32(10, crc32(data), true)
    fields.setUint32(14, data.length, true)
    fields.setUint32(18, data.length, true)
    fields.setUint16(22, label.length, true)
    const common = new Uint8Array(fields.buffer)
    const local = new Uint8Array(30 + label.length)
    local.set([0x50, 0x4b, 3, 4])
    local.set(common, 4)
    local.set(label, 30)
    const central = new Uint8Array(46 + label.length)
    central.set([0x50, 0x4b, 1, 2, 20, 0])
    central.set(common, 6)
    new DataView(central.buffer).setUint32(42, offset, true)
    central.set(label, 46)
    parts.push(local, data)
    directory.push(central)
    offset += local.length + data.length
  }
  const size = directory.reduce((s, d) => s + d.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...directory, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' })
}
