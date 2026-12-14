import { equipmentName } from '../engine/connections.ts'
import { formatDistance } from '../engine/geometry.ts'
import { markName, names, type Page, type Project } from '../engine/model.ts'
import { canvasBlob, renderPage } from '../engine/render.ts'
import { symbolById } from '../engine/symbols.ts'
import { fileBase64, writeEnex } from './enex.ts'
import { serialize } from './project.ts'

export const formats = {
  png: 'PNG image',
  jpg: 'JPEG image',
  pdf: 'PDF document',
  avmark: 'Editable project',
  enex: 'Evernote note',
  csv: 'AV schedule',
}
export type Format = keyof typeof formats
export function safeName(s: string) {
  return (
    s
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
      .trim()
      .slice(0, 170) || 'AV Annotator'
  )
}
const csvCell = (s: string | number) => {
  const raw = String(s)
  // Prefix formula-like strings even when they start with whitespace.
  return '"' + (/^[\s]*[=@+\-]|^[\t\r\n]/.test(raw) ? "'" : '') + raw.replaceAll('"', '""') + '"'
}
export function csv(pages: Page[]) {
  const rows: (string | number)[][] = [
    [
      'Page',
      'Drawing',
      'Type',
      'Equipment or cable',
      'Label',
      'ID / Channel',
      'Length',
      'Unit',
      'Notes',
      'From',
      'To',
      'Coverage angle',
      'Coverage reach',
    ],
  ]
  pages.forEach((p, i) => {
    const namesById = new Map(
      p.marks.filter((m) => m.type === 'symbol' && !m.hidden).map((m) => [m.id, equipmentName(m)]),
    )
    for (const m of p.marks) {
      if (m.hidden) continue
      const type = m.symbol ? symbolById.get(m.symbol)?.name : m.cable
      const distance =
        m.type === 'measure' || m.type === 'cable' ? formatDistance(m.points, p.scale).split(' ') : []
      rows.push([
        i + 1,
        p.name,
        names[m.type],
        type || '',
        m.text || (m.type === 'stamp' ? markName(m) : ''),
        m.ref || '',
        distance[0] || '',
        distance[1] || '',
        m.notes || '',
        namesById.get(m.fromId || '') || '',
        namesById.get(m.toId || '') || '',
        m.coverage?.angle ?? '',
        m.coverage
          ? formatDistance(
              [
                { x: 0, y: 0 },
                { x: m.coverage.reach, y: 0 },
              ],
              p.scale,
            )
          : '',
      ])
    }
  })
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
export async function makeFile(
  doc: Project,
  index: number,
  format: Format,
  progress: (value: string) => void,
  includeSummary = false,
): Promise<Blob> {
  const pages = doc.pages
  if (format === 'avmark') return new Blob([serialize(doc)], { type: 'application/json' })
  if (format === 'csv') return new Blob([csv(pages)], { type: 'text/csv;charset=utf-8' })
  if (format === 'png' || format === 'jpg') {
    const canvas = await renderPage(pages[index], format === 'jpg')
    const blob = await canvasBlob(canvas, format === 'jpg' ? 'image/jpeg' : 'image/png')
    canvas.width = 0
    return blob
  }
  if (format === 'enex') {
    const data = []
    for (const [i, page] of pages.entries()) {
      progress(`Preparing page ${i + 1} of ${pages.length}…`)
      const canvas = await renderPage(page)
      const base64 = await fileBase64(await canvasBlob(canvas))
      canvas.width = 0
      data.push({ name: page.name, width: page.width, height: page.height, base64 })
    }
    return new Blob([writeEnex(doc.name, data)], { type: 'application/xml' })
  }
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  pdf.setTitle(doc.name)
  pdf.setCreator('AV Annotator')
  for (const [i, page] of pages.entries()) {
    progress(`Rendering page ${i + 1} of ${pages.length}…`)
    const canvas = await renderPage(page, true)
    const blob = await canvasBlob(canvas, 'image/jpeg', 0.965)
    const img = await pdf.embedJpg(await blob.arrayBuffer())
    const width = page.pdfPoints?.width ?? Math.min(14400, page.width * 0.75)
    const height = page.pdfPoints?.height ?? Math.min(14400, page.height * 0.75)
    pdf.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height })
    canvas.width = 0
  }
  if (includeSummary) {
    progress('Preparing annotation summary…')
    const { appendSummary } = await import('./summary.ts')
    await appendSummary(pdf, doc)
  }
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
