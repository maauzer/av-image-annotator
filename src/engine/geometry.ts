import {
  clamp,
  isBox,
  isInk,
  isPath,
  isPoint,
  type Box,
  type Mark,
  type Page,
  type Point,
  type Calibration,
} from './model.ts'

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
export const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const contains = (b: Box, p: Point, pad = 0) =>
  p.x >= b.x - pad && p.y >= b.y - pad && p.x <= b.x + b.w + pad && p.y <= b.y + b.h + pad
export const intersects = (a: Box, b: Box) =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
export const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export const corners = (b: Box): Point[] => [
  { x: b.x, y: b.y },
  { x: b.x + b.w, y: b.y },
  { x: b.x + b.w, y: b.y + b.h },
  { x: b.x, y: b.y + b.h },
]
export const centered = (p: Point, w: number, h: number): Box => ({
  x: p.x - w / 2,
  y: p.y - h / 2,
  w,
  h,
})
export const inflate = (b: Box, d: number): Box => ({
  x: b.x - d,
  y: b.y - d,
  w: b.w + 2 * d,
  h: b.h + 2 * d,
})
export const constrain = (p: Point, page: Page) => ({
  x: clamp(p.x, 0, page.width),
  y: clamp(p.y, 0, page.height),
})
export function bounds(points: Point[]): Box {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const p of points) {
    x = Math.min(p.x, x)
    y = Math.min(p.y, y)
    r = Math.max(p.x, r)
    b = Math.max(p.y, b)
  }
  return { x, y, w: r - x, h: b - y }
}
export const union = (boxes: Box[]) => bounds(boxes.flatMap(corners))
export function nearestSegment(p: Point, a: Point, b: Point) {
  const d = minus(b, a),
    s = minus(p, a)
  const t = clamp((s.x * d.x + s.y * d.y) / (d.x * d.x + d.y * d.y || 1), 0, 1)
  return { x: a.x + t * d.x, y: a.y + t * d.y }
}
export function segmentAt(points: Point[], p: Point, tol: number) {
  let index = -1
  for (let i = 1; i < points.length; i++) {
    const d = dist(p, nearestSegment(p, points[i - 1], points[i]))
    if (d <= tol) {
      index = i
      tol = d
    }
  }
  return index
}
export function snapped(a: Point, b: Point, square = false): Point {
  const { x, y } = minus(b, a)
  if (square) {
    const span = Math.max(Math.abs(x), Math.abs(y))
    return { x: a.x + span * (Math.sign(x) || 1), y: a.y + span * (Math.sign(y) || 1) }
  }
  const theta = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4)
  const r = dist(a, b)
  return { x: a.x + Math.cos(theta) * r, y: a.y + Math.sin(theta) * r }
}
export const length = (points: Point[]) =>
  points.reduce((acc, p, i) => (i ? acc + dist(p, points[i - 1]) : 0), 0)
export function formatDistance(points: Point[], scale?: Calibration) {
  const value = length(points)
  if (!scale) return Math.round(value) + ' px'
  return Number((value * scale.perPixel).toFixed(2)) + ' ' + scale.unit
}
export function routeMidpoint(points: Point[]) {
  let target = length(points) / 2
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      d = dist(a, b)
    if (d >= target && d > 0)
      return { x: a.x + ((b.x - a.x) * target) / d, y: a.y + ((b.y - a.y) * target) / d }
    target -= d
  }
  return points[0]
}
export const shiftMark = (m: Mark, delta: Point): Mark => ({
  ...m,
  points: m.points.map((p) => plus(p, delta)),
})
export const changePoint = (m: Mark, index: number, p: Point): Mark => ({
  ...m,
  points: m.points.map((q, i) => (i === index ? p : q)),
})
export function rotateMark(m: Mark, span: number, clockwise = true): Mark {
  const turn = clockwise ? 90 : 270
  const rotated = {
    ...m,
    points: m.points.map((p) => (clockwise ? { x: span - p.y, y: p.x } : { x: p.y, y: span - p.x })),
  }
  if (m.type === 'symbol') rotated.angle = ((m.angle || 0) + turn) % 360
  if (m.labelOffset)
    rotated.labelOffset = clockwise
      ? { x: -m.labelOffset.y, y: m.labelOffset.x }
      : { x: m.labelOffset.y, y: -m.labelOffset.x }
  if (m.pointer != null) rotated.pointer = (m.pointer + turn) % 360
  return rotated
}

// A lightweight text measurement adapter keeps hit testing and rendering in sync.
let context: CanvasRenderingContext2D | undefined
export const font = (size: number, bold = true) =>
  (bold ? '700' : '450') + ' ' + size + 'px Inter, Arial, sans-serif'
export function textWidth(text: string, size: number, bold = true) {
  if (typeof document === 'undefined') return size * 0.57 * text.length
  context ??= document.createElement('canvas').getContext('2d')!
  context.font = font(size, bold)
  return context.measureText(text).width
}
export const ruleText = (m: Mark, scale?: Calibration) =>
  m.type === 'measure'
    ? [m.text, formatDistance(m.points, scale)].filter(Boolean).join(' · ')
    : [m.cable, m.ref, m.text, scale && formatDistance(m.points, scale)].filter(Boolean).join(' · ')
export function label(m: Mark, scale?: Calibration): { box: Box; text: string; size: number } | null {
  const a = m.points[0],
    b = m.points[1] || a
  let text = m.text,
    size = m.size,
    center = a
  let bold = true
  if (m.type === 'measure' || m.type === 'cable') {
    text = ruleText(m, scale)
    size *= 0.72
    center = routeMidpoint(m.points)
  } else if (m.type === 'arrow') {
    center = { x: a.x, y: a.y + (b.y >= a.y ? -1 : 1) * size * 0.94 }
  } else if (m.type === 'symbol' || m.type === 'stamp') {
    if (m.type === 'symbol' && m.ref) text = [text, m.ref].filter(Boolean).join(' · ')
    size *= m.type === 'stamp' ? 0.36 : 0.44
    center = { x: a.x, y: a.y + m.size * 0.5 + size * 1.04 }
  } else if (m.type === 'line') {
    size *= 0.8
    center = { ...mid(a, b), y: (a.y + b.y) / 2 - size }
  } else if (isBox(m.type)) {
    const box = bounds(m.points)
    center = { x: box.x + box.w / 2, y: box.y }
  } else if (m.type === 'text') {
    bold = m.fontStyle !== 'normal'
  } else return null
  if (!text) return null
  const lines = text.split('\n')
  const w = Math.max(...lines.map((v) => textWidth(v, size, bold)))
  if (m.type === 'text') {
    return {
      text,
      size,
      box: { x: a.x, y: a.y, w: Math.max(w, size * 0.35), h: lines.length * size * 1.22 },
    }
  }
  if (m.labelOffset) center = plus(center, m.labelOffset)
  return { text, size, box: centered(center, w + size * 0.86, size * 1.48) }
}
export function pointerPos(m: Mark) {
  const r = ((m.pointer ?? 0) * Math.PI) / 180,
    a = m.points[0]
  return { x: a.x + Math.cos(r) * m.size * 0.94, y: a.y + Math.sin(r) * m.size * 0.94 }
}
export function coreBox(m: Mark): Box {
  if (m.type === 'text') return label(m)?.box ?? centered(m.points[0], m.size, m.size)
  if (isPoint(m.type)) return centered(m.points[0], m.size, m.size)
  return bounds(m.points)
}
export function extent(m: Mark, scale?: Calibration): Box {
  const base = coreBox(m)
  const pad = m.type === 'arrow' ? m.width * 1.8 : isPoint(m.type) ? 0 : m.width / 2
  const boxes = [inflate(base, pad)]
  const info = label(m, scale)
  if (info) boxes.push(info.box)
  if (m.pointer != null) boxes.push(centered(pointerPos(m), 0, 0))
  return union(boxes)
}
export function hit(m: Mark, p: Point, tolerance: number, scale?: Calibration): boolean {
  const info = label(m, scale)
  if (info && contains(info.box, p, tolerance)) return true
  const b = coreBox(m)
  if (isPoint(m.type))
    return (
      contains(b, p, tolerance) ||
      (m.pointer != null && segmentAt([m.points[0], pointerPos(m)], p, tolerance + m.size * 0.13) > 0)
    )
  const tol = tolerance + m.width * (m.type === 'arrow' ? 1.45 : 0.5)
  if (!contains(b, p, tol)) return false
  if (isPath(m.type) || isInk(m.type)) {
    return m.points.length === 1 ? dist(m.points[0], p) <= tol : segmentAt(m.points, p, tol) > 0
  }
  if (m.type === 'ellipse') {
    const rx = b.w / 2,
      ry = b.h / 2
    const radius = Math.hypot((p.x - b.x - rx) / (rx || 1), (p.y - b.y - ry) / (ry || 1))
    return (m.filled && radius <= 1) || Math.abs(radius - 1) * Math.min(rx, ry) <= tol
  }
  return !!m.filled || m.type === 'pixelate' || !contains(b, p, -tol)
}
export function findMark(page: Page, p: Point, tolerance: number) {
  return page.marks.findLast((m) => !m.hidden && !m.locked && hit(m, p, tolerance, page.scale))
}
export function handles(m: Mark) {
  if (isPath(m.type)) return m.points
  const pts = corners(coreBox(m))
  if (m.pointer != null) pts.push(pointerPos(m))
  return pts
}
export function resizeMark(m: Mark, handle: number, p: Point, shift = false): Mark {
  if (isPath(m.type)) {
    const opposite = m.points[handle === 0 ? 1 : handle - 1]
    return changePoint(m, handle, shift && opposite ? snapped(opposite, p) : p)
  }
  if (m.type === 'stamp' && handle === 4) {
    const d = minus(p, m.points[0])
    return { ...m, pointer: Math.round((Math.atan2(d.y, d.x) * 180) / Math.PI) }
  }
  const old = coreBox(m),
    anchor = corners(old)[(handle + 2) % 4]
  if (isBox(m.type)) return { ...m, points: [anchor, shift ? snapped(anchor, p, true) : p] }
  const start = corners(old)[handle]
  if (isPoint(m.type)) {
    const ratio = dist(anchor, p) / (dist(anchor, start) || 1)
    const size = clamp(ratio * m.size, 4, 3000)
    const factor = size / m.size
    const a = m.points[0]
    return {
      ...m,
      points: [{ x: anchor.x + (a.x - anchor.x) * factor, y: anchor.y + (a.y - anchor.y) * factor }],
      size,
    }
  }
  const sx = (p.x - anchor.x) / (start.x - anchor.x || 1),
    sy = (p.y - anchor.y) / (start.y - anchor.y || 1)
  return {
    ...m,
    points: m.points.map((q) => ({
      x: anchor.x + (q.x - anchor.x) * sx,
      y: anchor.y + (q.y - anchor.y) * sy,
    })),
  }
}
export function keepOnPage(m: Mark, page: Page): Mark {
  const b = extent(m, page.scale)
  const move = (pos: number, w: number, max: number) =>
    w <= max ? clamp(pos, 0, max - w) - pos : clamp(pos, 8 - w, max - 8) - pos
  return shiftMark(m, { x: move(b.x, b.w, page.width), y: move(b.y, b.h, page.height) })
}
