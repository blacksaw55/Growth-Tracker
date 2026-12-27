/**
 * Turns a report into an A4 PDF, on this device only (nothing is uploaded).
 * Loaded on demand: jsPDF is never part of the app's normal start.
 *
 * Rules: a heading always keeps its first content with it, charts and photos
 * are never cut, table rows repeat their header after a page break, and a
 * page is only added when there is something to put on it.
 */
import { jsPDF } from 'jspdf'
import type { Report, ReportBlock, ReportTone } from '@/services/journey/reports'

export interface PdfImage { data: Uint8Array | string; width: number; height: number }
export interface TextLine { text?: string; image?: PdfImage & { mm: number } }
export interface PdfOptions {
  generatedOn: string
  /** Photo files by id. A missing one is written out as unavailable. */
  photos?: ReadonlyMap<string, PdfImage>
  /** Draws text the built-in font can't show (Hindi, emoji) as pictures, one per line. */
  drawText?: (text: string, widthMm: number, sizePt: number, bold: boolean, color: string) => (PdfImage & { mm: number })[]
}

const PAGE = { w: 210, h: 297, left: 16, right: 16, top: 24, bottom: 18 }
const WIDTH = PAGE.w - PAGE.left - PAGE.right
const LIMIT = PAGE.h - PAGE.bottom
const INK = '#18181b'
const MUTED = '#5b5b66'
const LINE = '#d9d9e0'
const ACCENT = '#4f46e5'
const TARGET = '#b45309'
const TONES: Record<ReportTone, { color: string; word: string }> = { good: { color: '#15803d', word: '+' }, attention: { color: '#b45309', word: '!' }, neutral: { color: '#5b5b66', word: '-' } }
const lineHeight = (pt: number): number => pt * 0.3528 * 1.35

/** Characters the standard PDF fonts can show (Windows-1252). */
const PRINTABLE = /^[\n\x20-\x7e\xa0-\xff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]*$/
/** Same meaning, printable characters. */
export const plainText = (text: string): string =>
  text.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').replace(/\u2212/g, '-').replace(/[\u202f\u2009\u2007]/g, ' ').replace(/\u2192/g, 'to').replace(/\u20b9/g, 'Rs ')
export const isPrintable = (text: string): boolean => PRINTABLE.test(text)

/** Round axis steps that cover the data. */
export function axis(min: number, max: number, fromZero: boolean): { from: number; to: number; step: number } {
  const low = fromZero ? 0 : min
  const span = Math.max(max - low, Math.abs(max) * 0.02, 1e-6)
  const rough = span / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= rough) ?? 10) * power
  const from = fromZero ? 0 : Math.floor(low / step) * step
  const to = fromZero ? Math.max(Math.ceil(max / step) * step, step) : Math.ceil(max / step) * step
  // Every value the same: leave room on both sides instead of a flat axis.
  return to > from ? { from, to, step } : { from: from - step, to: to + step, step }
}

export function renderReport(report: Report, options: PdfOptions): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.setProperties({ title: `My Growth Tracker – ${report.title}`, creator: 'My Growth Tracker' })
  let y = PAGE.top

  const font = (pt: number, bold = false, color = INK) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(pt)
    doc.setTextColor(color)
  }
  /** Text as lines that fit `width`. */
  function lines(raw: string, width: number, pt: number, bold = false, color = INK): TextLine[] {
    const text = plainText(raw)
    font(pt, bold)
    if (isPrintable(text)) return split(text, width).map((t) => ({ text: t }))
    if (options.drawText) return options.drawText(text, width, pt, bold, color).map((image) => ({ image }))
    return split([...text].map((c) => (PRINTABLE.test(c) ? c : '?')).join(''), width).map((t) => ({ text: t }))
  }
  // jsPDF measures with kerning but draws without it, so its lines can come out too wide. An empty table turns that off.
  const split = (text: string, width: number): string[] => {
    const widths = (doc.getFont() as unknown as { metadata: { Unicode: { widths: object } } }).metadata.Unicode.widths
    return doc.splitTextToSize(text.trimEnd(), width, { widths, kerning: {} }) as string[]
  }
  function drawLines(list: TextLine[], x: number, top: number, pt: number, bold = false, color = INK, right?: number): void {
    font(pt, bold, color)
    list.forEach((l, i) => {
      const at = top + i * lineHeight(pt)
      if (l.image) doc.addImage(l.image.data, 'PNG', x, at, l.image.mm, lineHeight(pt))
      else if (l.text) doc.text(l.text, right ?? x, at + pt * 0.3528, right === undefined ? undefined : { align: 'right' })
    })
  }
  const newPage = () => {
    doc.addPage()
    y = PAGE.top
  }
  const need = (height: number) => {
    if (y + height > LIMIT && y > PAGE.top) newPage()
  }
  /** Writes lines, continuing on the next page when they don't fit. */
  function flow(list: TextLine[], pt: number, bold = false, color = INK, x = PAGE.left): void {
    let rest = list
    while (rest.length) {
      const fit = Math.max(1, Math.floor((LIMIT - y) / lineHeight(pt)))
      const part = rest.slice(0, fit)
      drawLines(part, x, y, pt, bold, color)
      y += part.length * lineHeight(pt)
      rest = rest.slice(fit)
      if (rest.length) newPage()
    }
  }

  // ── Blocks ───────────────────────────────────────────────────────────────
  function stats(items: Extract<ReportBlock, { type: 'stats' }>['items']): void {
    const gap = 4
    const w = (WIDTH - gap * (items.length - 1)) / items.length
    const cells = items.map((i) => ({ label: lines(i.label, w - 6, 8), value: lines(i.value, w - 6, 13, true), hint: i.hint ? lines(i.hint, w - 6, 7.5) : [] }))
    const height = Math.max(...cells.map((c) => 6 + c.label.length * lineHeight(8) + 1 + c.value.length * lineHeight(13) + c.hint.length * lineHeight(7.5)))
    need(height)
    cells.forEach((c, i) => {
      const x = PAGE.left + i * (w + gap)
      doc.setDrawColor(LINE)
      doc.setLineWidth(0.25)
      doc.roundedRect(x, y, w, height, 1.5, 1.5)
      let at = y + 3
      drawLines(c.label, x + 3, at, 8, false, MUTED)
      at += c.label.length * lineHeight(8) + 1
      drawLines(c.value, x + 3, at, 13, true)
      at += c.value.length * lineHeight(13)
      drawLines(c.hint, x + 3, at, 7.5, false, MUTED)
    })
    y += height + 4
  }

  /** Column widths: what the content needs, shrunk fairly but never below the longest word. */
  function columnWidths(columns: string[], rows: string[][], pt: number): number[] {
    font(pt)
    const pad = 4
    const widthOf = (t: string) => Math.max(0, ...plainText(t).split('\n').map((l) => doc.getTextWidth(l)))
    const wordOf = (t: string) => Math.max(0, ...plainText(t).split(/\s+/).map((w) => doc.getTextWidth(w)))
    const all = columns.map((c, i) => [c, ...rows.map((r) => r[i] ?? '')])
    const natural = all.map((cells) => Math.max(8, ...cells.map(widthOf)) * 1.06 + pad)
    // Short cells, such as dates, never wrap.
    const least = all.map((cells, i) => ((natural[i] as number) <= 22 ? (natural[i] as number) : Math.min(48, Math.max(8, ...cells.map(wordOf)) * 1.06 + pad)))
    const total = natural.reduce((a, b) => a + b, 0)
    if (total <= WIDTH) {
      // Spread what's left, most of it after the first column.
      const extra = (WIDTH - total) / columns.length
      return natural.map((w) => w + extra)
    }
    const minimum = least.reduce((a, b) => a + b, 0)
    if (minimum >= WIDTH) return least.map((w) => (w / minimum) * WIDTH)
    const flexible = natural.map((w, i) => w - (least[i] as number))
    const scale = (WIDTH - minimum) / flexible.reduce((a, b) => a + b, 0)
    return least.map((w, i) => w + (flexible[i] as number) * scale)
  }

  /** Everything about a table that is known before drawing it; `start` is the room it needs where it begins. */
  function tableLayout(block: Extract<ReportBlock, { type: 'table' }>) {
    const pt = 8.5
    const lh = lineHeight(pt)
    const padY = 1.3
    const widths = columnWidths(block.columns, block.rows, pt)
    const xs = widths.map((_, i) => PAGE.left + widths.slice(0, i).reduce((a, b) => a + b, 0))
    const head = block.columns.map((c, i) => lines(c, (widths[i] as number) - 4, 8, true))
    const headed = block.columns.some(Boolean)
    const headHeight = headed ? Math.max(...head.map((h) => h.length)) * lineHeight(8) + padY * 2 : 0
    const rows = block.rows.map((r) => r.map((cell, i) => lines(cell, (widths[i] as number) - 4, pt, false, i ? INK : MUTED)))
    const firstRow = rows[0] ? Math.min(6, Math.max(...rows[0].map((c) => c.length))) * lh + padY * 2 : 0
    const titleLines = block.title ? lines(block.title, WIDTH, 9, true) : []
    const top = titleLines.length * lineHeight(9) + 1.5 + headHeight
    const whole = top + rows.reduce((sum, r) => sum + Math.max(1, ...r.map((c) => c.length)) * lh + padY * 2, 0)
    // A short table stays in one piece instead of leaving a row or two on the next page.
    const start = rows.length <= 10 && whole <= (LIMIT - PAGE.top) / 2 ? whole : top + firstRow
    return { pt, lh, padY, xs, head, headed, headHeight, rows, titleLines, start }
  }
  function table(block: Extract<ReportBlock, { type: 'table' }>): void {
    const { pt, lh, padY, xs, head, headed, headHeight, rows, titleLines, start } = tableLayout(block)
    need(start)
    if (titleLines.length) {
      drawLines(titleLines, PAGE.left, y, 9, true)
      y += titleLines.length * lineHeight(9) + 1.5
    }
    const header = () => {
      if (!headed) return
      doc.setFillColor('#f1f1f5')
      doc.rect(PAGE.left, y, WIDTH, headHeight, 'F')
      head.forEach((h, i) => drawLines(h, (xs[i] as number) + 2, y + padY, 8, true, MUTED))
      y += headHeight
    }
    header()
    for (const row of rows) {
      const size = Math.max(1, ...row.map((c) => c.length))
      const space = () => Math.floor((LIMIT - y - padY * 2) / lh)
      const pageRows = Math.floor((LIMIT - PAGE.top - headHeight - padY * 2) / lh)
      // A row moves to the next page whole; only one longer than a page is split.
      if (size > space() && size <= pageRows) {
        newPage()
        header()
      }
      for (let from = 0; from < size; ) {
        if (space() < 1) {
          newPage()
          header()
        }
        const count = Math.min(size - from, space())
        row.forEach((cell, i) => drawLines(cell.slice(from, from + count), (xs[i] as number) + 2, y + padY, pt, false, i ? INK : MUTED))
        y += count * lh + padY * 2
        from += count
      }
      doc.setDrawColor(LINE)
      doc.setLineWidth(0.15)
      doc.line(PAGE.left, y, PAGE.left + WIDTH, y)
    }
    if (block.note) {
      y += 1.5
      flow(lines(block.note, WIDTH, 7.5), 7.5, false, MUTED)
    }
    y += 4
  }

  function chart(block: Extract<ReportBlock, { type: 'chart' }>): void {
    const plotHeight = 38
    const height = 8 + plotHeight + 7
    need(height)
    const series = block.series[0]
    const data = series?.data ?? []
    const known = [...data, ...(block.target?.data ?? [])].filter((v): v is number => v !== null)
    font(9, true)
    doc.text(plainText(block.title), PAGE.left, y + 3.2)
    // Legend: only needed with a second line
    if (block.target) {
      font(7.5, false, MUTED)
      const targetWidth = doc.getTextWidth(plainText(block.target.label))
      const right = PAGE.left + WIDTH
      doc.text(plainText(block.target.label), right - targetWidth, y + 3.2)
      dashed(right - targetWidth - 8, y + 2.2, right - targetWidth - 1.5, y + 2.2)
      const label = plainText(series?.label ?? '')
      const labelWidth = doc.getTextWidth(label)
      const at = right - targetWidth - 12 - labelWidth
      doc.text(label, at, y + 3.2)
      doc.setFillColor(ACCENT)
      doc.rect(at - 4, y + 1, 2.6, 2.6, 'F')
    }
    if (!known.length) {
      font(8, false, MUTED)
      doc.text('No records.', PAGE.left, y + 14)
      y += 20
      return
    }
    const { from, to, step } = axis(Math.min(...known), Math.max(...known), block.kind === 'bar')
    const left = PAGE.left + 13
    const width = WIDTH - 13
    const top = y + 8
    const bottom = top + plotHeight
    const yOf = (v: number) => bottom - ((v - from) / (to - from)) * plotHeight
    const slot = width / Math.max(1, data.length)
    const xOf = (i: number) => left + slot * (i + 0.5)
    font(7, false, MUTED)
    doc.setLineWidth(0.12)
    doc.setDrawColor(LINE)
    for (let v = from; v <= to + step / 1000; v += step) {
      doc.line(left, yOf(v), left + width, yOf(v))
      doc.text(`${Math.round(v * 100) / 100}${block.unit === '%' ? '%' : block.unit ? ` ${block.unit}` : ''}`, left - 1.5, yOf(v) + 0.9, { align: 'right' })
    }
    if (block.kind === 'bar') {
      doc.setFillColor(ACCENT)
      const bar = Math.min(slot * 0.68, 9)
      data.forEach((v, i) => { if (v) doc.rect(xOf(i) - bar / 2, yOf(v), bar, bottom - yOf(v), 'F') })
    } else {
      doc.setDrawColor(ACCENT)
      doc.setLineWidth(0.5)
      let before: [number, number] | null = null
      data.forEach((v, i) => {
        if (v === null) return
        const point: [number, number] = [xOf(i), yOf(v)]
        if (before) doc.line(before[0], before[1], point[0], point[1])
        before = point
      })
      doc.setFillColor(ACCENT)
      if (data.length <= 45) data.forEach((v, i) => { if (v !== null) doc.circle(xOf(i), yOf(v), 0.65, 'F') })
    }
    // The target may change along the way: a step per value, never a slope.
    block.target?.data.forEach((v, i, all) => {
      if (v === null) return
      dashed(xOf(i) - slot / 2, yOf(v), xOf(i) + slot / 2, yOf(v))
      const next = all[i + 1]
      if (next !== null && next !== undefined && next !== v) dashed(xOf(i) + slot / 2, yOf(v), xOf(i) + slot / 2, yOf(next))
    })
    font(7, false, MUTED)
    const widest = Math.max(...block.labels.map((l) => doc.getTextWidth(plainText(l)))) + 3
    const every = Math.max(1, Math.ceil(widest / slot))
    block.labels.forEach((l, i) => { if (i % every === 0) doc.text(plainText(l), Math.min(xOf(i), left + width - widest / 2 + 1.5), bottom + 3.8, { align: 'center' }) })
    y += height + 3
  }
  function dashed(x1: number, y1: number, x2: number, y2: number): void {
    doc.setDrawColor(TARGET)
    doc.setLineWidth(0.4)
    doc.setLineDashPattern([1.4, 0.9], 0)
    doc.line(x1, y1, x2, y2)
    doc.setLineDashPattern([], 0)
  }

  function photos(items: Extract<ReportBlock, { type: 'photos' }>['items']): void {
    const gap = 6
    const w = (WIDTH - gap) / 2
    const box = 104
    for (let i = 0; i < items.length; i += 2) {
      const pair = items.slice(i, i + 2)
      need(box + 8)
      pair.forEach((item, k) => {
        const x = PAGE.left + k * (w + gap)
        const image = options.photos?.get(item.fileId)
        if (image) {
          const scale = Math.min(w / image.width, box / image.height)
          doc.addImage(image.data, 'JPEG', x + (w - image.width * scale) / 2, y + (box - image.height * scale) / 2, image.width * scale, image.height * scale)
        } else {
          doc.setDrawColor(LINE)
          doc.rect(x, y, w, box)
          font(8, false, MUTED)
          doc.text('This photo wasn’t available on this device.', x + w / 2, y + box / 2, { align: 'center' })
        }
        drawLines(lines(item.caption, w, 8).slice(0, 1), x, y + box + 1.5, 8, false, MUTED)
      })
      y += box + 9
    }
  }

  function text(block: Extract<ReportBlock, { type: 'text' }>): void {
    if (block.label) {
      const label = lines(block.label, WIDTH, 9, true)
      need(label.length * lineHeight(9) + lineHeight(9.5) * (block.keepWithNext ? 5 : 2))
      drawLines(label, PAGE.left, y, 9, true)
      y += label.length * lineHeight(9) + 0.5
    }
    const color = block.muted ? MUTED : INK
    flow(lines(block.text, WIDTH, 9.5, false, color), 9.5, false, color)
    y += 3
  }

  function list(items: Extract<ReportBlock, { type: 'list' }>['items']): void {
    for (const item of items) {
      const tone = TONES[item.tone]
      const body = lines(item.text, WIDTH - 6, 9.5)
      need(body.length * lineHeight(9.5))
      font(9.5, true, tone.color)
      doc.text(tone.word, PAGE.left + 1, y + 9.5 * 0.3528)
      drawLines(body, PAGE.left + 6, y, 9.5)
      y += body.length * lineHeight(9.5) + 0.8
    }
    y += 3
  }

  /** The least a block needs under its heading before a page break is allowed. */
  const opening = (b: ReportBlock): number => (b.type === 'chart' ? 56 : b.type === 'photos' ? 113 : b.type === 'stats' ? 26 : b.type === 'table' ? tableLayout(b).start : b.type === 'text' && b.keepWithNext ? 28 : 14)
  const draw = (b: ReportBlock): void => {
    switch (b.type) {
      case 'stats': return stats(b.items)
      case 'table': return table(b)
      case 'chart': return chart(b)
      case 'photos': return photos(b.items)
      case 'text': return text(b)
      case 'list': return list(b.items)
    }
  }

  // ── Document ─────────────────────────────────────────────────────────────
  flow(lines(report.title, WIDTH, 20, true), 20, true)
  y += 1
  flow(lines([report.name, report.period, report.challenge].filter(Boolean).join('  ·  '), WIDTH, 10, false, MUTED), 10, false, MUTED)
  y += 3
  for (const note of report.notes) flow(lines(note, WIDTH, 8.5, false, MUTED), 8.5, false, MUTED)
  y += 5
  for (const section of report.sections) {
    const first = section.blocks[0]
    need(10 + (first ? opening(first) : 0))
    drawLines(lines(section.title, WIDTH, 13, true), PAGE.left, y, 13, true)
    y += lineHeight(13) + 2
    section.blocks.forEach(draw)
    y += 3
  }

  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    // Brand mark: four rising bars, as in the app icon
    doc.setFillColor(ACCENT)
    ;[1.6, 2.6, 3.6, 4.6].forEach((h, i) => doc.rect(PAGE.left + i * 1.5, 14.6 - h, 1.1, h, 'F'))
    font(9, true)
    doc.text('My Growth Tracker', PAGE.left + 7.5, 14.4)
    doc.setDrawColor(LINE)
    doc.setLineWidth(0.2)
    doc.line(PAGE.left, 17.5, PAGE.left + WIDTH, 17.5)
    font(8, false, MUTED)
    doc.text(`Generated on ${options.generatedOn}`, PAGE.left, PAGE.h - 9)
    doc.text(`Page ${p} of ${pages}`, PAGE.left + WIDTH, PAGE.h - 9, { align: 'right' })
  }
  return doc
}
