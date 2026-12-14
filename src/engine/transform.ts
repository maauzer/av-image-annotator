import { extent, intersects, rotateMark, shiftMark } from './geometry.ts'
import { uid, type Page, type Box } from './model.ts'
import { decodeImage } from './render.ts'

async function background(
  page: Page,
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D, img: HTMLImageElement) => void,
) {
  if (!page.src) return null
  const image = await decodeImage(page.src)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!, image)
  const data = canvas.toDataURL()
  canvas.width = 0
  if (data === 'data:,') throw new Error('Canvas dimensions exceed this device’s limit.')
  return data
}
export async function rotatePage(page: Page, clockwise = true): Promise<Page> {
  const { width: w, height: h, pdfPoints: pt } = page
  const src = await background(page, h, w, (c, img) => {
    if (clockwise) c.translate(h, 0)
    else c.translate(0, w)
    c.rotate(((clockwise ? 1 : -1) * Math.PI) / 2)
    c.drawImage(img, 0, 0, w, h)
  })
  return {
    ...page,
    id: uid(),
    width: h,
    height: w,
    src,
    pdfPoints: pt ? { width: pt.height, height: pt.width } : undefined,
    marks: page.marks.map((m) => rotateMark(m, clockwise ? h : w, clockwise)),
  }
}
export async function cropPage(page: Page, crop: Box): Promise<Page> {
  const x = Math.floor(crop.x),
    y = Math.floor(crop.y)
  const w = Math.min(page.width - x, Math.round(crop.w)),
    h = Math.min(page.height - y, Math.round(crop.h))
  const src = await background(page, w, h, (c, img) =>
    c.drawImage(img, -x, -y, page.width, page.height),
  )
  const pt = page.pdfPoints
  return {
    ...page,
    id: uid(),
    width: w,
    height: h,
    src,
    pdfPoints: pt
      ? { width: (pt.width * w) / page.width, height: (pt.height * h) / page.height }
      : undefined,
    marks: page.marks
      .filter((m) => intersects(extent(m, page.scale), crop))
      .map((m) => shiftMark(m, { x: -x, y: -y })),
  }
}
