/** The PDF itself: pages, page breaks, page numbers, long text, and what is (not) in it. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildReport, NO_PRIVATE_PARTS, type Report, type ReportOptions } from '@/services/journey/reports'
import { axis, isPrintable, plainText, renderReport, type PdfOptions } from '@/services/pdf/renderReport'
import { challengeContext, dayDate, END, fullJourney, START } from './support/challengeData'

const everything = { reflections: true, notes: true, measurements: true, photos: true }
const report = (o: Partial<ReportOptions> = {}, ctx = challengeContext(END, fullJourney())) => buildReport(ctx, { kind: 'challenge', range: { from: START, to: END }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm', ...o })
/** A 1 × 1 JPEG. */
const dot = new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z', 'base64'))

/** Every text on every page with its position in mm from the top left. */
function read(r: Report, options: Partial<PdfOptions> = {}) {
  const doc = renderReport(r, { generatedOn: '1 March 2027', ...options })
  const raw = (doc.internal as unknown as { pages: string[][] }).pages.slice(1).map((p) => p.join('\n'))
  return { doc, raw, pages: raw.map((p) => [...p.matchAll(/\/F(\d+) ([\d.]+) Tf(?:(?!Tj).)*?([\d.-]+) ([\d.-]+) Td\s*\n?\((.*?)(?<!\\)\) Tj/gs)].map((m) => ({ bold: m[1] === '2', size: Number(m[2]), x: Number(m[3]) * 0.352778, y: 297 - Number(m[4]) * 0.352778, text: m[5]!.replace(/\\([()\\])/g, '$1') }))) }
}
const body = <T extends { y: number; text: string }>(page: T[]) => page.filter((t) => t.y > 20 && t.y < 282)

describe('PDF report', () => {
  it('the whole challenge: several pages, each numbered, none empty, nothing outside the margins', () => {
    const { pages, doc } = read(report({ include: everything }))
    assert.ok(pages.length >= 5)
    pages.forEach((p, i) => {
      assert.ok(p.some((t) => t.text === `Page ${i + 1} of ${pages.length}`))
      assert.ok(p.some((t) => t.text === 'Generated on 1 March 2027'))
      assert.ok(body(p).length > 0, `page ${i + 1} is empty`)
      for (const t of p) assert.ok(t.x >= 15 && t.x < 195 && t.y > 8 && t.y < 290, `page ${i + 1}: "${t.text}" at ${t.x}, ${t.y}`)
    })
    assert.ok((doc.output('arraybuffer') as ArrayBuffer).byteLength > 10_000)
  })
  it('a section title is never the last thing on a page', () => {
    for (const include of [NO_PRIVATE_PARTS, everything]) {
      const r = report({ include })
      const titles = new Set(r.sections.map((s) => plainText(s.title)))
      for (const p of read(r).pages) assert.ok(!titles.has(body(p).sort((a, b) => a.y - b.y).at(-1)!.text), `left alone: ${body(p).at(-1)!.text}`)
    }
  })
  it('a week heading stays with its first answer', () => {
    for (const p of read(report({ include: everything })).pages) assert.doesNotMatch(body(p).sort((a, b) => a.y - b.y).at(-1)!.text, /^(Week of|Focus \d)/)
  })
  it('photos and private text are only there when chosen', () => {
    const without = read(report())
    assert.doesNotMatch(without.raw.join(''), /PRIVATE-|\/I\d+ Do/)
    const ctx = challengeContext(END, fullJourney())
    const photos = new Map(ctx.journey.photos.map((p) => [p.fileId, { data: dot, width: p.width, height: p.height }]))
    const withPhotos = read(report({ include: { ...NO_PRIVATE_PARTS, photos: true } }), { photos })
    assert.equal(withPhotos.raw.join('').match(/\/I\d+ Do/g)?.length, 3, 'first and last front view, and the side view')
    assert.doesNotMatch(withPhotos.raw.join(''), /PRIVATE-|wasn.t available/)
    const missing = read(report({ include: { ...NO_PRIVATE_PARTS, photos: true } }))
    assert.match(missing.pages.flat().map((t) => t.text).join(' '), /available on this device/)
  })
  it('long names, long notes and one endless word stay on the page', () => {
    const long = challengeContext(END, { ...fullJourney(), reflections: [{ ...fullJourney().reflections![0]!, answers: { notes: `${'A long thought about the week. '.repeat(400)}${'x'.repeat(600)}` } }] }, { topicTitle: (i) => `Topic ${i} ${'with an unusually long descriptive name '.repeat(5)}${'y'.repeat(150)}` })
    const { doc, pages } = read(report({ include: everything }, long))
    for (const [i, p] of pages.entries()) for (const t of body(p)) {
      assert.ok(t.y < 280, `page ${i + 1}`)
      doc.setFont('helvetica', t.bold ? 'bold' : 'normal')
      doc.setFontSize(t.size)
      const width = (doc.getStringUnitWidth(t.text, { doKerning: false }) * t.size) / doc.internal.scaleFactor
      assert.ok(t.x + width < 194.5, `too wide: ${t.text.slice(0, 40)}`)
    }
  })
  it('an empty period still gives one clean page', () => {
    const { pages } = read(report({ kind: 'custom', range: { from: dayDate(50), to: dayDate(60) } }, challengeContext(dayDate(5))))
    assert.equal(pages.length, 1)
    assert.match(pages[0]!.map((t) => t.text).join(' '), /no challenge days in this period/)
  })
  it('text the font can’t show is drawn, not broken', () => {
    assert.equal(plainText('−2 kg → 3\u202fkg'), '-2 kg to 3 kg')
    assert.ok(isPrintable(plainText('Day 1 – “good” · 5 × 5 …')))
    assert.equal(isPrintable('अच्छा दिन 💪'), false)
    const drawn: string[] = []
    const r = report({ name: 'अच्छा दिन' })
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    read(r, { drawText: (t) => (drawn.push(t), [{ data: png, width: 1, height: 1, mm: 10 }]) })
    assert.ok(drawn.some((t) => t.includes('अच्छा')))
  })
  it('axes are round and cover the data', () => {
    assert.deepEqual(axis(0, 87, true), { from: 0, to: 100, step: 25 })
    const w = axis(71.2, 74.9, false)
    assert.ok(w.from <= 71.2 && w.to >= 74.9)
    assert.ok(axis(72, 72, false).to > axis(72, 72, false).from)
  })
})
