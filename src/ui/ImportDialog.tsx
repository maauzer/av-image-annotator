import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  FileImage,
  FileText,
  Files,
  FolderOpen,
  LockKeyhole,
  Plus,
  Upload,
  LayoutTemplate,
} from 'lucide-react'
import { stagePlan } from '../engine/stagePlan.ts'
import { accept, openAssets, readFiles } from '../files/import.ts'
import { asURL, type Asset, type ImportList } from '../files/enex.ts'
import { limitPages } from '../files/project.ts'
import { errorMessage, type Editor } from '../useEditor.ts'
import { Modal, Toggle } from './common.tsx'

interface Password {
  name: string
  incorrect: boolean
  send: (v: string | null) => void
}
export function ImportDialog({ ed }: { ed: Editor }) {
  const [list, setList] = useState<ImportList | null>(null)
  const [chosen, setChosen] = useState<number[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [evernote, setEvernote] = useState(false)
  const [drag, setDrag] = useState(false)
  const [password, setPassword] = useState<Password | null>(null)
  const [input, setInput] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const started = useRef(false)
  const append = ed.dialog === 'append'
  const remaining = limitPages - (append ? ed.doc.pages.length : 0)
  const askPassword = (name: string, incorrect: boolean) =>
    new Promise<string | null>((send) => setPassword({ name, incorrect, send }))
  function close() {
    if (password) {
      password.send(null)
      setPassword(null)
    }
    if (!busy) ed.setDialog(null)
  }
  async function open(assets: Asset[]) {
    setError('')
    setBusy('Opening…')
    try {
      const project = await openAssets(assets, remaining, askPassword, setBusy)
      const opened = await ed.open(project, 0, append)
      if (opened && assets.some((a) => a.note))
        ed.toast(
          'Imported ' +
            project.pages.length +
            ' page' +
            (project.pages.length === 1 ? '' : 's') +
            ' from Evernote',
        )
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(errorMessage(e))
    } finally {
      setBusy('')
    }
  }
  async function read(files: File[]) {
    if (!files.length || busy) return
    setBusy('Reading files…')
    setError('')
    try {
      const result = await readFiles(files)
      if ('pages' in result) await ed.open(result, 0, append)
      else if (
        result.assets.length > 1 ||
        result.assets.some((a) => a.note || a.preview) ||
        result.skipped
      ) {
        setList(result)
        setChosen(result.assets.length <= 10 ? result.assets.map((_, i) => i) : [0])
      } else await open(result.assets)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy('')
    }
  }
  useEffect(() => {
    if (!started.current && ed.files.length) {
      started.current = true
      void read(ed.files)
    }
  }, [])
  const back = () => {
    setList(null)
    setEvernote(false)
    setError('')
  }
  const anyEnex = list?.assets.some((a) => a.note)
  return (
    <Modal
      title={
        password
          ? 'Password required'
          : list
            ? anyEnex
              ? 'Evernote attachments'
              : 'Select pages'
            : evernote
              ? 'Import from Evernote'
              : append
                ? 'Add pages'
                : 'Import'
      }
      onClose={close}
      className="import-dialog"
    >
      {password ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            password.send(input)
            setInput('')
            setPassword(null)
          }}
        >
          <p>Enter the password to open {password.name}. Any copies you export will be unprotected.</p>
          <label>
            Password
            <input autoFocus type="password" value={input} onChange={(e) => setInput(e.target.value)} />
          </label>
          {password.incorrect && (
            <p role="alert" className="error">
              That password did not work.
            </p>
          )}
          <div className="actions">
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button className="primary" type="submit">
              Open PDF
            </button>
          </div>
        </form>
      ) : busy ? (
        <div className="progress" role="status">
          <i className="spinner" />
          {busy}
        </div>
      ) : list ? (
        <>
          <p>
            {anyEnex
              ? 'Choose images and PDFs to open as pages. Existing Evernote marks stay part of the background.'
              : 'Choose files to open as pages, in the order shown.'}
          </p>
          <div className="row select-all">
            <Toggle
              label="Select all"
              checked={chosen.length === list.assets.length}
              onChange={(v) => setChosen(v ? list.assets.map((_, i) => i) : [])}
            />
            <span>{chosen.length} selected</span>
          </div>
          <div className="attachments">
            {list.assets.map((a, i) => (
              <label key={i} className="attachment">
                <input
                  type="checkbox"
                  checked={chosen.includes(i)}
                  onChange={(e) =>
                    setChosen(e.target.checked ? [...chosen, i] : chosen.filter((v) => v !== i))
                  }
                />
                <span className="thumb">
                  {a.mime === 'application/pdf' ? (
                    <FileText />
                  ) : a.mime === 'image/svg+xml' ? (
                    <FileImage />
                  ) : (
                    <img loading="lazy" src={asURL(a)} alt="" />
                  )}
                </span>
                <span>
                  <strong>{a.name}</strong>
                  <small>
                    {[a.note, a.preview ? 'Preview' : null, a.mime.split('/')[1].toUpperCase()]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
              </label>
            ))}
          </div>
          {!!list.skipped && (
            <small>
              Skipped {list.skipped} unsupported attachment{list.skipped === 1 ? '' : 's'}.
            </small>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="link left" onClick={back}>
              <ArrowLeft size={16} />
              Back
            </button>
            <button
              className="primary"
              disabled={!chosen.length}
              onClick={() => void open(list.assets.filter((_, i) => chosen.includes(i)))}
            >
              Import selected
            </button>
          </div>
        </>
      ) : (
        <>
          {evernote && (
            <ol className="steps">
              <li>In Evernote for desktop, select the notes that contain your diagrams.</li>
              <li>
                Right-click and choose <strong>Export</strong>. Save as <strong>ENEX</strong>.
              </li>
              <li>Choose the file below, then select the images or PDFs you want to annotate.</li>
            </ol>
          )}
          <button
            className={'drop-zone' + (drag ? ' dragging' : '')}
            onClick={() => file.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDrag(false)
              void read([...e.dataTransfer.files])
            }}
          >
            <Upload size={27} />
            <strong>
              {evernote ? 'Drop an ENEX file here' : 'Drop files here or click to browse'}
            </strong>
            <span>
              {evernote
                ? 'Choose an Evernote export (.enex)'
                : 'Images, PDF, Evernote (.enex) or .avmark'}
            </span>
          </button>
          <input
            type="file"
            aria-label="Choose files"
            ref={file}
            multiple
            accept={evernote ? '.enex' : accept}
            hidden
            onChange={(e) => {
              void read([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {evernote ? (
            <>
              <p>
                Existing marks are imported as part of the image. For old sketches without a preview,
                save a PNG in Evernote first.
              </p>
              <button className="link" onClick={back}>
                <ArrowLeft />
                All import options
              </button>
            </>
          ) : (
            <>
              <button className="option" onClick={() => setEvernote(true)}>
                <span className="option-icon green">
                  <Files />
                </span>
                <span>
                  <strong>Import from Evernote</strong>
                  <small>Choose diagrams from an ENEX export</small>
                </span>
                <ChevronRight />
              </button>
              {!append && (
                <>
                  <button className="option" onClick={() => ed.setDialog('recent')}>
                    <span className="option-icon">
                      <FolderOpen />
                    </span>
                    <span>
                      <strong>Open a saved project</strong>
                      <small>Continue working on this device</small>
                    </span>
                    <ChevronRight />
                  </button>
                  <button className="option" onClick={() => ed.open(stagePlan())}>
                    <span className="option-icon">
                      <LayoutTemplate />
                    </span>
                    <span>
                      <strong>Use the stage plan template</strong>
                      <small>Try connected cables and coverage on a scaled plan</small>
                    </span>
                    <ChevronRight />
                  </button>
                  <button className="option" onClick={() => ed.setDialog('blank')}>
                    <span className="option-icon">
                      <Plus />
                    </span>
                    <span>
                      <strong>Start with a blank page</strong>
                    </span>
                    <ChevronRight />
                  </button>
                </>
              )}
              <div className="privacy">
                <LockKeyhole size={14} />
                Files are processed in this browser.
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  )
}
