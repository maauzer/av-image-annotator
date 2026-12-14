import { brushDefault, makeMark, newPage, newProject, type Mark, type Point } from './model.ts'
import { snapCable } from './connections.ts'
import type { SymbolId } from './symbols.ts'

// An illustrative, editable 16 × 10 m room. The 100 px/m scale applies to
// this drawing only. Imported images always start without a calibration.
export function stagePlan() {
  const page = newPage('Stage plan', 1600, 1000)
  page.scale = { perPixel: 0.01, unit: 'm' }
  const blue = '#2775d9',
    green = '#00975a',
    ink = '#213345',
    slate = '#94a2af',
    purple = '#8052bb'
  const point = (x: number, y: number): Point => ({ x, y })
  function mark(type: Mark['type'], points: Point[], color: string, values: Partial<Mark> = {}) {
    const m = {
      ...makeMark(type, points[0], { ...brushDefault, color }, page),
      width: 4,
      size: 30,
      outline: false,
      ...values,
    }
    m.points = points
    page.marks.push(m)
    return m
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    color: string,
    filled = false,
  ) {
    return mark('rectangle', [point(x, y), point(x + w, y + h)], color, {
      text,
      filled,
      width: 3,
      size: 24,
    })
  }
  function device(
    symbol: SymbolId,
    x: number,
    y: number,
    text: string,
    color: string,
    values: Partial<Mark> = {},
  ) {
    const m = makeMark('symbol', point(x, y), { ...brushDefault, color, symbol }, page)
    page.marks.push({ ...m, text, size: 58, ...values })
    return m.points[0]
  }
  box(32, 32, 1536, 936, '', slate)
  box(280, 115, 1040, 230, 'Stage', slate, true)
  box(350, 478, 368, 224, 'Audience L', '#b5bdc6')
  box(882, 478, 368, 224, 'Audience R', '#b5bdc6')
  box(460, 814, 680, 138, 'FOH', slate)
  const wall = device('led', 800, 185, 'LED wall', blue, { ref: 'V1' })
  const mic = device('mic', 1150, 201, 'Lectern', green, { ref: '01' })
  const stage = device('box', 374, 198, 'Stage box', green)
  device('array', 186, 345, 'PA L', green, { angle: 147, coverage: { angle: 56, reach: 475 } })
  device('array', 1414, 345, 'PA R', green, { angle: 213, coverage: { angle: 56, reach: 475 } })
  const mixer = device('mixer', 604, 870, 'Mixer', green)
  const camera = device('camera', 800, 709, 'Camera', purple, { coverage: { angle: 44, reach: 531 } })
  const switcher = device('switcher', 992, 870, 'Switcher', blue)
  const equipment = page.marks.filter((m) => m.type === 'symbol')
  page.marks = page.marks.filter((m) => m.type !== 'symbol')
  function cable(cable: string, color: string, points: Point[], labelOffset?: Point) {
    const m = mark('cable', points, color, { cable, width: 5, size: 30, labelOffset })
    page.marks[page.marks.length - 1] = snapCable(m, equipment, 0)
  }
  cable('XLR', green, [mic, point(1150, 306), point(374, 306), stage], point(-116, 0))
  cable('CAT6', '#c7780a', [stage, point(256, 198), point(256, 870), mixer])
  cable(
    'HDMI',
    blue,
    [wall, point(800, 396), point(1330, 396), point(1330, 870), switcher],
    point(0, 125),
  )
  cable('SDI', purple, [camera, point(992, 709), switcher], point(16, 54))
  page.marks.push(...equipment)
  mark('measure', [point(280, 52), point(1320, 52)], ink, { size: 31, width: 4 })
  return newProject('Conference stage plan', [page])
}
