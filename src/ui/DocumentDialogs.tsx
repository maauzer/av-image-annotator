import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Clipboard,
  Download,
  FileImage,
  FileJson,
  FileSpreadsheet,
  Files,
  FileText,
  FolderOpen,
  Plus,
  Trash2,
} from 'lucide-react'
import { formats, type Format } from '../files/export.ts'
import { loadProject, recent, removeProject, type Recent } from '../files/storage.ts'
import { validSize, limitPages, pageRange } from '../files/project.ts'
import { newPage, newProject, shortcuts, names, type Unit, type Page } from '../engine/model.ts'
import { length } from '../engine/geometry.ts'
import { errorMessage, type Editor } from '../useEditor.ts'
import { IconButton, Modal, SelectField, Toggle } from './common.tsx'
import { ImportDialog } from './ImportDialog.tsx'

const descriptions: Record<Format, string> = {
  png: 'Current page, full resolution',
  jpg: 'Current page, compact file',
  pdf: 'All pages, flattened for sharing',
  enex: 'All pages as flattened PNGs',
  avmark: 'All layers, notes and source images',
  csv: 'Visible layers, channels and lengths',
}
const formatIcons = {
  png: FileImage,
  jpg: FileImage,
  pdf: FileText,
  avmark: FileJson,
  enex: Files,
  csv: FileSpreadsheet,
}

function ExportDialog({ ed }: { ed: Editor }) {
  const [fmt, setFmt] = useState<Format>('png')
  const [summary, setSummary] = useState(false)
  const [range, setRange] = useState('')
  const indices = pageRange(range, ed.doc.pages.length)
  return (
    <Modal title="Export" onClose={() => ed.setDialog(null)} className="export-dialog">
      <div className="export-options">
        {(Object.keys(formats) as Format[]).map((k) => {
          const Icon = formatIcons[k]
          return (
            <button key={k} className="option" aria-pressed={fmt === k} onClick={() => setFmt(k)}>
              <span className="option-icon">
                <Icon />
              </span>
              <span>
                <strong>{formats[k]}</strong>
                <small>{descriptions[k]}</small>
              </span>
              {fmt === k && <Check size={18} />}
            </button>
          )
        })}
      </div>
      {fmt === 'pdf' && ed.doc.pages.length > 1 && (
        <div className="page-range">
          <label>
            PDF pages
            <input
              type="text"
              value={range}
              maxLength={260}
              placeholder={'All pages (1–' + ed.doc.pages.length + ')'}
              aria-invalid={!indices}
              onChange={(e) => setRange(e.target.value)}
            />
          </label>
          <button className="link" onClick={() => setRange(range ? '' : String(ed.index + 1))}>
            {range ? 'All pages' : 'Current page'}
          </button>
          {!indices && (
            <small className="error">
              Enter page numbers or a range within the document, such as 1–2.
            </small>
          )}
        </div>
      )}
      {fmt === 'pdf' && (
        <div className="summary-option">
          <Toggle label="Include annotation summary" checked={summary} onChange={setSummary} />
          <small>Appends page numbers, labels and notes from visible marks.</small>
        </div>
      )}
      {fmt === 'avmark' && (
        <small>
          Editable files include hidden layers and original pixels beneath pixelation. Share a flattened
          image to omit those layers.
        </small>
      )}
      {fmt === 'csv' && (
        <small>
          Includes notes from visible annotations. Verify scale against your plan before ordering cable.
        </small>
      )}
      <div className="actions">
        <button
          className="link left"
          onClick={() => {
            ed.setDialog(null)
            void ed.copyImage()
          }}
        >
          <Clipboard size={16} />
          Copy image
        </button>
        <button
          className="primary"
          disabled={fmt === 'pdf' && !indices}
          onClick={() => void ed.saveAs(fmt, summary, indices ?? undefined)}
        >
          <Download size={17} />
          Export {fmt.toUpperCase()}
        </button>
      </div>
    </Modal>
  )
}

function RecentDialog({ ed }: { ed: Editor }) {
  const [items, setItems] = useState<Recent[]>([])
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  function refresh() {
    void recent().then(setItems, () => setError('Storage is unavailable in this browser.'))
  }
  useEffect(refresh, [])
  async function open(r: Recent) {
    try {
      const doc = await loadProject(r.id)
      if (!doc) throw new Error('Project is no longer available on this device.')
      await ed.open(doc, r.index)
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return (
    <Modal title="Saved projects" onClose={() => ed.setDialog(null)}>
      <p>
        Saved in this browser. Export an editable project to back it up or open it on another device.
      </p>
      <div className="recent-list">
        {items.map((r) => (
          <div key={r.id} className="recent">
            {pending === r.id ? (
              <>
                <span className="truncate">Delete “{r.name}”?</span>
                <button className="link" onClick={() => setPending(null)}>
                  Cancel
                </button>
                <button
                  className="link danger"
                  onClick={() => removeProject(r.id).then(refresh, (e) => setError(errorMessage(e)))}
                >
                  Delete
                </button>
              </>
            ) : (
              <>
                <button
                  className="option"
                  onClick={() => (r.id === ed.doc.id ? ed.setDialog(null) : void open(r))}
                >
                  <FolderOpen />
                  <span>
                    <strong className="truncate">{r.name}</strong>
                    <small>
                      {r.count} page{r.count === 1 ? '' : 's'} · {new Date(r.at).toLocaleDateString()}
                    </small>
                  </span>
                </button>
                {r.id === ed.doc.id ? (
                  <small>Current</small>
                ) : (
                  <IconButton
                    label="Delete project"
                    tip="left"
                    className="danger"
                    onClick={() => setPending(r.id)}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="secondary" onClick={() => ed.importFiles([])}>
          Import files
        </button>
        <button className="primary" onClick={() => ed.setDialog('blank')}>
          <Plus size={18} />
          New project
        </button>
      </div>
    </Modal>
  )
}

function ScaleDialog({ ed }: { ed: Editor }) {
  const { single: m, page } = ed
  const pixels = m ? length(m.points) : 0
  const [unit, setUnit] = useState<Unit>(page.scale?.unit || 'm')
  const [value, setValue] = useState(
    page.scale ? String(Number((pixels * page.scale.perPixel).toFixed(4))) : '',
  )
  const number = Number(value)
  const valid = pixels > 0 && number > 0 && Number.isFinite(number) && number / pixels < 100000
  return (
    <Modal title="Set page scale" onClose={() => ed.setDialog(null)}>
      <p>
        Enter the real length of the selected {m?.type === 'cable' ? 'route' : 'line'} (
        {Math.round(pixels)} px). This updates every measurement and cable on the page.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          ed.updatePage((p) => ({ ...p, scale: { unit, perPixel: number / pixels } }))
          ed.setDialog(null)
        }}
      >
        <div className="distance-fields">
          <input
            aria-label="Known distance"
            type="number"
            step="any"
            min={0}
            required
            placeholder="Known distance"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <SelectField
            label="Units"
            value={unit}
            options={['m', 'cm', 'mm', 'ft', 'in']}
            onChange={(v) => setUnit(v as Unit)}
          />
        </div>
        <p>Use a flat plan drawn to scale. Perspective in a photo can distort distances.</p>
        <div className="actions">
          {page.scale && (
            <button
              type="button"
              className="link left danger"
              onClick={() => {
                ed.updatePage((p) => ({ ...p, scale: undefined }))
                ed.setDialog(null)
              }}
            >
              Reset to pixels
            </button>
          )}
          <button type="submit" className="primary" disabled={!valid}>
            Set scale
          </button>
        </div>
      </form>
    </Modal>
  )
}

function SizeDialog({ ed }: { ed: Editor }) {
  const resize = ed.dialog === 'resize',
    rename = ed.dialog === 'rename'
  const page = ed.page
  const [title, setTitle] = useState(rename ? ed.doc.name : 'Untitled')
  const [width, setWidth] = useState(String(resize ? page.width : 1920))
  const [height, setHeight] = useState(String(resize ? page.height : 1080))
  const [lock, setLock] = useState(resize)
  const valid = validSize(Number(width), Number(height))
  function submit() {
    const w = Number(width),
      h = Number(height),
      name = title.trim()
    if (!name || (!rename && !valid)) return
    if (rename) ed.edit((s) => ({ ...s, doc: { ...s.doc, name } }))
    else if (resize) {
      const sx = w / page.width,
        sy = h / page.height
      ed.updatePage((p) => ({
        ...p,
        width: w,
        height: h,
        scale: p.scale && lock ? { ...p.scale, perPixel: p.scale.perPixel / sx } : undefined,
        marks: p.marks.map((m) => ({
          ...m,
          labelOffset: m.labelOffset ? { x: m.labelOffset.x * sx, y: m.labelOffset.y * sy } : undefined,
          coverage: m.coverage
            ? { ...m.coverage, reach: m.coverage.reach * Math.min(sx, sy) }
            : undefined,
          width: m.width * Math.min(sx, sy),
          size: m.size * Math.min(sx, sy),
          points: m.points.map((a) => ({ x: a.x * sx, y: a.y * sy })),
        })),
        pdfPoints: undefined,
      }))
      ed.select([])
    } else ed.open(newProject(name, [newPage(name, w, h)]))
    ed.setDialog(null)
  }
  return (
    <Modal
      title={rename ? 'Rename project' : resize ? 'Resize page' : 'New blank project'}
      onClose={() => ed.setDialog(null)}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {!resize && (
          <label>
            Project name
            <input
              autoFocus
              onFocus={(e) => e.target.select()}
              type="text"
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        {!rename && (
          <>
            <div className="dimensions">
              <label>
                Width (px)
                <input
                  type="number"
                  min={1}
                  max={16384}
                  value={width}
                  onChange={(e) => {
                    setWidth(e.target.value)
                    if (lock)
                      setHeight(String(Math.round((Number(e.target.value) * page.height) / page.width)))
                  }}
                />
              </label>
              <label>
                Height (px)
                <input
                  type="number"
                  min={1}
                  max={16384}
                  value={height}
                  onChange={(e) => {
                    setHeight(e.target.value)
                    if (lock)
                      setWidth(String(Math.round((Number(e.target.value) * page.width) / page.height)))
                  }}
                />
              </label>
            </div>
            {resize ? (
              <>
                <Toggle
                  label="Keep aspect ratio"
                  checked={lock}
                  onChange={(v) => {
                    setLock(v)
                    if (v) setHeight(String(Math.round((Number(width) * page.height) / page.width)))
                  }}
                />
                {!lock && page.scale && <small>Changing proportions will remove the page scale.</small>}
              </>
            ) : (
              <div className="segments">
                {[
                  [1920, 1080, '16∶9'],
                  [1600, 1200, '4∶3'],
                  [2480, 3508, 'A4'],
                  [3508, 2480, 'A4 landscape'],
                ].map(([w, h, s]) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => {
                      setWidth(String(w))
                      setHeight(String(h))
                    }}
                    aria-pressed={width === String(w) && height === String(h)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {!valid && (
              <p className="error">Choose dimensions from 1 to 16,384 px and up to 32 megapixels.</p>
            )}
          </>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={() => ed.setDialog(null)}>
            Cancel
          </button>
          <button disabled={(!rename && !valid) || !title.trim()} className="primary" type="submit">
            {rename ? 'Rename' : resize ? 'Resize' : 'Create project'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function PagesDialog({ ed }: { ed: Editor }) {
  function reorder(page: Page, dir: number) {
    ed.edit((s) => {
      const pages = s.doc.pages.slice(),
        i = pages.indexOf(page),
        current = pages[s.index]
      pages.splice(i, 1)
      pages.splice(i + dir, 0, page)
      return { doc: { ...s.doc, pages }, index: pages.indexOf(current) }
    })
  }
  return (
    <Modal title="Pages" onClose={() => ed.setDialog(null)}>
      <div className="recent-list">
        {ed.doc.pages.map((p, i) => (
          <div key={p.id} className="recent">
            <button
              className="option"
              onClick={() => {
                ed.goTo(i)
                ed.setDialog(null)
              }}
            >
              <span className="page-thumb">{p.src ? <img alt="" src={p.src} /> : i + 1}</span>
              <span>
                <strong>{p.name}</strong>
                <small>
                  Page {i + 1} · {p.marks.length} marks
                </small>
              </span>
              {i === ed.index && <Check color="var(--green)" />}
            </button>
            <IconButton label="Move page up" disabled={!i} onClick={() => reorder(p, -1)}>
              <ArrowUp />
            </IconButton>
            <IconButton
              label="Move page down"
              disabled={i === ed.doc.pages.length - 1}
              onClick={() => reorder(p, 1)}
            >
              <ArrowDown />
            </IconButton>
            <IconButton
              label="Delete page"
              tip="left"
              className="danger"
              disabled={ed.doc.pages.length === 1}
              onClick={() => {
                ed.goTo(i)
                ed.setDialog('removePage')
              }}
            >
              <Trash2 />
            </IconButton>
          </div>
        ))}
      </div>
      <div className="actions">
        <button
          className="secondary"
          disabled={ed.doc.pages.length >= limitPages}
          onClick={() =>
            ed.open(
              newProject('Blank', [newPage('Blank page', ed.page.width, ed.page.height)]),
              0,
              true,
            )
          }
        >
          Add blank
        </button>
        <button
          className="primary"
          disabled={ed.doc.pages.length >= limitPages}
          onClick={() => ed.importFiles([], true)}
        >
          <Plus />
          Add files
        </button>
      </div>
    </Modal>
  )
}

function Confirm({ ed }: { ed: Editor }) {
  const clear = ed.dialog === 'clear'
  return (
    <Modal title={clear ? 'Clear annotations?' : 'Delete page?'} onClose={() => ed.setDialog(null)}>
      <p>
        {clear
          ? 'This removes all unlocked marks on the current page.'
          : 'This removes page ' + (ed.index + 1) + ' and all its annotations.'}{' '}
        You can undo this change.
      </p>
      <div className="actions">
        <button className="secondary" onClick={() => ed.setDialog(null)}>
          Cancel
        </button>
        <button
          className="primary red"
          onClick={() => {
            if (clear) ed.changeMarks((marks) => marks.filter((m) => m.locked))
            else
              ed.edit((s) => ({
                doc: { ...s.doc, pages: s.doc.pages.filter((_, i) => i !== s.index) },
                index: Math.min(s.index, s.doc.pages.length - 2),
              }))
            ed.select([])
            ed.setDialog(null)
          }}
        >
          {clear ? 'Clear annotations' : 'Delete page'}
        </button>
      </div>
    </Modal>
  )
}
export function DocumentDialogs({
  ed,
  onInstall,
  installable,
  offline,
}: {
  ed: Editor
  onInstall: () => void
  installable: boolean
  offline: boolean
}) {
  if (ed.busy)
    return (
      <Modal title="Working" onClose={() => {}}>
        <div className="progress" role="status">
          <i className="spinner" />
          {ed.busy}
        </div>
      </Modal>
    )
  if (ed.pending)
    return (
      <Modal title="Local save failed" onClose={() => ed.setPending(null)}>
        <p>
          This browser couldn’t save “{ed.doc.name}”. Download an editable copy before switching
          projects to keep your changes.
        </p>
        <div className="actions">
          <button className="link left" onClick={() => ed.setPending(null)}>
            Stay here
          </button>
          <button
            className={'secondary' + (ed.unprotected ? ' danger' : '')}
            onClick={() => ed.switchTo(ed.pending!)}
          >
            {ed.unprotected ? 'Discard changes' : 'Continue'}
          </button>
          {ed.unprotected && (
            <button className="primary" onClick={() => void ed.saveAs('avmark')}>
              Save a copy
            </button>
          )}
        </div>
      </Modal>
    )
  switch (ed.dialog) {
    case 'import':
    case 'append':
      return <ImportDialog ed={ed} />
    case 'export':
      return <ExportDialog ed={ed} />
    case 'rename':
    case 'blank':
    case 'resize':
      return <SizeDialog ed={ed} />
    case 'recent':
      return <RecentDialog ed={ed} />
    case 'calibrate':
      return <ScaleDialog ed={ed} />
    case 'pages':
      return <PagesDialog ed={ed} />
    case 'clear':
    case 'removePage':
      return <Confirm ed={ed} />
    case 'install':
      return (
        <Modal title="Install AV Annotator" onClose={() => ed.setDialog(null)}>
          <p>Keep this editor on your device for site visits.</p>
          <ul className="steps">
            <li>
              <strong>Chrome or Edge</strong> · Choose Install in the address bar or browser menu.
            </li>
            <li>
              <strong>iPhone or iPad</strong> · Open in Safari, tap Share, then Add to Home Screen.
            </li>
            <li>
              <strong>Mac</strong> · In Safari, use File → Add to Dock.
            </li>
          </ul>
          <div className="offline-status">
            {offline
              ? 'The editor is cached on this browser for offline use.'
              : 'Connect to the hosted app and leave it open until offline setup finishes.'}
          </div>
          <p>
            Projects stay in the current browser profile. Export an editable file to move your work to a
            different device.
          </p>
          {installable && (
            <button className="primary wide" onClick={onInstall}>
              <Download />
              Install app
            </button>
          )}
        </Modal>
      )
    case 'help':
      return (
        <Modal title="Tools & shortcuts" onClose={() => ed.setDialog(null)} className="help-dialog">
          <p>
            Drag on a page to draw. Double-click a mark to edit it. Select a mark and drag its label to
            move just the label. Shift constrains angles or selects multiple marks. Pan with Space and
            drag, or pinch to zoom.
          </p>
          <p>
            For a cable, click each bend and press Enter to finish. Endpoints snap to AV symbols and
            follow them when moved. Double-click a segment to add a bend. To set scale, draw a known
            length with Measure and select the ruler on the mark.
          </p>
          <p>
            Choose PDF document when exporting to select pages or add a summary of visible marks and
            notes.
          </p>
          <p>
            Pixelation is a visual effect. Keep sensitive content out of shared projects. Only flattened
            exports omit the original layers.
          </p>
          <div className="shortcuts">
            {[
              ...Object.entries(shortcuts).map(([k, v]) => [names[v], k.toUpperCase()]),
              ['Undo', '⌘/Ctrl Z'],
              ['Redo', '⌘/Ctrl ⇧ Z'],
              ['Duplicate', '⌘/Ctrl D'],
              ['Fit page', '0'],
              ['Focus mode', 'F'],
              ['Search symbols', '/'],
              ['Open files', '⌘/Ctrl O'],
              ['Save project', '⌘/Ctrl S'],
              ['Cancel', 'Esc'],
              ['Help', '?'],
            ].map(([text, key]) => (
              <div className="row" key={key}>
                <span>{text}</span>
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
          <small>Evernote tool shortcuts with Ctrl + Alt also work.</small>
          <div className="actions">
            <button className="link" onClick={() => ed.setDialog('install')}>
              Install app
              <ChevronRight />
            </button>
          </div>
        </Modal>
      )
    default:
      return null
  }
}
