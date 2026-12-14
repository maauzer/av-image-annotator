import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { cloneMarks, followEquipment, moveSelection } from './engine/connections.ts'
import { history, initial, type Snapshot } from './engine/history.ts'
import {
  brushDefault,
  demoProject,
  isInk,
  makeMark,
  names,
  pageFactor,
  palette,
  type Brush,
  type Mark,
  type Page,
  type Point,
  type Project,
  type Tool,
} from './engine/model.ts'
import { keepOnPage, shiftMark } from './engine/geometry.ts'
import { cropPage, rotatePage } from './engine/transform.ts'
import { saveProject } from './files/storage.ts'
import { download, makeFile, safeName, type Format } from './files/export.ts'
import { limitPages } from './files/project.ts'
import type { SymbolId } from './engine/symbols.ts'

export type Pane = 'library' | 'layers' | 'properties'
export type Dialog =
  | 'import'
  | 'append'
  | 'export'
  | 'blank'
  | 'rename'
  | 'help'
  | 'install'
  | 'recent'
  | 'calibrate'
  | 'clear'
  | 'resize'
  | 'pages'
  | 'removePage'
  | null
type SaveState = 'saving' | 'saved' | 'error'
export const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please try again.'
const narrow = () => window.matchMedia('(max-width: 930px)').matches
export function useEditor(start: Snapshot) {
  const [timeline, dispatch] = useReducer(history, start, (s) => initial(s.doc, s.index))
  const { doc, index } = timeline.now
  const page = doc.pages[index]
  const [selection, setSelection] = useState<string[]>([])
  const selected = page.marks.filter((m) => selection.includes(m.id))
  const single = selected.length === 1 ? selected[0] : null
  const [tool, setTool] = useState<Tool>('select')
  const [brush, setBrush] = useState<Brush>(brushDefault)
  const [pane, setPane] = useState<Pane | null>(narrow() ? null : 'library')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState<SaveState>('saving')
  const [unprotected, setUnprotected] = useState(false)
  const backedUp = useRef<Project | null>(start.doc)
  const [pending, setPending] = useState<Snapshot | null>(null)
  const [focus, setFocus] = useState(false)
  const [compare, setCompare] = useState(false)
  const [inline, setInline] = useState(false)
  const [resetView, setResetView] = useState(0)
  const clipboard = useRef<Mark[]>([])
  const lastToolColor = useRef<string>(brushDefault.color)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const toast = useCallback((text: string) => {
    clearTimeout(toastTimer.current)
    setMessage(text)
    toastTimer.current = setTimeout(() => setMessage(''), 3600)
  }, [])
  useEffect(() => {
    document.title = doc.name + ' · AV Annotator'
  }, [doc.name])
  useEffect(() => {
    let live = true,
      queued = true
    setSaved('saving')
    const save = () => {
      if (!queued) return
      queued = false
      saveProject(doc, index).then(
        () => {
          if (live) {
            backedUp.current = doc
            setUnprotected(false)
            setSaved('saved')
          }
        },
        () => {
          if (live) {
            setUnprotected(backedUp.current !== doc)
            setSaved('error')
          }
        },
      )
    }
    const timer = setTimeout(save, 180)
    const visibility = () => {
      if (document.hidden) save()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', save)
    return () => {
      live = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', save)
    }
  }, [doc, index])
  useEffect(() => {
    if (!unprotected) return
    const warn = (event: BeforeUnloadEvent) => {
      if (backedUp.current !== doc) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [doc, unprotected])
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 930px)')
    const listen = () => setPane(mq.matches ? null : 'library')
    mq.addEventListener('change', listen)
    return () => mq.removeEventListener('change', listen)
  }, [])
  useEffect(() => {
    if (!single && pane === 'properties') setPane(narrow() ? null : 'library')
  }, [single, pane])
  const edit = (change: (s: Snapshot) => Snapshot, key?: string) =>
    dispatch({ type: 'edit', change, key, time: Date.now() })
  function updatePage(fn: (page: Page) => Page, key?: string) {
    edit((s) => {
      const before = s.doc.pages[s.index]
      const after = fn(before)
      if (after === before) return s
      return {
        ...s,
        doc: {
          ...s.doc,
          pages: s.doc.pages.map((p) =>
            p === before ? { ...after, marks: followEquipment(after.marks) } : p,
          ),
        },
      }
    }, key)
  }
  function changeMarks(fn: (marks: Mark[]) => Mark[], key?: string) {
    updatePage((p) => ({ ...p, marks: fn(p.marks) }), key)
  }
  function patch(data: Partial<Mark>, ids = selection, key?: string, force = false) {
    changeMarks(
      (marks) => marks.map((m) => (ids.includes(m.id) && (!m.locked || force) ? { ...m, ...data } : m)),
      key,
    )
  }
  function patchBrush(data: Partial<Brush>) {
    if (
      data.color &&
      tool !== 'highlight' &&
      tool !== 'cable' &&
      tool !== 'measure' &&
      tool !== 'stamp'
    )
      lastToolColor.current = data.color
    setBrush((prev) => ({ ...prev, ...data }))
  }
  function chooseTool(next: Tool, settings?: Partial<Brush>) {
    setSelection([])
    setCompare(false)
    setTool(next)
    const c =
      next === 'highlight'
        ? palette[3]
        : next === 'measure'
          ? palette[3]
          : next === 'stamp'
            ? palette[4]
            : lastToolColor.current
    setBrush((previous) => ({ ...previous, color: c, ...settings }))
    if (narrow()) setPane(null)
  }
  function select(ids: string[]) {
    setSelection(ids)
    if (ids.length) setTool('select')
  }
  function add(mark: Mark, sticky = isInk(mark.type)) {
    changeMarks((ms) => {
      const at = ms.findIndex((m) => m.id === mark.fromId || m.id === mark.toId)
      return at === -1 ? [...ms, mark] : [...ms.slice(0, at), mark, ...ms.slice(at)]
    })
    if (!sticky) select([mark.id])
    else setSelection([])
  }
  function placeSymbol(id: SymbolId, p: Point) {
    const m = makeMark('symbol', p, { ...brush, symbol: id }, page)
    add(keepOnPage(m, page))
    if (narrow()) setPane(null)
  }
  function remove(ids = selection) {
    if (!page.marks.some((m) => ids.includes(m.id) && !m.locked)) return
    changeMarks((ms) => ms.filter((m) => !ids.includes(m.id) || m.locked))
    setSelection([])
  }
  function move(delta: Point, key?: string) {
    if (!selected.some((m) => !m.locked)) return
    changeMarks((ms) => moveSelection(ms, selection, delta), key)
  }
  function duplicate(ms = selected) {
    const offset = pageFactor(page) * 24
    const clones = cloneMarks(ms).map((m) =>
      keepOnPage(shiftMark({ ...m, locked: false, hidden: false }, { x: offset, y: offset }), page),
    )
    if (!clones.length) return
    changeMarks((before) => [...before, ...clones])
    select(clones.map((m) => m.id))
  }
  function order(id: string, up: boolean) {
    changeMarks((ms) => {
      const items = ms.slice(),
        i = items.findIndex((m) => m.id === id)
      const j = i + (up ? 1 : -1)
      if (i >= 0 && j >= 0 && j < items.length) [items[i], items[j]] = [items[j], items[i]]
      return items
    })
  }
  function undo() {
    setSelection([])
    dispatch({ type: 'undo' })
  }
  function redo() {
    setSelection([])
    dispatch({ type: 'redo' })
  }
  function goTo(i: number) {
    if (i < 0 || i >= doc.pages.length) return
    setSelection([])
    setCompare(false)
    dispatch({ type: 'page', index: i })
  }
  function switchTo(next: Snapshot) {
    setPending(null)
    setUnprotected(false)
    dispatch({ type: 'open', ...next })
    chooseTool('select')
    setFiles([])
    setDialog(null)
    setResetView((x) => x + 1)
  }
  async function open(next: Project, at = 0, append = false) {
    if (append) {
      if (doc.pages.length + next.pages.length > limitPages)
        throw new Error('You can add up to ' + (limitPages - doc.pages.length) + ' more pages.')
      edit((s) => ({
        doc: { ...s.doc, pages: [...s.doc.pages, ...next.pages] },
        index: s.doc.pages.length,
      }))
      chooseTool('select')
      setFiles([])
      setDialog(null)
      return true
    }
    const target = { doc: next, index: Math.min(next.pages.length - 1, at) }
    if (backedUp.current !== doc) {
      setBusy('Saving current project…')
      try {
        await saveProject(doc, index)
        backedUp.current = doc
      } catch {
        setPending(target)
        setDialog(null)
        setSaved('error')
        setUnprotected(true)
        return false
      } finally {
        setBusy('')
      }
    }
    switchTo(target)
    return true
  }
  function importFiles(input: File[], append = false) {
    setFiles(input)
    setDialog(append ? 'append' : 'import')
  }
  async function saveAs(format: Format, includeSummary = false, indices?: number[]) {
    setBusy('Preparing export…')
    try {
      const subset = format === 'pdf' && indices?.length
      const output = subset ? { ...doc, pages: indices.map((i) => doc.pages[i]) } : doc
      const data = await makeFile(output, subset ? 0 : index, format, setBusy, includeSummary)
      const suffix =
        (format === 'png' || format === 'jpg') && doc.pages.length > 1 ? ' - ' + (index + 1) : ''
      download(data, safeName(doc.name) + suffix + '.' + format)
      if (format === 'avmark') {
        backedUp.current = doc
        setUnprotected(false)
      }
      setDialog(null)
      toast(format.toUpperCase() + ' export ready')
    } catch (err) {
      toast(errorMessage(err))
      setDialog(null)
    } finally {
      setBusy('')
    }
  }
  async function copyImage() {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': makeFile(doc, index, 'png', () => {}) }),
      ])
      toast('Image copied to clipboard')
    } catch {
      toast('Clipboard unavailable. Export a PNG to save the image.')
    }
  }
  async function transform(crop?: { x: number; y: number; w: number; h: number }, clockwise = true) {
    setBusy(crop ? 'Cropping page…' : 'Rotating page…')
    try {
      const transformed = crop ? await cropPage(page, crop) : await rotatePage(page, clockwise)
      updatePage(() => transformed)
      chooseTool('select')
      setResetView((x) => x + 1)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy('')
    }
  }
  function inspect(m: Mark) {
    select([m.id])
    setPane('properties')
  }
  function freshDemo() {
    open(demoProject())
  }
  const title = single ? names[single.type] : names[tool]
  return {
    doc,
    index,
    page,
    title,
    tool,
    brush,
    selection,
    selected,
    single,
    pane,
    dialog,
    files,
    message,
    busy,
    saved,
    focus,
    compare,
    inline,
    resetView,
    clipboard,
    unprotected,
    pending,
    setPending,
    switchTo,
    canUndo: !!timeline.past.length,
    canRedo: !!timeline.future.length,
    setBusy,
    setPane,
    setDialog,
    setFocus,
    setCompare,
    setInline,
    setResetView,
    toast,
    edit,
    updatePage,
    changeMarks,
    patch,
    patchBrush,
    chooseTool,
    select,
    add,
    placeSymbol,
    remove,
    move,
    duplicate,
    order,
    undo,
    redo,
    goTo,
    open,
    importFiles,
    saveAs,
    copyImage,
    transform,
    inspect,
    freshDemo,
  }
}
export type Editor = ReturnType<typeof useEditor>
