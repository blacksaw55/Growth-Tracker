/** Builds the PDF file for a report. Works offline: everything comes from this device. */
import type { Report } from '@/services/journey/reports'
import type { PdfImage } from './renderReport'

export async function reportPdf(report: Report, photos: ReadonlyMap<string, PdfImage> = new Map()): Promise<Blob> {
  const [{ renderReport }, { drawText }] = await Promise.all([import('./renderReport'), import('./textImage')])
  const generatedOn = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
  return renderReport(report, { generatedOn, photos, drawText }).output('blob')
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
