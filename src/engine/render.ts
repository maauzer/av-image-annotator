import { symbolById } from './symbols.ts'
import { clamp, isBox, isInk, type Box, type Mark, type Page, type Point } from './model.ts'
import { bounds, centered, dist, font, label, mid, pointerPos, textWidth } from './geometry.ts'

type Context = CanvasRenderingContext2D
const twoPi = 2 * Math.PI

function circle(c: Context, p: Point, r: number) {
  c.beginPath()
  c.arc(p.x, p.y, r, 0, twoPi)
}
function path(c: Context, points: Point[], smooth = false) {
  c.beginPath()
  c.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) {
    const a = points[i]
    if (smooth && i < points.length - 1) {
      const b = mid(a, points[i + 1])
      c.quadraticCurveTo(a.x, a.y, b.x, b.y)
    } else c.lineTo(a.x, a.y)
  }
}
function shadow(c: Context, size: number) {
  const scale = Math.abs(c.getTransform().a) || 1
  c.shadowColor = 'rgba(0,0,0,.32)'
  c.shadowBlur = size * scale
  c.shadowOffsetY = 0.38 * size * scale
}
function resetShadow(c: Context) {
  c.shadowColor = 'transparent'
  c.shadowBlur = 0
  c.shadowOffsetY = 0
}
function contrast(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 > 151 ? '#11151b' : '#ffffff'
}
function border(m: Mark) {
  return m.color.toLowerCase() === '#ffffff' ? '#27292f' : '#ffffff'
}

function arrow(c: Context, m: Mark) {
  const [a, b] = m.points,
    l = dist(a, b),
    w = Math.min(l / 5, m.width)
  if (!w) return
  c.save()
  c.translate(a.x, a.y)
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
  if (m.arrowStyle === 'thin' || m.arrowStyle === 'double' || m.dash) {
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(l, 0)
    c.stroke()
    c.setLineDash([])
    path(c, [
      { x: l - w * 3, y: -w * 2 },
      { x: l, y: 0 },
      { x: l - w * 3, y: w * 2 },
    ])
    c.stroke()
    if (m.arrowStyle === 'double') {
      path(c, [
        { x: w * 3, y: -w * 2 },
        { x: 0, y: 0 },
        { x: w * 3, y: w * 2 },
      ])
      c.stroke()
    }
  } else {
    const head = Math.min(l * 0.49, w * 6)
    c.beginPath()
    c.moveTo(0, -w * 0.23)
    c.lineTo(l - head * 0.86, -w)
    c.lineTo(l - head, -w * 2.7)
    c.lineTo(l, 0)
    c.lineTo(l - head, w * 2.7)
    c.lineTo(l - head * 0.86, w)
    c.lineTo(0, w * 0.23)
    c.closePath()
    if (m.outline) {
      c.lineWidth = Math.max(w * 0.91, 1)
      c.strokeStyle = border(m)
      shadow(c, w * 0.9)
      c.stroke()
      resetShadow(c)
    }
    c.fill()
  }
  c.restore()
}
function badge(c: Context, m: Mark) {
  const a = m.points[0],
    s = m.size
  c.save()
  shadow(c, s * 0.07)
  c.lineWidth = s * 0.069
  c.strokeStyle = border(m)
  if (m.pointer != null) {
    const t = (m.pointer * Math.PI) / 180
    const x = Math.sin(t) * s * 0.27,
      y = Math.cos(t) * s * 0.27
    path(c, [{ x: a.x + x, y: a.y - y }, pointerPos(m), { x: a.x - x, y: a.y + y }])
    c.fill()
    c.stroke()
  }
  circle(c, a, s / 2)
  c.stroke()
  resetShadow(c)
  c.fill()
  c.translate(a.x, a.y)
  c.scale(s, s)
  c.fillStyle = c.strokeStyle = contrast(m.color)
  c.lineWidth = 0.082
  if (m.badge === 'Approved' || m.badge === 'Rejected' || m.badge === 'Perfect') {
    c.beginPath()
    if (m.badge === 'Approved') {
      c.moveTo(-0.22, 0)
      c.lineTo(-0.06, 0.16)
      c.lineTo(0.22, -0.16)
    } else if (m.badge === 'Rejected') {
      c.moveTo(-0.16, -0.16)
      c.lineTo(0.16, 0.16)
      c.moveTo(-0.16, 0.16)
      c.lineTo(0.16, -0.16)
    } else {
      for (let i = 0; i < 10; i++) {
        const theta = Math.PI * (i / 5 - 0.5),
          r = i % 2 ? 0.15 : 0.31
        c.lineTo(r * Math.cos(theta), r * Math.sin(theta))
      }
      c.closePath()
      c.fill()
      c.lineWidth = 0.025
    }
    c.stroke()
  } else {
    const value = m.badge === 'Number' ? String(m.number || 1) : m.badge === 'Wow!' ? '!' : '?'
    c.scale(1 / 100, 1 / 100)
    c.font = font(value.length > 1 ? 46 : 65)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(value, 0, 3, 80)
  }
  c.restore()
}
function symbol(c: Context, m: Mark) {
  const item = symbolById.get(m.symbol!)
  if (!item) return
  const p = m.points[0],
    s = m.size
  c.save()
  const b = centered(p, s, s)
  shadow(c, s * 0.1)
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, s * 0.23)
  c.lineWidth = s * 0.07
  c.strokeStyle = border(m)
  if (m.outline) c.stroke()
  c.fill()
  resetShadow(c)
  c.translate(p.x, p.y)
  c.rotate(((m.angle ?? 0) * Math.PI) / 180)
  c.scale(s / 33, s / 33)
  c.translate(-12, -12)
  c.strokeStyle = contrast(m.color)
  c.lineWidth = 1.95
  c.stroke(new Path2D(item.path))
  c.restore()
}
function drawLabel(c: Context, m: Mark, scale: Page['scale']) {
  const info = label(m, scale)
  if (!info) return
  const { box: b, text, size } = info
  const plain = m.type === 'text',
    bold = m.fontStyle !== 'normal'
  c.save()
  c.setLineDash([])
  c.font = font(size, bold)
  c.textBaseline = 'middle'
  c.fillStyle = m.color
  if (plain || m.type === 'arrow') {
    const align = plain ? m.align || 'left' : 'center'
    c.textAlign = align
    c.lineWidth = size * 0.182
    c.strokeStyle = border(m)
    const x = b.x + (align === 'left' ? 0 : align === 'center' ? b.w / 2 : b.w)
    const lines = text.split('\n')
    lines.forEach((v, i) => {
      const y = b.y + (plain ? size * 1.22 * (i + 0.5) : b.h / 2) + size * 0.046
      if (m.outline) {
        shadow(c, size * 0.16)
        c.strokeText(v, x, y)
        resetShadow(c)
      }
      c.fillText(v, x, y)
      if (m.strike || m.underline) {
        const w = textWidth(v, size, bold)
        const left = x - (align === 'left' ? 0 : align === 'center' ? w / 2 : w)
        if (m.strike) c.fillRect(left, y - size * 0.062, w, size * 0.065)
        if (m.underline) c.fillRect(left, y + size * 0.408, w, size * 0.065)
      }
    })
  } else {
    shadow(c, size * 0.18)
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, size * 0.28)
    if (m.type === 'symbol' || m.type === 'stamp') c.fillStyle = '#181b22'
    c.fill()
    resetShadow(c)
    c.fillStyle = contrast(c.fillStyle)
    c.textAlign = 'center'
    c.fillText(text, b.x + b.w / 2, b.y + b.h / 2 + size * 0.045)
  }
  c.restore()
}

// Read only pixels already painted beneath this layer, using the current
// view transform. Export follows the same path at the page's full resolution.
function pixelate(c: Context, box: Box, width: number) {
  const { a, e, f } = c.getTransform()
  const x = Math.max(0, Math.floor(box.x * a + e)),
    y = Math.max(0, Math.floor(box.y * a + f))
  const w = Math.min(c.canvas.width - x, Math.ceil((box.x + box.w) * a + e) - x)
  const h = Math.min(c.canvas.height - y, Math.ceil((box.y + box.h) * a + f) - y)
  if (w <= 0 || h <= 0) return
  const temp = document.createElement('canvas')
  temp.width = clamp(Math.round(w / (a * width)), 1, w)
  temp.height = clamp(Math.round(h / (a * width)), 1, h)
  const g = temp.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(c.canvas, x, y, w, h, 0, 0, temp.width, temp.height)
  c.save()
  c.resetTransform()
  c.imageSmoothingEnabled = false
  c.drawImage(temp, x, y, w, h)
  c.restore()
}
export function paintMark(c: Context, m: Mark, scale?: Page['scale']) {
  if (m.hidden || m.points.length === 0) return
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.lineWidth = m.width
  c.strokeStyle = c.fillStyle = m.color
  const a = m.points[0]
  if (m.dash) {
    c.setLineDash([m.width * 3, m.width * 2])
    c.lineCap = 'butt'
  }
  if (isInk(m.type)) {
    if (m.type === 'highlight') c.globalAlpha = 0.4
    if (m.points.length === 1) {
      circle(c, a, m.width / 2)
      c.fill()
    } else {
      path(c, m.points, true)
      c.stroke()
    }
  } else if (m.type === 'stamp') badge(c, m)
  else if (m.type === 'symbol') symbol(c, m)
  else if (m.type === 'pixelate') pixelate(c, bounds(m.points), m.width)
  else if (isBox(m.type)) {
    const b = bounds(m.points)
    c.beginPath()
    if (m.type === 'ellipse') c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, twoPi)
    else c.roundRect(b.x, b.y, b.w, b.h, m.type === 'rounded' ? Math.min(b.w, b.h) * 0.18 : 0)
    if (m.filled) {
      c.save()
      c.globalAlpha = 0.22
      c.fill()
      c.restore()
    }
    c.stroke()
  } else if (m.points.length > 1) {
    if (m.type === 'arrow') arrow(c, m)
    else {
      path(c, m.points)
      c.stroke()
      if (m.type === 'cable' || m.type === 'measure') {
        const b = m.points.at(-1)!
        c.setLineDash([])
        for (const p of [a, b]) {
          if (m.type === 'measure') {
            const l = dist(a, b) || 1
            const dx = ((b.y - a.y) / l) * m.width * 2.2,
              dy = ((a.x - b.x) / l) * m.width * 2.2
            path(c, [
              { x: p.x - dx, y: p.y - dy },
              { x: p.x + dx, y: p.y + dy },
            ])
            c.stroke()
          } else {
            circle(c, p, m.width * 1.06)
            c.fill()
            c.strokeStyle = border(m)
            c.lineWidth = m.width * 0.34
            c.stroke()
          }
        }
      }
    }
  }
  drawLabel(c, m, scale)
  c.restore()
}
function coverage(c: Context, m: Mark) {
  if (m.hidden || m.type !== 'symbol' || !m.coverage) return
  const { reach, angle } = m.coverage
  const theta = (((m.angle || 0) - 90) * Math.PI) / 180
  const half = (angle * Math.PI) / 360
  const p = m.points[0]
  c.save()
  c.beginPath()
  if (angle < 360) c.moveTo(p.x, p.y)
  c.arc(p.x, p.y, reach, theta - half, theta + half)
  c.closePath()
  c.fillStyle = c.strokeStyle = m.color
  c.globalAlpha = 0.16
  c.fill()
  c.globalAlpha = 0.9
  c.lineWidth = m.size * 0.04
  c.setLineDash([m.size * 0.16, m.size * 0.105])
  c.stroke()
  c.restore()
}
export function paintPage(c: Context, page: Page, image: CanvasImageSource | null, marks = page.marks) {
  c.save()
  c.beginPath()
  c.rect(0, 0, page.width, page.height)
  c.clip()
  if (image) c.drawImage(image, 0, 0, page.width, page.height)
  else {
    c.fillStyle = 'white'
    c.fillRect(0, 0, page.width, page.height)
  }
  for (const m of marks) coverage(c, m)
  for (const m of marks) paintMark(c, m, page.scale)
  c.restore()
}

export async function decodeImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  try {
    await img.decode()
  } catch {
    throw new Error('This image could not be decoded. Try a PNG or JPEG export.')
  }
  return img
}
export function canvasBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.94) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not encode the image. Try a smaller page.')),
      type,
      quality,
    ),
  )
}
export async function renderPage(page: Page, white = false) {
  const canvas = document.createElement('canvas')
  canvas.width = page.width
  canvas.height = page.height
  const c = canvas.getContext('2d')
  if (!c) throw new Error('This page is too large for this browser.')
  const img = page.src ? await decodeImage(page.src) : null
  await document.fonts.ready
  if (white) {
    c.fillStyle = 'white'
    c.fillRect(0, 0, canvas.width, canvas.height)
  }
  paintPage(c, page, img)
  return canvas
}
