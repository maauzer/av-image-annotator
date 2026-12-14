import { symbolById, type SymbolId } from './symbols.ts'

export const types = [
  'pen',
  'highlight',
  'arrow',
  'line',
  'rectangle',
  'rounded',
  'ellipse',
  'text',
  'stamp',
  'pixelate',
  'symbol',
  'cable',
  'measure',
] as const
export type Kind = (typeof types)[number]
export type Tool = Kind | 'select' | 'pan' | 'eraser' | 'crop'
export type Point = { x: number; y: number }
export type Box = Point & { w: number; h: number }
export type Unit = 'm' | 'ft' | 'cm' | 'mm' | 'in'
export type Calibration = { perPixel: number; unit: Unit }
export const stamps = ['Approved', 'What?', 'Rejected', 'Wow!', 'Perfect', 'Number'] as const
export type Badge = (typeof stamps)[number]

export interface Mark {
  id: string
  type: Kind
  points: Point[]
  color: string
  width: number
  size: number
  text: string
  labelOffset?: Point
  dash?: boolean
  filled?: boolean
  outline?: boolean
  arrowStyle?: 'bold' | 'thin' | 'double'
  fontStyle?: 'bold' | 'normal'
  align?: 'left' | 'center' | 'right'
  underline?: boolean
  strike?: boolean
  symbol?: SymbolId
  angle?: number
  badge?: Badge
  number?: number
  pointer?: number
  cable?: string
  fromId?: string
  toId?: string
  coverage?: { angle: number; reach: number }
  ref?: string
  notes?: string
  hidden?: boolean
  locked?: boolean
}
export interface Page {
  id: string
  name: string
  width: number
  height: number
  src: string | null
  marks: Mark[]
  scale?: Calibration
  pdfPoints?: { width: number; height: number }
}
export interface Project {
  id: string
  name: string
  pages: Page[]
}
export interface Brush {
  color: string
  width: number
  size: number
  dash: boolean
  filled: boolean
  outline: boolean
  badge: Badge
  cable: string
  symbol: SymbolId
  arrowStyle: NonNullable<Mark['arrowStyle']>
}
export const palette = [
  '#ff346b',
  '#ff5547',
  '#ff942b',
  '#ffda31',
  '#17c979',
  '#259bff',
  '#9460f5',
  '#202328',
  '#ffffff',
]
export const brushDefault: Brush = {
  color: palette[0],
  width: 7,
  size: 40,
  dash: false,
  filled: false,
  outline: true,
  badge: 'Approved',
  cable: 'XLR',
  symbol: 'speaker',
  arrowStyle: 'bold',
}
export const names: Record<Tool, string> = {
  select: 'Select',
  pan: 'Pan',
  arrow: 'Arrow',
  text: 'Text',
  rectangle: 'Rectangle',
  rounded: 'Rounded rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  stamp: 'Stamp',
  pixelate: 'Pixelate',
  pen: 'Pen',
  highlight: 'Highlighter',
  eraser: 'Eraser',
  crop: 'Crop',
  symbol: 'AV symbol',
  cable: 'Cable route',
  measure: 'Measure',
}
export const shortcuts: Record<string, Tool> = {
  v: 'select',
  a: 'arrow',
  t: 'text',
  m: 'pen',
  h: 'highlight',
  p: 'stamp',
  e: 'eraser',
  x: 'pixelate',
  k: 'crop',
  u: 'rounded',
  l: 'line',
  o: 'ellipse',
  r: 'rectangle',
  c: 'cable',
  d: 'measure',
  g: 'pan',
}

export const uid = () => crypto.randomUUID()
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const pageFactor = (page: Page) => clamp(Math.min(page.width, page.height) / 1024, 0.12, 12)
export const isBox = (type: Tool) =>
  ['rectangle', 'ellipse', 'rounded', 'pixelate', 'crop'].includes(type)
export const isPath = (type: Tool) => ['line', 'arrow', 'measure', 'cable'].includes(type)
export const isInk = (type: Tool) => type === 'pen' || type === 'highlight'
export const isPoint = (type: Tool) => type === 'text' || type === 'symbol' || type === 'stamp'
export const isDrawing = (type: Tool): type is Kind => (types as readonly string[]).includes(type)
export function makeMark(type: Kind, p: Point, brush: Brush, page: Page): Mark {
  const scale = pageFactor(page)
  const mark: Mark = {
    id: uid(),
    type,
    points: [p],
    color: brush.color,
    width: brush.width * scale,
    text: '',
    size: brush.size * scale,
    outline: brush.outline,
  }
  if (isPath(type) || isBox(type)) mark.dash = brush.dash
  if (isBox(type)) mark.filled = brush.filled
  if (type === 'arrow') mark.arrowStyle = brush.arrowStyle
  if (type === 'highlight') mark.width *= 4
  if (type === 'pixelate') mark.width *= 2
  if (type === 'symbol') {
    mark.symbol = brush.symbol
    mark.text = symbolById.get(brush.symbol)!.name
    mark.size *= 1.6
  }
  if (type === 'stamp') {
    mark.badge = brush.badge
    mark.size *= 2
    if (mark.badge === 'Number') {
      mark.number = 1 + page.marks.reduce((n, m) => Math.max(n, m.number ?? 0), 0)
    }
  }
  if (type === 'cable') mark.cable = brush.cable
  return mark
}
export const markName = (m: Mark) =>
  m.text ||
  (m.type === 'symbol'
    ? symbolById.get(m.symbol!)?.name
    : m.type === 'stamp'
      ? m.number
        ? 'No. ' + m.number
        : m.badge
      : m.type === 'cable'
        ? m.cable + ' cable'
        : null) ||
  names[m.type]
export const newPage = (
  name: string,
  width: number,
  height: number,
  src: string | null = null,
): Page => ({ id: uid(), name, width, height, src, marks: [] })
export const newProject = (name: string, pages: Page[]): Project => ({ id: uid(), name, pages })
export const demoSource = './main-hall.png'
export function demoProject(): Project {
  const page = newPage('Main hall', 1536, 1024, demoSource)
  function add(
    type: Kind,
    text: string,
    color: string,
    x: number,
    y: number,
    x2: number,
    y2: number,
    patch: Partial<Mark> = {},
  ) {
    const m = makeMark(type, { x, y }, { ...brushDefault, color }, page)
    page.marks.push({
      ...m,
      text,
      points: [
        { x, y },
        { x: x2, y: y2 },
      ],
      ...patch,
    })
  }
  const pink = palette[0],
    yellow = palette[3],
    green = '#19df92'
  add('arrow', 'Main PA • L', pink, 382, 302, 199, 354, { size: 35, width: 8 })
  add('arrow', 'Main PA • R', pink, 1154, 302, 1337, 354, { size: 35, width: 8 })
  add('rectangle', 'LED wall', yellow, 445, 337, 1087, 626, { dash: true, width: 5, size: 30 })
  add('arrow', 'Stage monitor', green, 310, 792, 465, 664, { size: 36, width: 8 })
  add('arrow', 'Lectern mic', green, 1120, 668, 1290, 508, { size: 36, width: 8 })
  return newProject('Main Hall Setup', [page])
}
