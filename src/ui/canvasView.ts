import { bounds, corners, extent, handles, inflate, union } from '../engine/geometry.ts'
import {
  clamp,
  isBox,
  isInk,
  isPath,
  type Box,
  type Page,
  type Point,
  type Mark,
} from '../engine/model.ts'
import { paintPage } from '../engine/render.ts'

export type View = {
  width: number
  height: number
  x: number
  y: number
  scale: number
  fit: number
  fitWidth: number
  top: number
}
export type Overlay = {
  selection: Mark[]
  hover?: Mark
  marquee?: Box
  crop?: Box
  active?: Mark
  compare: boolean
}

export function viewport(
  size: { width: number; height: number },
  page: Page,
  zoom: number,
  offset: Point,
  focus: boolean,
): View {
  const { width: w, height: h } = size,
    landscape = h < 475
  const small = window.innerWidth <= 700 && window.innerHeight >= 475
  const left = focus ? 12 : small ? 10 : w < 820 ? 75 : 102
  const right = focus ? 12 : small ? 10 : w < 820 ? 18 : 32
  const top = focus ? 12 : small ? 57 : landscape ? 12 : 26
  const bottom = focus ? 12 : small ? (window.innerHeight >= 620 ? 183 : 141) : landscape ? 60 : 92
  const availW = Math.max(32, w - left - right),
    availH = Math.max(32, h - bottom - top)
  const fit = Math.min(availW / page.width, availH / page.height, 3)
  const scale = fit * zoom
  return {
    width: w,
    height: h,
    scale,
    fit,
    fitWidth: availW / page.width,
    top,
    x: left + (availW - page.width * scale) * 0.5 + offset.x,
    y: top + (availH - page.height * scale) * 0.5 + offset.y,
  }
}
export const screen = (p: Point, v: View): Point => ({ x: p.x * v.scale + v.x, y: p.y * v.scale + v.y })
export const local = (p: Point, v: View): Point => ({
  x: (p.x - v.x) / v.scale,
  y: (p.y - v.y) / v.scale,
})
export const screenBox = (box: Box, v: View): Box => ({
  ...screen(box, v),
  w: box.w * v.scale,
  h: box.h * v.scale,
})
export const rectOf = (marks: Mark[], page: Page) => union(marks.map((m) => extent(m, page.scale)))

export function worldOffset(v: View, page: Page, offset: Point, x: number, y: number): Point {
  const width = page.width * v.scale,
    height = page.height * v.scale
  const baseX = v.x - offset.x,
    baseY = v.y - offset.y
  return {
    x: clamp(x, 30 - baseX - width, v.width - 30 - baseX),
    y: clamp(y, 30 - baseY - height, v.height - 30 - baseY),
  }
}
function drawBox(c: CanvasRenderingContext2D, b: Box, dash: boolean, fill = false) {
  c.save()
  if (dash) c.setLineDash([5, 4])
  if (fill) {
    c.fillStyle = 'rgba(16, 159, 102, .1)'
    c.fillRect(b.x, b.y, b.w, b.h)
  }
  c.lineWidth = 2.8
  c.strokeStyle = '#ffffffca'
  c.strokeRect(b.x, b.y, b.w, b.h)
  c.lineWidth = 1.35
  c.strokeStyle = '#008660'
  c.strokeRect(b.x, b.y, b.w, b.h)
  c.restore()
}
function dots(c: CanvasRenderingContext2D, pts: Point[], v: View, round = false) {
  c.save()
  c.lineWidth = 1.65
  c.strokeStyle = '#008960'
  c.fillStyle = 'white'
  for (const a of pts) {
    const p = screen(a, v)
    c.beginPath()
    if (round) c.arc(p.x, p.y, 5, 0, Math.PI * 2)
    else c.roundRect(p.x - 4.25, p.y - 4.25, 8.5, 8.5, 1.8)
    c.fill()
    c.stroke()
  }
  c.restore()
}
export function paintSurface(
  canvas: HTMLCanvasElement,
  v: View,
  page: Page,
  image: HTMLImageElement | null,
  marks: Mark[],
  ui: Overlay,
) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3, 5900 / Math.max(v.width, v.height))
  const width = Math.round(v.width * dpr),
    height = Math.round(v.height * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const c = canvas.getContext('2d')!
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, v.width, v.height)
  c.save()
  c.shadowBlur = 14 * dpr
  c.shadowColor = 'rgba(28,36,43,.13)'
  c.shadowOffsetY = 3 * dpr
  c.fillStyle = '#fff'
  c.fillRect(v.x, v.y, page.width * v.scale, page.height * v.scale)
  c.restore()
  c.save()
  c.translate(v.x, v.y)
  c.scale(v.scale, v.scale)
  c.imageSmoothingQuality = 'high'
  paintPage(c, page, image, ui.compare ? [] : marks)
  c.restore()
  if (ui.compare) return
  const active = ui.active
  if (active?.type === 'pixelate' || (active && isBox(active.type)))
    drawBox(c, screenBox(bounds(active.points), v), true)
  if (ui.hover && !ui.selection.includes(ui.hover))
    drawBox(c, inflate(screenBox(extent(ui.hover, page.scale), v), 3), true)
  if (ui.selection.length) {
    const multi = ui.selection.length > 1
    const box = rectOf(ui.selection, page)
    if (multi) drawBox(c, inflate(screenBox(box, v), 4), true)
    for (const m of ui.selection) {
      if (m.hidden) continue
      if (multi || !isPath(m.type) || m.text || m.locked)
        drawBox(
          c,
          inflate(screenBox(extent(m, page.scale), v), isBox(m.type) ? 0 : 3),
          multi || !!m.locked,
        )
      if (!m.locked && !multi) {
        dots(c, handles(m), v, isPath(m.type))
        if (isInk(m.type) && m.points.length < 2)
          drawBox(c, inflate(screenBox(bounds(m.points), v), 5), false)
      }
    }
  }
  if (ui.marquee) drawBox(c, screenBox(ui.marquee, v), true, true)
  if (ui.crop) {
    const r = screenBox(ui.crop, v)
    c.save()
    c.beginPath()
    c.rect(v.x, v.y, page.width * v.scale, page.height * v.scale)
    c.rect(r.x, r.y, r.w, r.h)
    c.fillStyle = 'rgba(16,22,32,.58)'
    c.fill('evenodd')
    c.strokeStyle = 'white'
    c.lineWidth = 1.8
    c.strokeRect(r.x, r.y, r.w, r.h)
    c.strokeStyle = '#ffffffa0'
    c.lineWidth = 1
    c.beginPath()
    for (const n of [1 / 3, 2 / 3]) {
      c.moveTo(r.x, r.y + n * r.h)
      c.lineTo(r.x + r.w, r.y + n * r.h)
      c.moveTo(r.x + n * r.w, r.y)
      c.lineTo(r.x + n * r.w, r.y + r.h)
    }
    c.stroke()
    c.restore()
    dots(c, corners(ui.crop), v)
  }
}
