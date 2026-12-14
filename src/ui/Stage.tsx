import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type DragEvent,
} from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Scan,
  SlidersHorizontal,
  Trash2,
  X,
  Ruler,
  Type,
} from 'lucide-react'
import { equipmentAt, followEquipment, moveSelection, snapCable } from '../engine/connections.ts'
import {
  bounds,
  constrain,
  contains,
  coreBox,
  corners,
  dist,
  extent,
  findMark,
  handles,
  intersects,
  keepOnPage,
  label,
  mid,
  minus,
  nearestSegment,
  plus,
  resizeMark,
  segmentAt,
  snapped,
  textWidth,
} from '../engine/geometry.ts'
import {
  clamp,
  isBox,
  isDrawing,
  isInk,
  makeMark,
  pageFactor,
  type Box,
  type Mark,
  type Point,
} from '../engine/model.ts'
import { decodeImage } from '../engine/render.ts'
import { symbolById, type SymbolId } from '../engine/symbols.ts'
import { errorMessage, type Editor } from '../useEditor.ts'
import { IconButton, Popover } from './common.tsx'
import {
  local,
  paintSurface,
  rectOf,
  screen,
  screenBox,
  viewport,
  worldOffset,
  type View,
} from './canvasView.ts'

type Gesture = {
  mode:
    'pan' | 'move' | 'label' | 'resize' | 'draw' | 'erase' | 'crop' | 'cropHandle' | 'cropMove' | 'box'
  pointer: number
  start: Point
  current: Point
  origin: Point
  offset: Point
  mark?: Mark
  handle?: number
  ids: string[]
  shifted?: boolean
  crop?: Box
}
type Inline = { mark: Mark; existing: boolean }
const zero = { x: 0, y: 0 }
const pointer = (e: { clientX: number; clientY: number }, el: HTMLElement): Point => {
  const box = el.getBoundingClientRect()
  return { x: e.clientX - box.left, y: e.clientY - box.top }
}
function distinct(points: Point[], p: Point, min: number) {
  return !points.length || dist(points.at(-1)!, p) > min ? [...points, p] : points
}

export function Stage({ ed }: { ed: Editor }) {
  const { tool, page, brush, selection, single, focus, compare } = ed
  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 })
  const [photo, setPhoto] = useState<{ src: string; image: HTMLImageElement } | null>(null)
  const [fontReady, setFontReady] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState(zero)
  const [zoomMenu, setZoomMenu] = useState(false)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [trail, setTrail] = useState<Point[]>([])
  const [over, setOver] = useState<Point | null>(null)
  const [crop, setCrop] = useState<Box | null>(null)
  const [typing, setTyping] = useState<Inline | null>(null)
  const [space, setSpace] = useState(false)
  const [dragging, setDragging] = useState(false)
  const typingInput = useRef<HTMLTextAreaElement>(null)
  const touch = useRef(new Map<number, Point>())
  const pinch = useRef<{
    distance: number
    center: Point
    view: View
    zoom: number
    offset: Point
  } | null>(null)
  const view = useMemo(
    () => viewport(dimensions, page, zoom, offset, focus),
    [dimensions, page, zoom, offset, focus],
  )
  const image = photo?.src === page.src ? photo.image : null
  const loading = !!page.src && !image
  const onPage = (p: Point) => contains({ x: 0, y: 0, w: page.width, h: page.height }, p)
  const reset = () => {
    setZoom(1)
    setOffset(zero)
  }
  const [scaleHint, setScaleHint] = useState(false)

  useLayoutEffect(() => {
    const box = wrapper.current!
    const observer = new ResizeObserver(([e]) =>
      setDimensions({ width: e.contentRect.width, height: e.contentRect.height }),
    )
    observer.observe(box)
    void document.fonts.load('700 18px Inter').then(() => setFontReady(true))
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    const src = page.src
    if (!src) setPhoto(null)
    else
      decodeImage(src).then(
        (img) => {
          if (live) setPhoto({ image: img, src })
        },
        (e) => {
          if (live) ed.toast(errorMessage(e))
        },
      )
    return () => {
      live = false
    }
  }, [page.src, ed.toast])
  useLayoutEffect(() => {
    reset()
    setGesture(null)
    setCrop(null)
    setTrail([])
    setOver(null)
    setTyping(null)
    ed.setInline(false)
  }, [page.id, ed.resetView, page.width, page.height, ed.setInline])
  useEffect(() => {
    setTrail([])
    setGesture(null)
    setCrop(null)
    setOver(null)
    setScaleHint(tool === 'measure' && !page.scale)
  }, [tool, page.scale])
  useEffect(() => {
    if (typing) {
      typingInput.current?.focus()
      typingInput.current?.select()
    }
  }, [typing?.mark.id])

  const srcGesture = gesture?.mark
  const dragDelta = gesture ? minus(gesture.current, gesture.start) : zero
  let marks = page.marks
  if (typing?.existing) marks = marks.filter((m) => m.id !== typing.mark.id)
  if (gesture?.mode === 'label')
    marks = marks.map((m) =>
      m.id === gesture.mark?.id ? { ...m, labelOffset: plus(m.labelOffset ?? zero, dragDelta) } : m,
    )
  if (gesture?.mode === 'move') marks = moveSelection(marks, gesture.ids, dragDelta)
  if (gesture?.mode === 'erase') marks = marks.filter((m) => !gesture.ids.includes(m.id))
  if (gesture?.mode === 'resize' && srcGesture)
    marks = followEquipment(
      marks.map((m) =>
        m.id === srcGesture.id
          ? snapCable(
              resizeMark(m, gesture.handle!, gesture.current, gesture.shifted),
              page.marks,
              6 / view.scale,
              gesture.handle,
            )
          : m,
      ),
    )
  if (gesture?.mode === 'draw' && srcGesture)
    marks = [...marks, snapCable(srcGesture, page.marks, 6 / view.scale)]
  if (tool === 'cable' && trail.length && gesture?.mode !== 'draw') {
    const preview = makeMark('cable', trail[0], brush, page)
    preview.points = [...trail, over ? constrain(over, page) : trail.at(-1)!]
    marks = [...marks, snapCable(preview, page.marks, 6 / view.scale)]
  }
  const picked = useMemo(
    () => marks.filter((m) => selection.includes(m.id) && !m.hidden),
    [marks, selection],
  )
  const marquee = gesture?.mode === 'box' ? bounds([gesture.start, gesture.current]) : undefined
  const handleNear = (p: Point, r: number) =>
    single && !single.locked && !single.hidden
      ? handles(single).findIndex((q) => dist(p, q) < r / view.scale)
      : -1
  const handleIndex = over ? handleNear(over, 9) : -1
  const hover =
    tool === 'cable' && over
      ? equipmentAt(page.marks, over, 6 / view.scale)
      : tool === 'select' && over && !gesture && !space && !typing
        ? findMark(page, over, 5 / view.scale)
        : undefined
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || view.width < 2 || loading) return
    const frame = requestAnimationFrame(() =>
      paintSurface(el, view, page, image, marks, {
        selection: typing ? [] : picked,
        hover,
        marquee,
        crop: crop ?? undefined,
        active: gesture?.mark,
        compare,
      }),
    )
    return () => cancelAnimationFrame(frame)
  }, [
    view,
    marks,
    image,
    page,
    loading,
    picked,
    hover,
    typing,
    crop,
    gesture,
    marquee,
    compare,
    fontReady,
  ])

  function fitWidth() {
    const value = clamp(view.fitWidth / view.fit, 0.08, Math.max(8, 6 / view.fit))
    const after = viewport(dimensions, page, value, zero, focus)
    setZoom(value)
    setOffset({ x: 0, y: after.top - after.y })
    setZoomMenu(false)
    setOver(null)
  }
  function magnify(target: number, anchor?: Point, base = { view, zoom, offset }, pan = zero) {
    const value = clamp(target, 0.08, Math.max(8, 6 / view.fit))
    const b = base.view
    const center = { x: b.x + (page.width * b.scale) / 2, y: b.y + (page.height * b.scale) / 2 }
    const relative = minus(anchor ?? center, center)
    const next = plus(plus(base.offset, pan), {
      x: relative.x * (1 - value / base.zoom),
      y: relative.y * (1 - value / base.zoom),
    })
    const after = viewport(dimensions, page, value, next, focus)
    setZoom(value)
    setOffset(worldOffset(after, page, next, next.x, next.y))
    setOver(null)
    setZoomMenu(false)
  }
  useEffect(() => {
    const el = canvas.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (
        e.shiftKey ||
        (!e.ctrlKey && !e.metaKey && zoom > 1.05 && (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) < 45))
      ) {
        setOffset(
          worldOffset(
            view,
            page,
            offset,
            offset.x - (e.shiftKey ? e.deltaY : e.deltaX),
            offset.y - (e.shiftKey ? 0 : e.deltaY),
          ),
        )
      } else
        magnify(
          zoom * Math.exp(-clamp(e.deltaY, -150, 150) * (e.ctrlKey ? 0.009 : 0.002)),
          pointer(e, el),
        )
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  function startText(mark: Mark, existing: boolean) {
    ed.select([])
    setTyping({ mark, existing })
    ed.setInline(true)
  }
  function finishText(save: boolean) {
    if (!typing) return
    const { mark, existing } = typing
    if (save && mark.text.trim()) {
      const m = keepOnPage({ ...mark, text: mark.text.trimEnd() }, page)
      if (existing) {
        ed.patch({ text: m.text, points: m.points }, [m.id])
        ed.select([m.id])
      } else ed.add(m)
    } else if (!existing) ed.chooseTool('select')
    setTyping(null)
    ed.setInline(false)
  }
  function finishCable(points: Point[]) {
    if (points.length >= 2) {
      const m = makeMark('cable', points[0], brush, page)
      m.points = points
      ed.add(snapCable(m, page.marks, 6 / view.scale))
    }
    setTrail([])
    setGesture(null)
  }
  function confirmCrop() {
    if (!crop || crop.w < 2 || crop.h < 2) return
    setCrop(null)
    void ed.transform(crop)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        ed.dialog ||
        typing ||
        ed.busy ||
        ed.pending ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      const k = e.key.toLowerCase()
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        setSpace(true)
      }
      if (k === 'escape' && (gesture || trail.length || crop)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        setGesture(null)
        setTrail([])
        setCrop(null)
        return
      }
      if (tool === 'cable' && trail.length && ['enter', 'backspace', 'delete'].includes(k)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (k === 'enter') finishCable(trail)
        else setTrail(trail.slice(0, -1))
        return
      }
      if (k === 'enter' && crop) {
        e.preventDefault()
        confirmCrop()
      }
      if (
        k === 'enter' &&
        single?.type === 'text' &&
        !single.locked &&
        !single.hidden &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault()
        startText(single, true)
      }
      if (k === '+' || k === '=' || k === '-') {
        e.preventDefault()
        magnify(zoom * (k === '-' ? 1 / 1.2 : 1.2))
      }
      if (k === '0') {
        e.preventDefault()
        reset()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpace(false)
    }
    const blur = () => {
      setSpace(false)
      setGesture(null)
      touch.current.clear()
      pinch.current = null
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  })

  function down(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (e.button === 2 || loading || compare) return
    // Keep the browser's subsequent mouse focus from dismissing a new text field.
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    if (typing) return
    const origin = pointer(e, e.currentTarget),
      p = local(origin, view)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (e.pointerType === 'touch') {
      touch.current.set(e.pointerId, origin)
      if (touch.current.size >= 2) {
        const [a, b] = [...touch.current.values()]
        pinch.current = { distance: dist(a, b) || 1, center: mid(a, b), view, zoom, offset }
        setGesture(null)
        return
      }
    }
    const base = { pointer: e.pointerId, start: p, current: p, origin, offset, ids: [] as string[] }
    if (space || tool === 'pan' || e.button === 1) {
      setGesture({ ...base, mode: 'pan' })
      return
    }
    const handle = handleNear(p, e.pointerType === 'touch' ? 16 : 10)
    if (tool === 'select' && single && handle >= 0) {
      setGesture({ ...base, mode: 'resize', handle, mark: single })
      return
    }
    if (!onPage(p)) {
      if (tool === 'select') ed.select([])
      if (zoom > 1) setGesture({ ...base, mode: 'pan' })
      return
    }
    const touched = findMark(page, p, (e.pointerType === 'touch' ? 11 : 5) / view.scale)
    if (tool === 'select') {
      const info = single && single.type !== 'text' && label(single, page.scale)
      if (single && info && touched === single && !e.shiftKey && contains(info.box, p)) {
        setGesture({ ...base, mode: 'label', mark: single })
      } else if (!touched) {
        const ids = e.shiftKey ? selection : []
        ed.select(ids)
        setGesture({ ...base, mode: 'box', ids })
      } else {
        let ids = selection.includes(touched.id) ? selection : [touched.id]
        if (e.shiftKey || e.ctrlKey || e.metaKey)
          ids = selection.includes(touched.id)
            ? selection.filter((id) => id !== touched.id)
            : [...selection, touched.id]
        ed.select(ids)
        if (ids.includes(touched.id)) setGesture({ ...base, mode: 'move', ids })
      }
    } else if (tool === 'eraser')
      setGesture({ ...base, mode: 'erase', ids: touched ? [touched.id] : [] })
    else if (tool === 'text') startText(makeMark('text', p, brush, page), false)
    else if (tool === 'crop') {
      const i = crop ? corners(crop).findIndex((c) => dist(c, p) < 12 / view.scale) : -1
      if (crop && i >= 0) setGesture({ ...base, start: corners(crop)[(i + 2) % 4], mode: 'cropHandle' })
      else if (crop && contains(crop, p)) setGesture({ ...base, mode: 'cropMove', crop })
      else {
        setGesture({ ...base, mode: 'crop' })
        setCrop(null)
      }
    } else if (isDrawing(tool)) {
      const mark = makeMark(tool, p, brush, page)
      if (tool === 'cable' && trail.length) {
        const end = e.shiftKey ? snapped(trail.at(-1)!, p) : p
        mark.points = distinct(trail, end, 3 / view.scale)
      } else if (!isInk(tool) && tool !== 'symbol' && tool !== 'stamp') mark.points = [p, p]
      setGesture({ ...base, mode: 'draw', mark })
    }
  }

  function updateGesture(g: Gesture, p: Point, shift: boolean): Gesture {
    const next = { ...g, current: p, shifted: shift }
    if (g.mode === 'draw' && g.mark) {
      const m = g.mark
      const at = constrain(p, page)
      if (isInk(m.type)) next.mark = { ...m, points: distinct(m.points, at, 1 / view.scale) }
      else if (m.type === 'symbol' || m.type === 'stamp') next.mark = { ...m, points: [at] }
      else if (m.type === 'cable') {
        const start = trail.length ? trail.at(-1)! : g.start
        const end = shift ? constrain(snapped(start, at), page) : at
        next.mark = { ...m, points: [...(trail.length ? trail : [start]), end] }
      } else
        next.mark = {
          ...m,
          points: [g.start, shift ? constrain(snapped(g.start, at, isBox(m.type)), page) : at],
        }
    } else if (g.mode === 'erase') {
      const count = Math.min(80, Math.max(1, Math.ceil((dist(g.current, p) * view.scale) / 4)))
      const ids = new Set(g.ids)
      for (let i = 1; i <= count; i++) {
        const point = {
          x: g.current.x + ((p.x - g.current.x) * i) / count,
          y: g.current.y + ((p.y - g.current.y) * i) / count,
        }
        const found = findMark(page, point, 8 / view.scale)
        if (found) ids.add(found.id)
      }
      next.ids = [...ids]
    }
    return next
  }

  function move(e: ReactPointerEvent<HTMLCanvasElement>) {
    const current = pointer(e, e.currentTarget),
      p = local(current, view)
    if (e.pointerType === 'touch' && touch.current.has(e.pointerId)) {
      touch.current.set(e.pointerId, current)
      if (pinch.current && touch.current.size >= 2) {
        const [a, b] = [...touch.current.values()],
          base = pinch.current
        magnify(
          (base.zoom * dist(a, b)) / base.distance,
          base.center,
          base,
          minus(mid(a, b), base.center),
        )
        return
      }
    }
    setOver(p)
    if (!gesture || gesture.pointer !== e.pointerId) return
    const g = gesture
    if (g.mode === 'pan') {
      const delta = minus(current, g.origin)
      setOffset(worldOffset(view, page, offset, g.offset.x + delta.x, g.offset.y + delta.y))
    } else if (g.mode === 'crop' || g.mode === 'cropHandle')
      setCrop(bounds([g.start, constrain(p, page)]))
    else if (g.mode === 'cropMove' && g.crop)
      setCrop({
        ...g.crop,
        x: clamp(g.crop.x + p.x - g.start.x, 0, page.width - g.crop.w),
        y: clamp(g.crop.y + p.y - g.start.y, 0, page.height - g.crop.h),
      })
    else setGesture((prev) => (prev ? updateGesture(prev, p, e.shiftKey) : null))
  }
  function release(e: ReactPointerEvent<HTMLCanvasElement>, cancel = false) {
    touch.current.delete(e.pointerId)
    if (touch.current.size < 2) pinch.current = null
    if (e.pointerType === 'touch') setOver(null)
    if (!gesture || gesture.pointer !== e.pointerId) return
    setGesture(null)
    if (cancel) return
    const at = pointer(e, e.currentTarget),
      p = local(at, view)
    const g = updateGesture(gesture, p, e.shiftKey)
    const moved = dist(g.origin, at) > 3
    if (g.mode === 'label' && moved && g.mark)
      ed.patch({ labelOffset: plus(g.mark.labelOffset ?? zero, minus(p, g.start)) }, [g.mark.id])
    if (g.mode === 'move' && moved) ed.move(minus(p, g.start))
    if (g.mode === 'resize' && g.mark && moved) {
      const m = resizeMark(g.mark, g.handle!, p, e.shiftKey)
      ed.patch(snapCable(m, page.marks, 6 / view.scale, g.handle), [m.id])
    }
    if (g.mode === 'erase' && g.ids.length) ed.remove(g.ids)
    if (g.mode === 'box' && moved) {
      const rect = bounds([g.start, p])
      const ids = page.marks
        .filter((m) => !m.hidden && !m.locked && intersects(extent(m, page.scale), rect))
        .map((m) => m.id)
      ed.select([...new Set([...g.ids, ...ids])])
    }
    if (g.mode === 'draw' && g.mark) {
      const mark = g.mark
      if (mark.type === 'cable') {
        const points = distinct(trail, mark.points.at(-1)!, 4 / view.scale)
        if (!trail.length && moved) finishCable(mark.points)
        else if (trail.length && points.length === trail.length) finishCable(trail)
        else setTrail(points)
        return
      }
      if (mark.type === 'stamp' || mark.type === 'symbol') ed.add(keepOnPage(mark, page))
      else if (isInk(mark.type)) ed.add(mark)
      else if (
        moved &&
        (!isBox(mark.type) || Math.min(coreBox(mark).w, coreBox(mark).h) > 1 / view.scale)
      )
        ed.add(mark)
      else if (mark.type !== 'measure') {
        const factor = pageFactor(page)
        mark.points = [
          g.start,
          plus(g.start, { x: 180 * factor, y: (mark.type === 'arrow' ? -95 : 108) * factor }),
        ]
        ed.add(keepOnPage(mark, page))
      }
    }
  }
  function doubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (tool !== 'select' || compare) return
    const p = local(pointer(e, e.currentTarget), view)
    const mark = findMark(page, p, 7 / view.scale)
    if (!mark) return
    if (mark.type === 'text') startText(mark, true)
    else if (mark.type === 'cable') {
      const pts = mark.points.slice(),
        i = segmentAt(pts, p, 10 / view.scale)
      if (i < 1) {
        ed.inspect(mark)
        return
      }
      const corner = pts.findIndex((q) => dist(q, p) < 8 / view.scale)
      if (corner > 0 && corner < pts.length - 1) pts.splice(corner, 1)
      else if (corner === -1) pts.splice(i, 0, nearestSegment(p, pts[i - 1], pts[i]))
      else return
      ed.patch({ points: pts }, [mark.id])
    } else ed.inspect(mark)
  }
  function drop(e: DragEvent<HTMLCanvasElement>) {
    const id = e.dataTransfer.getData('application/x-av-symbol') as SymbolId
    setDragging(false)
    if (!symbolById.has(id)) return
    e.preventDefault()
    e.stopPropagation()
    const point = local(pointer(e, e.currentTarget), view)
    if (onPage(point)) ed.placeSymbol(id, point)
    else ed.toast('Drop the symbol inside the page.')
  }
  const cursor =
    gesture?.mode === 'pan'
      ? 'grabbing'
      : space || tool === 'pan'
        ? 'grab'
        : tool === 'text'
          ? 'text'
          : tool === 'select'
            ? handleIndex >= 0
              ? 'crosshair'
              : hover || gesture?.mode === 'move' || gesture?.mode === 'label'
                ? 'move'
                : 'default'
            : tool === 'eraser'
              ? 'cell'
              : 'crosshair'
  const toolbar =
    picked.length && !gesture && !typing && !compare && !crop && tool === 'select'
      ? screenBox(rectOf(picked, page), view)
      : null
  const inputStyle = typing
    ? {
        left: screen(typing.mark.points[0], view).x,
        top: screen(typing.mark.points[0], view).y,
        fontSize: typing.mark.size * view.scale,
        color: typing.mark.color,
        fontWeight: typing.mark.fontStyle === 'normal' ? 450 : 700,
        width: Math.max(
          125,
          ...typing.mark.text
            .split('\n')
            .map(
              (s) =>
                textWidth(s, typing.mark.size, typing.mark.fontStyle !== 'normal') * view.scale + 16,
            ),
        ),
        height:
          Math.max(1, typing.mark.text.split('\n').length) * typing.mark.size * 1.22 * view.scale + 6,
        WebkitTextStroke: typing.mark.outline
          ? typing.mark.size * view.scale * 0.14 +
            'px ' +
            (typing.mark.color === '#ffffff' ? '#222' : 'white')
          : undefined,
      }
    : undefined
  return (
    <div ref={wrapper} className={'stage' + (dragging ? ' active-drop' : '')}>
      <canvas
        aria-label={'Annotation canvas, ' + page.name}
        tabIndex={0}
        style={{ cursor, visibility: loading ? 'hidden' : 'visible' }}
        ref={canvas}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => release(e)}
        onPointerCancel={(e) => release(e, true)}
        onDoubleClick={doubleClick}
        onPointerLeave={() => setOver(null)}
        onContextMenu={(e) => {
          e.preventDefault()
          if (tool === 'cable') finishCable(trail)
          else if (single) ed.inspect(single)
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-av-symbol')) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
            setDragging(true)
          }
        }}
        onDrop={drop}
        onDragLeave={() => setDragging(false)}
      />
      {loading && (
        <div className="loader" role="status">
          Opening page…
        </div>
      )}
      {typing && (
        <textarea
          style={inputStyle}
          value={typing.mark.text}
          aria-label="Annotation text"
          maxLength={4096}
          ref={typingInput}
          className="inline-input"
          onBlur={() => finishText(true)}
          onChange={(e) => setTyping({ ...typing, mark: { ...typing.mark, text: e.target.value } })}
          onKeyDown={(e) => {
            if (
              e.key === 'Escape' ||
              (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing)
            ) {
              e.preventDefault()
              e.stopPropagation()
              finishText(e.key !== 'Escape')
            }
          }}
        />
      )}
      {toolbar && !single?.locked && (
        <div
          className="selection-bar surface"
          style={{
            left: clamp(toolbar.x + toolbar.w / 2, 104, dimensions.width - 104),
            top: clamp(
              toolbar.y > 57 ? toolbar.y - 54 : toolbar.y + toolbar.h + 12,
              6,
              dimensions.height - 62,
            ),
          }}
        >
          {single ? (
            <IconButton label="Edit annotation" onClick={() => ed.inspect(single)}>
              <SlidersHorizontal size={17} />
            </IconButton>
          ) : (
            <span>{picked.length} selected</span>
          )}
          {single?.type === 'text' && (
            <IconButton label="Edit text" onClick={() => startText(single, true)}>
              <Type size={17} />
            </IconButton>
          )}
          {(single?.type === 'measure' || single?.type === 'cable') && (
            <IconButton label="Set scale" onClick={() => ed.setDialog('calibrate')}>
              <Ruler size={17} />
            </IconButton>
          )}
          <IconButton label="Duplicate" onClick={() => ed.duplicate()}>
            <Copy size={17} />
          </IconButton>
          <IconButton className="danger" label="Delete" onClick={() => ed.remove()}>
            <Trash2 size={17} />
          </IconButton>
        </div>
      )}
      {crop && !gesture && (
        <div className="hint surface">
          <span>
            {Math.round(crop.w)} × {Math.round(crop.h)} px
          </span>
          <button className="primary small" disabled={crop.w < 2 || crop.h < 2} onClick={confirmCrop}>
            <Check />
            Apply crop
          </button>
          <IconButton label="Cancel crop" onClick={() => ed.chooseTool('select')}>
            <X />
          </IconButton>
        </div>
      )}
      {tool === 'cable' && trail.length > 0 && (
        <div className="hint surface">
          <span>{brush.cable} · Click to add a bend</span>
          <button
            disabled={trail.length < 2}
            className="primary small"
            onClick={() => finishCable(trail)}
          >
            Finish
          </button>
          <IconButton label="Cancel route" onClick={() => setTrail([])}>
            <X />
          </IconButton>
        </div>
      )}
      {tool === 'symbol' && !ed.pane && !gesture && (
        <div className="hint surface">
          <span>Tap the page to place {symbolById.get(brush.symbol)?.name}</span>
          <IconButton label="Cancel placement" onClick={() => ed.chooseTool('select')}>
            <X />
          </IconButton>
        </div>
      )}
      {tool === 'measure' && scaleHint && !gesture && (
        <div className="hint surface">
          <span>Draw a known distance, then set the scale.</span>
          <IconButton label="Dismiss" onClick={() => setScaleHint(false)}>
            <X />
          </IconButton>
        </div>
      )}
      {compare && (
        <div className="hint surface">
          <span>Original page</span>
          <button className="primary small" onClick={() => ed.setCompare(false)}>
            Show annotations
          </button>
        </div>
      )}
      {!focus && (
        <div className="zoom surface">
          <IconButton
            tip="top"
            label="Zoom out"
            disabled={zoom <= 0.08}
            onClick={() => magnify(zoom / 1.2)}
          >
            <Minus size={17} />
          </IconButton>
          <button
            className="zoom-value"
            aria-label="Zoom options"
            onClick={() => setZoomMenu(!zoomMenu)}
          >
            {Math.round(view.scale * 100)}%<ChevronDown size={14} />
          </button>
          <IconButton tip="top" label="Zoom in" onClick={() => magnify(zoom * 1.2)}>
            <Plus size={17} />
          </IconButton>
          <div className="divider" />
          <IconButton tip="top" label="Fit to window" shortcut="0" onClick={reset}>
            <Scan size={18} />
          </IconButton>
          {zoomMenu && (
            <Popover className="zoom-menu menu" onDismiss={() => setZoomMenu(false)}>
              <form
                className="zoom-entry"
                onSubmit={(e) => {
                  e.preventDefault()
                  const percent = Number(new FormData(e.currentTarget).get('percent'))
                  if (percent > 0) magnify(percent / 100 / view.fit)
                }}
              >
                <input
                  type="number"
                  aria-label="Zoom percentage"
                  name="percent"
                  defaultValue={Math.max(1, Math.round(view.scale * 100))}
                  min={Math.max(1, Math.ceil(view.fit * 8))}
                  max={Math.floor(Math.max(8 * view.fit, 6) * 100)}
                  required
                />
                %
                <IconButton label="Apply zoom" type="submit">
                  <Check size={16} />
                </IconButton>
              </form>
              <button
                onClick={() => {
                  reset()
                  setZoomMenu(false)
                }}
              >
                Fit to window
              </button>
              <button onClick={fitWidth}>Fit page width</button>
              {[25, 50, 75, 100, 150, 200, 400].map((v) => (
                <button key={v} onClick={() => magnify(v / 100 / view.fit)}>
                  {v}%
                </button>
              ))}
            </Popover>
          )}
        </div>
      )}
      <div className="view-buttons surface">
        <IconButton
          tip="top"
          label={focus ? 'Exit focus mode' : 'Focus mode'}
          shortcut="F"
          onClick={() => ed.setFocus(!focus)}
        >
          {focus ? <Minimize size={18} /> : <Maximize size={18} />}
        </IconButton>
      </div>
    </div>
  )
}
