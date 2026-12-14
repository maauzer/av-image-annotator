import { contains, coreBox, plus, shiftMark } from './geometry.ts'
import { uid, type Mark, type Point } from './model.ts'

export const equipmentName = (m: Mark) => [m.text || 'Equipment', m.ref].filter(Boolean).join(' · ')
export const portNames = ['fromId', 'toId'] as const
export type Port = (typeof portNames)[number]
export function equipmentAt(marks: Mark[], p: Point, tolerance = 0) {
  return marks.findLast((m) => m.type === 'symbol' && !m.hidden && contains(coreBox(m), p, tolerance))
}

// A connected cable's stored vertices always reflect the visible position. This
// makes drawing, length calculations and exported schedules agree.
function withEndpoints(cable: Mark, devices: Map<string, Point>) {
  if (cable.type !== 'cable' || (!cable.fromId && !cable.toId)) return cable
  let next = cable
  for (const key of portNames) {
    const id = cable[key]
    if (!id) continue
    const point = devices.get(id)
    if (!point) next = { ...next, [key]: undefined }
    else {
      const index = key === 'fromId' ? 0 : cable.points.length - 1
      const old = cable.points[index]
      if (old.x !== point.x || old.y !== point.y)
        next = { ...next, points: next.points.with(index, point) }
    }
  }
  return next
}
export function followEquipment(marks: Mark[]): Mark[] {
  if (!marks.some((m) => m.fromId || m.toId)) return marks
  const devices = new Map(marks.filter((m) => m.type === 'symbol').map((m) => [m.id, m.points[0]]))
  return marks.map((m) => withEndpoints(m, devices))
}
export function snapCable(mark: Mark, marks: Mark[], tolerance: number, handle?: number) {
  if (mark.type !== 'cable') return mark
  const next = { ...mark, points: mark.points.slice() }
  for (const key of portNames) {
    const i = key === 'fromId' ? 0 : next.points.length - 1
    if (handle != null && handle !== i) continue
    const target = equipmentAt(marks, next.points[i], tolerance)
    next[key] = target?.id
    if (target) next.points[i] = target.points[0]
  }
  return next
}

export function moveSelection(marks: Mark[], ids: string[], delta: Point) {
  const moving = new Set(ids)
  const moved = marks.map((m) => {
    if (!moving.has(m.id) || m.locked) return m
    if (m.type !== 'cable') return shiftMark(m, delta)
    // Moving a cable alone detaches its ends. Grouped devices move with it.
    const next = { ...m, points: m.points.map((p) => plus(p, delta)) }
    for (const key of portNames) if (m[key] && !moving.has(m[key]!)) next[key] = undefined
    return next
  })
  return followEquipment(moved)
}
export function cloneMarks(marks: Mark[]) {
  const ids = new Map(marks.map((m) => [m.id, uid()]))
  return marks.map((m) => {
    const copy = { ...m, id: ids.get(m.id)! }
    for (const key of portNames) if (m[key]) copy[key] = ids.get(m[key]!)
    return copy
  })
}
