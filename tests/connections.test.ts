import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cloneMarks, followEquipment, moveSelection, snapCable } from '../src/engine/connections.ts'
import { stagePlan } from '../src/engine/stagePlan.ts'
import { formatDistance } from '../src/engine/geometry.ts'
import { csv } from '../src/files/export.ts'
import { readProject, serialize } from '../src/files/project.ts'

test('stage plan is calibrated, AV devices are connected, and end positions survive save and reopen', () => {
  const plan = readProject(serialize(stagePlan()))
  const page = plan.pages[0]
  const cables = page.marks.filter((m) => m.type === 'cable')
  assert.equal(cables.length, 4)
  for (const c of cables) {
    const from = page.marks.find((m) => m.id === c.fromId)
    const to = page.marks.find((m) => m.id === c.toId)
    assert.equal(from?.type, 'symbol')
    assert.equal(to?.type, 'symbol')
    assert.deepEqual(c.points[0], from?.points[0])
    assert.deepEqual(c.points.at(-1), to?.points[0])
  }
  assert.equal(
    formatDistance(page.marks.find((m) => m.type === 'measure')!.points, page.scale),
    '10.4 m',
  )
  assert.match(csv(plan.pages), /"Camera","Switcher"/)
})
test('relocating a device updates only the attached end while preserving bends', () => {
  const page = stagePlan().pages[0]
  const before = page.marks.find((m) => m.cable === 'SDI')!
  const changed = moveSelection(page.marks, [before.fromId!], { x: 26, y: -100 })
  const after = changed.find((m) => m.id === before.id)!
  assert.deepEqual(after.points[0], { x: 826, y: 609 })
  assert.deepEqual(after.points.slice(1), before.points.slice(1))
  assert.equal(before.points[0].y, 709)
  assert.notEqual(formatDistance(before.points, page.scale), formatDistance(after.points, page.scale))
})
test('moving an endpoint away or deleting its equipment detaches it without losing its position', () => {
  const { marks } = stagePlan().pages[0]
  const cable = marks.find((m) => m.cable === 'XLR')!
  const free = snapCable(
    { ...cable, points: [{ x: 100, y: 100 }, ...cable.points.slice(1)] },
    marks,
    6,
    0,
  )
  assert.equal(free.fromId, undefined)
  assert.equal(free.toId, cable.toId)
  const removed = followEquipment(marks.filter((m) => m.id !== cable.toId)).find(
    (m) => m.id === cable.id,
  )!
  assert.equal(removed.toId, undefined)
  assert.deepEqual(removed.points, cable.points)
})
test('copying linked objects never binds a clone to the original', () => {
  const { marks } = stagePlan().pages[0]
  const cable = marks.find((m) => m.cable === 'XLR')!
  const equipment = marks.find((m) => m.id === cable.fromId)!
  const [copy, symbol] = cloneMarks([cable, equipment])
  assert.equal(copy.fromId, symbol.id)
  assert.notEqual(copy.fromId, equipment.id)
  assert.equal(copy.toId, undefined)
})
