/** Draws text with the browser's own fonts, for scripts the PDF's built-in font can't show. One picture per line, so pages can still break between lines. */
import type { PdfOptions } from './renderReport'

const PX_PER_MM = 12

export const drawText: NonNullable<PdfOptions['drawText']> = (text, widthMm, sizePt, bold, color) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t draw the text of this report.')
  const lineMm = sizePt * 0.3528 * 1.35
  const font = `${bold ? '600 ' : ''}${sizePt * 0.3528 * PX_PER_MM}px system-ui, 'Segoe UI', 'Noto Sans', 'Noto Sans Devanagari', sans-serif`
  ctx.font = font
  const max = widthMm * PX_PER_MM
  const out: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width <= max) {
        line = next
        continue
      }
      if (line) out.push(line)
      line = word
      // One unbroken word wider than the line: cut it, never past the edge.
      while (ctx.measureText(line).width > max) {
        const letters = [...line]
        let n = letters.length - 1
        while (n > 1 && ctx.measureText(letters.slice(0, n).join('')).width > max) n -= 1
        out.push(letters.slice(0, n).join(''))
        line = letters.slice(n).join('')
      }
    }
    out.push(line)
  }
  return out.map((line) => {
    canvas.width = Math.max(1, Math.ceil(ctx.measureText(line).width) + 2)
    canvas.height = Math.ceil(lineMm * PX_PER_MM)
    ctx.font = font // resizing a canvas resets it
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.fillText(line, 0, canvas.height / 2)
    const image = { data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, mm: canvas.width / PX_PER_MM }
    ctx.font = font
    return image
  })
}
