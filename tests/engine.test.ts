import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bounds,
  centered,
  dist,
  findMark,
  formatDistance,
  handles,
  hit,
  keepOnPage,
  length,
  resizeMark,
  rotateMark,
  routeMidpoint,
  segmentAt,
  snapped,
} from '../src/engine/geometry.ts'
import {
  brushDefault,
  demoProject,
  makeMark,
  newPage,
  newProject,
  type Mark,
} from '../src/engine/model.ts'
import { history, initial, type Snapshot } from '../src/engine/history.ts'
import { pageRange, readProject, serialize, validSize } from '../src/files/project.ts'
import { csv, safeName } from '../src/files/export.ts'
import { symbols } from '../src/engine/symbols.ts'

const page = newPage('Plan', 1600, 1024)
const p = { x: 100, y: 100 },
  q = { x: 500, y: 400 }
const rect: Mark = { ...makeMark('rectangle', p, brushDefault, page), points: [p, q] }

test('box geometry and 45 degree snapping work in reverse directions', () => {
  assert.deepEqual(bounds([q, p]), { x: 100, y: 100, w: 400, h: 300 })
  assert.deepEqual(centered(p, 50, 80), { x: 75, y: 60, w: 50, h: 80 })
  assert.equal(snapped(p, { x: 260, y: 93 }).y, 100)
  assert.deepEqual(snapped(q, p, true), { x: 100, y: 0 })
  assert.ok(Math.abs(dist(snapped(q, p), q) - 500) < 1e-6)
})
test('measurements follow all bends and display the calibrated unit', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 0, y: 300 },
    { x: 400, y: 300 },
  ]
  assert.equal(length(path), 700)
  assert.deepEqual(routeMidpoint(path), { x: 50, y: 300 })
  assert.equal(formatDistance(path), '700 px')
  assert.equal(formatDistance(path, { perPixel: 0.015, unit: 'm' }), '10.5 m')
  assert.equal(segmentAt(path, { x: 150, y: 299 }, 2), 2)
  assert.equal(segmentAt(path, { x: 150, y: 294 }, 2), -1)
})
test('hollow shapes select only on the line, filled shapes select inside', () => {
  assert.equal(hit(rect, { x: 180, y: 200 }, 3), false)
  assert.equal(hit(rect, { x: 101, y: 200 }, 3), true)
  assert.equal(hit({ ...rect, filled: true }, { x: 180, y: 200 }, 3), true)
  assert.equal(hit({ ...rect, type: 'ellipse' }, p, 2), false)
  assert.equal(hit({ ...rect, type: 'ellipse' }, { x: 300, y: 100 }, 2), true)
})
test('locked and hidden annotations do not intercept drawing or erasing', () => {
  const marks = [rect, { ...rect, id: '2', hidden: true }, { ...rect, id: '3', locked: true }]
  assert.equal(findMark({ ...page, marks }, p, 2)?.id, rect.id)
})
test('all rectangle handles preserve the opposite corner when dragged', () => {
  handles(rect).forEach((_, i) => {
    const resized = resizeMark(rect, i, { x: 40, y: 30 })
    assert.deepEqual(resized.points[0], handles(rect)[(i + 2) % 4])
  })
  const line = { ...rect, type: 'arrow' as const }
  assert.deepEqual(resizeMark(line, 1, { x: 0, y: 0 }).points, [p, { x: 0, y: 0 }])
})
test('all AV symbols can be positioned without clipping a label at edges', () => {
  for (const s of symbols) {
    const mark = makeMark('symbol', { x: 0, y: 0 }, { ...brushDefault, symbol: s.id }, page)
    const placed = keepOnPage(mark, page)
    assert.equal(placed.text, s.name)
    assert.ok(placed.points[0].x > 0)
    assert.ok(placed.points[0].y > 0)
    assert.equal(hit(placed, placed.points[0], 0), true)
  }
})
test('four quarter turns restore point coordinates', () => {
  let m = rect
  for (const h of [1024, 1600, 1024, 1600]) m = rotateMark(m, h)
  assert.deepEqual(m, rect)
})
test('undo, redo, grouped field changes and history branching', () => {
  const doc = demoProject()
  let h = initial(doc)
  const edit = (name: string, time: number, key?: string) => {
    h = history(h, {
      type: 'edit',
      change: (s: Snapshot) => ({ ...s, doc: { ...s.doc, name } }),
      key,
      time,
    })
  }
  edit('A', 1, 'name')
  edit('AB', 2, 'name')
  edit('ABC', 1300, 'name')
  assert.equal(h.past.length, 2)
  h = history(h, { type: 'undo' })
  assert.equal(h.now.doc.name, 'AB')
  h = history(h, { type: 'undo' })
  assert.equal(h.now.doc.name, doc.name)
  h = history(h, { type: 'redo' })
  assert.equal(h.now.doc.name, 'AB')
  edit('New branch', 1401)
  assert.equal(h.future.length, 0)
  for (let i = 0; i < 100; i++) edit(String(i), 1500 + i)
  assert.equal(h.past.length, 80)
})
test('project round-trip preserves content without reusing IDs', () => {
  const doc = demoProject(),
    copy = readProject(serialize(doc))
  assert.equal(copy.name, doc.name)
  assert.notEqual(copy.id, doc.id)
  assert.notEqual(copy.pages[0].id, doc.pages[0].id)
  const mark = copy.pages[0].marks[0]
  assert.deepEqual({ ...mark, id: doc.pages[0].marks[0].id }, doc.pages[0].marks[0])
})
test('untrusted projects cannot load remote assets, oversized canvases or malformed marks', () => {
  assert.equal(validSize(32768, 100), false)
  assert.equal(validSize(10000, 10000), false)
  for (const delta of [
    { src: 'https://example.org/a.jpg' },
    { src: 'javascript:void(0)' },
    { width: 0 },
    { marks: [{ ...rect, points: [] }] },
    { marks: [{ ...rect, color: 'invalid' }] },
    { marks: [{ ...rect, symbol: 'undeclared' }] },
    { marks: [{ ...rect, points: [{ x: Infinity, y: null }] }] },
    { marks: [{ ...rect, symbol: 'undeclared', type: 'symbol' }] },
  ]) {
    assert.throws(() =>
      readProject(serialize(newProject('Invalid', [{ ...page, ...delta } as PageLike]))),
    )
  }
  assert.throws(() => readProject('{}'))
})
type PageLike = typeof page
test('CSV escapes user-entered cells, lists calibrated lengths and omits hidden marks', () => {
  const cable = {
    ...makeMark('cable', p, brushDefault, page),
    points: [p, q],
    text: 'Stage, left',
    ref: ' =1+1',
    notes: 'Has "quotes"',
  }
  const result = csv([
    {
      ...page,
      scale: { unit: 'ft', perPixel: 0.1 },
      marks: [cable, { ...rect, hidden: true, text: 'DO NOT EXPORT' }],
    },
  ])
  assert.match(result, /"Stage, left","' =1\+1","50","ft","Has ""quotes"""/)
  assert.doesNotMatch(result, /DO NOT EXPORT/)
  assert.equal(safeName('a:b/c*'), 'a-b-c-')
})

test('PDF page ranges support individual pages, ordering and strict bounds', () => {
  assert.deepEqual(pageRange('', 3), [0, 1, 2])
  assert.deepEqual(pageRange('4, 1–3, 2, 6-7', 7), [3, 0, 1, 2, 5, 6])
  for (const input of ['0', '1-2,', '3-2', '1.2', '2 - 61', '12a', '2-', ' , ', '3e1'])
    assert.equal(pageRange(input, 60), null)
})
test('opposite rotations restore symbol angle, position and offset label', () => {
  const mark = {
    ...makeMark('symbol', p, brushDefault, page),
    angle: 123,
    labelOffset: { x: 50, y: 12 },
  }
  assert.deepEqual(rotateMark(rotateMark(mark, page.height), page.height, false), mark)
})
