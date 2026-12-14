import { cloneMarks, followEquipment } from '../engine/connections.ts'
import {
  stamps,
  types,
  uid,
  type Mark,
  type Page,
  type Project,
  type Point,
  isPoint,
  isInk,
} from '../engine/model.ts'
import { symbolById } from '../engine/symbols.ts'

export const limitPixels = 32_000_000
export const limitPages = 60
export const validSize = (w: number, h: number) =>
  Number.isInteger(w) &&
  Number.isInteger(h) &&
  w > 0 &&
  h > 0 &&
  Math.max(w, h) <= 16384 &&
  w * h <= limitPixels
const n = (x: unknown, max = 100_000): x is number =>
  typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= max
const positive = (x: unknown, max = 100_000): x is number => n(x, max) && x > 0
const str = (s: unknown, max = 1024): s is string => typeof s === 'string' && s.length <= max
const point = (p: Point) => p && n(p.x) && n(p.y)

export function serialize(doc: Project) {
  return JSON.stringify({ format: 'av-annotator', version: 1, project: doc })
}
function checkMark(m: Mark) {
  return (
    m &&
    str(m.id, 128) &&
    !!m.id &&
    types.includes(m.type) &&
    Array.isArray(m.points) &&
    m.points.length < 200000 &&
    m.points.length >= (isPoint(m.type) || isInk(m.type) ? 1 : 2) &&
    m.points.every(point) &&
    positive(m.width, 10000) &&
    positive(m.size, 10000) &&
    str(m.text, 4096) &&
    str(m.color, 7) &&
    /^#[0-9a-f]{6}$/i.test(m.color) &&
    (m.type === 'symbol' ? symbolById.has(m.symbol!) : m.symbol === undefined) &&
    (!m.badge || stamps.includes(m.badge)) &&
    (!m.labelOffset || point(m.labelOffset)) &&
    (!m.coverage ||
      (m.type === 'symbol' && positive(m.coverage.angle, 360) && positive(m.coverage.reach))) &&
    [m.fromId, m.toId].every((s) => s === undefined || (m.type === 'cable' && str(s, 128))) &&
    (m.number === undefined || positive(m.number, 99999)) &&
    (m.angle === undefined || n(m.angle)) &&
    (m.pointer === undefined || n(m.pointer)) &&
    [m.cable, m.ref, m.notes].every((s) => s === undefined || str(s, 2048)) &&
    [m.hidden, m.locked, m.outline, m.strike, m.underline, m.dash, m.filled].every(
      (b) => b === undefined || typeof b === 'boolean',
    ) &&
    (!m.align || ['left', 'right', 'center'].includes(m.align)) &&
    (!m.arrowStyle || ['thin', 'double', 'bold'].includes(m.arrowStyle)) &&
    (!m.fontStyle || ['normal', 'bold'].includes(m.fontStyle))
  )
}
function checkPage(p: Page) {
  return (
    p &&
    validSize(p.width, p.height) &&
    str(p.name) &&
    (p.src === null ||
      p.src === './main-hall.png' ||
      (typeof p.src === 'string' &&
        /^data:image\/(?:jpeg|png|webp|avif|bmp|gif);base64,[a-zA-Z0-9+/]+={0,2}$/.test(p.src))) &&
    Array.isArray(p.marks) &&
    p.marks.length <= 10000 &&
    p.marks.every(checkMark) &&
    new Set(p.marks.map((m) => m.id)).size === p.marks.length &&
    (!p.scale ||
      (positive(p.scale.perPixel) && ['mm', 'cm', 'm', 'ft', 'in'].includes(p.scale.unit))) &&
    (!p.pdfPoints || (positive(p.pdfPoints.width, 14400) && positive(p.pdfPoints.height, 14400)))
  )
}
export function readProject(value: string): Project {
  try {
    const { format, version, project: doc } = JSON.parse(value)
    if (
      format === 'av-annotator' &&
      version === 1 &&
      str(doc.name) &&
      doc.name.trim() &&
      Array.isArray(doc.pages) &&
      doc.pages.length > 0 &&
      doc.pages.length <= limitPages &&
      doc.pages.every(checkPage)
    ) {
      // Opening a downloaded file creates a copy. Imported IDs can never overwrite local work.
      return {
        id: uid(),
        name: doc.name,
        pages: doc.pages.map((p: Page) => ({
          ...p,
          id: uid(),
          marks: followEquipment(cloneMarks(p.marks)),
        })),
      }
    }
  } catch {
    /* Report malformed JSON and incompatible schemas consistently. */
  }
  throw new Error('Invalid project. Choose an AV Annotator .avmark file created by this version.')
}

// An empty selection means all pages. Preserve the requested order without
// duplicates, and reject partial or out-of-range numbers.
export function pageRange(input: string, count: number) {
  if (!input.trim()) return Array.from({ length: count }, (_, i) => i)
  const selected = new Set<number>()
  for (const part of input.split(',')) {
    const match = /^\s*(\d+)\s*(?:[-–]\s*(\d+)\s*)?$/.exec(part)
    if (!match) return null
    const a = Number(match[1]),
      b = Number(match[2] || match[1])
    if (a < 1 || b < a || b > count) return null
    for (let i = a; i <= b; i++) selected.add(i - 1)
  }
  return [...selected]
}
