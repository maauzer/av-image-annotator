import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Copy,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  FilePlus2,
  FileStack,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Layers,
  PanelRightOpen,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import type { Snapshot } from './engine/history.ts'
import { shortcuts, uid } from './engine/model.ts'
import { useEditor, type Editor } from './useEditor.ts'
import { Panel } from './ui/Panel.tsx'
import { Palette, Toolbar } from './ui/Toolbar.tsx'
import { Stage } from './ui/Stage.tsx'
import { DocumentDialogs } from './ui/DocumentDialogs.tsx'
import { IconButton, Popover } from './ui/common.tsx'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
}

function Header({ ed }: { ed: Editor }) {
  const [menu, setMenu] = useState<'file' | 'more' | null>(null)
  const { doc, saved } = ed
  const run = (action: () => void) => {
    setMenu(null)
    action()
  }
  return (
    <header>
      <div className="brand">
        <img width="34" height="34" src="./mark.svg" alt="" />
        <span>AV Annotator</span>
      </div>
      <div className="divider brand-divider" />
      <div className="document-title">
        <button
          className="title-button"
          aria-label={'Project menu, ' + doc.name}
          title={doc.name}
          aria-expanded={menu === 'file'}
          onClick={() => setMenu(menu === 'file' ? null : 'file')}
        >
          <span className="truncate">{doc.name}</span>
          <ChevronDown size={16} />
        </button>
        {menu === 'file' && (
          <Popover className="menu file-menu" onDismiss={() => setMenu(null)}>
            <button onClick={() => run(() => ed.setDialog('rename'))}>
              <Pencil />
              Rename project
            </button>
            <button onClick={() => run(() => ed.setDialog('blank'))}>
              <FilePlus2 />
              New blank project
            </button>
            <button onClick={() => run(() => ed.setDialog('recent'))}>
              <FolderOpen />
              Saved projects
            </button>
            <button
              onClick={() =>
                run(() => ed.open({ ...doc, id: uid(), name: doc.name + ' copy' }, ed.index))
              }
            >
              <Copy />
              Duplicate project
            </button>
            <button onClick={() => run(() => void ed.saveAs('avmark'))}>
              <Save />
              Save editable file<kbd>Ctrl S</kbd>
            </button>
            <hr />
            <button onClick={() => run(() => ed.setDialog('pages'))}>
              <FileStack />
              Manage pages
            </button>
            <button onClick={() => run(() => ed.importFiles([], true))}>
              <Plus />
              Add pages
            </button>
            <hr />
            <button onClick={() => run(ed.freshDemo)}>
              <ImageIcon />
              Open sample project
            </button>
          </Popover>
        )}
      </div>
      <button
        className={'save-status ' + saved}
        onClick={() => (saved === 'error' ? void ed.saveAs('avmark') : ed.setDialog('recent'))}
        title={
          saved === 'error'
            ? 'Local saving unavailable. Download an editable copy.'
            : 'Projects are saved in this browser.'
        }
      >
        {saved === 'error' ? (
          <CircleAlert />
        ) : saved === 'saving' ? (
          <span className="spinner" />
        ) : (
          <CircleCheck />
        )}
        <span>{saved === 'error' ? 'Save a copy' : saved === 'saving' ? 'Saving…' : 'Saved'}</span>
      </button>
      <div className="spacer" />
      <div className="history">
        <IconButton label="Undo" shortcut="Ctrl Z" onClick={ed.undo} disabled={!ed.canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" shortcut="Ctrl Shift Z" onClick={ed.redo} disabled={!ed.canRedo}>
          <Redo2 />
        </IconButton>
      </div>
      <div className="divider actions-divider" />
      <div className="head-actions">
        <button className="secondary" aria-label="Import" onClick={() => ed.importFiles([])}>
          <Upload />
          <span>Import</span>
        </button>
        <button className="primary" aria-label="Export" onClick={() => ed.setDialog('export')}>
          <Download />
          <span>Export</span>
        </button>
        <div className="more-wrap">
          <IconButton
            label="More options"
            tip="left"
            aria-expanded={menu === 'more'}
            onClick={() => setMenu(menu === 'more' ? null : 'more')}
          >
            <Ellipsis size={22} />
          </IconButton>
          {menu === 'more' && (
            <Popover className="menu more-menu" onDismiss={() => setMenu(null)}>
              <button onClick={() => run(() => ed.setDialog('pages'))}>
                <FileStack />
                Manage pages
              </button>
              <button onClick={() => run(() => void ed.copyImage())}>
                <Copy />
                Copy image
              </button>
              <button onClick={() => run(() => void ed.transform())}>
                <RotateCw />
                Rotate page
              </button>
              <button onClick={() => run(() => ed.setCompare(!ed.compare))}>
                {ed.compare ? <Eye /> : <EyeOff />}
                {ed.compare ? 'Show annotations' : 'View original'}
              </button>
              <button onClick={() => run(() => ed.setPane('layers'))}>
                <Layers />
                Show layers
              </button>
              <button
                disabled={!ed.page.marks.some((m) => !m.locked)}
                onClick={() => run(() => ed.setDialog('clear'))}
              >
                <Trash2 />
                Clear annotations
              </button>
              <hr />
              <button onClick={() => run(() => ed.setDialog('help'))}>
                <Keyboard />
                Tools &amp; shortcuts<kbd>?</kbd>
              </button>
              <button onClick={() => run(() => ed.setDialog('install'))}>
                <Download />
                Install app
              </button>
            </Popover>
          )}
        </div>
      </div>
    </header>
  )
}

function useShortcuts(ed: Editor) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        ed.dialog ||
        ed.busy ||
        ed.inline ||
        ed.pending ||
        e.defaultPrevented ||
        e.isComposing ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      const k = e.key.toLowerCase(),
        mod = e.ctrlKey || e.metaKey
      const stop = () => e.preventDefault()
      if (k === 'escape') {
        if (ed.focus) ed.setFocus(false)
        else if (ed.compare) ed.setCompare(false)
        else if (ed.pane && window.innerWidth <= 930) ed.setPane(null)
        else ed.chooseTool('select')
        return
      }
      if (mod && !e.altKey) {
        if (k === 'z') {
          stop()
          if (e.shiftKey) ed.redo()
          else ed.undo()
        }
        if (k === 'y') {
          stop()
          ed.redo()
        }
        if (k === 's') {
          stop()
          void ed.saveAs('avmark')
        }
        if (k === 'o') {
          stop()
          ed.importFiles([])
        }
        if (k === 'a') {
          stop()
          ed.select(ed.page.marks.filter((m) => !m.locked && !m.hidden).map((m) => m.id))
        }
        if (k === 'd') {
          stop()
          ed.duplicate()
        }
        if ((k === 'c' || k === 'x') && ed.selected.length) {
          stop()
          ed.clipboard.current = ed.selected
          if (k === 'x') ed.remove()
          ed.toast(k === 'x' ? 'Cut annotations' : 'Copied annotations')
        }
        if (k === 'v' && ed.clipboard.current.length) {
          stop()
          ed.duplicate(ed.clipboard.current)
          ed.clipboard.current = []
        }
        return
      }
      if (e.altKey && !mod) return
      if (k in shortcuts) {
        stop()
        ed.chooseTool(shortcuts[k])
        return
      }
      if (k === '?') {
        stop()
        ed.setDialog('help')
      }
      if (k === '/') {
        stop()
        ed.setPane('library')
        requestAnimationFrame(() => document.getElementById('symbol-search')?.focus())
      }
      if (k === 'f') {
        stop()
        ed.setFocus(!ed.focus)
      }
      if (k === 'delete' || k === 'backspace') {
        stop()
        ed.remove()
      }
      const amount = e.shiftKey ? 10 : 1
      if (k.startsWith('arrow') && ed.selection.length) {
        stop()
        ed.move(
          {
            x: k === 'arrowleft' ? -amount : k === 'arrowright' ? amount : 0,
            y: k === 'arrowup' ? -amount : k === 'arrowdown' ? amount : 0,
          },
          'nudge' + ed.selection.join(),
        )
      }
      if (k === 'pageup' || k === 'pagedown') {
        stop()
        ed.goTo(ed.index + (k === 'pageup' ? -1 : 1))
      }
    }
    function paste(e: ClipboardEvent) {
      if (
        ed.dialog ||
        ed.inline ||
        ed.busy ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      const files = [...(e.clipboardData?.files ?? [])]
      if (files.length) {
        e.preventDefault()
        ed.importFiles(files)
      }
    }
    document.addEventListener('keydown', key)
    document.addEventListener('paste', paste)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('paste', paste)
    }
  })
}

export default function App({ start }: { start: Snapshot }) {
  const ed = useEditor(start)
  const [drag, setDrag] = useState(false)
  const [install, setInstall] = useState<InstallPrompt | null>(null)
  const [offline, setOffline] = useState(false)
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined)
  useShortcuts(ed)
  useEffect(() => {
    const onPrompt = (evt: Event) => {
      evt.preventDefault()
      setInstall(evt as InstallPrompt)
    }
    const installed = () => setInstall(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', installed)
    if ('serviceWorker' in navigator) void navigator.serviceWorker.ready.then(() => setOffline(true))
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', installed)
    }
  }, [])
  return (
    <div
      className={'app' + (ed.focus ? ' focus' : '')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          if (!ed.dialog && !ed.busy) {
            setDrag(true)
            clearTimeout(leave.current)
          }
        }
      }}
      onDragLeave={() => {
        leave.current = setTimeout(() => setDrag(false), 100)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (!ed.dialog && !ed.busy && e.dataTransfer.files.length)
          ed.importFiles([...e.dataTransfer.files])
      }}
    >
      {!ed.focus && <Header ed={ed} />}
      <main>
        <div className="workspace">
          <Stage ed={ed} />
          {ed.unprotected && (
            <button className="storage-warning" role="alert" onClick={() => void ed.saveAs('avmark')}>
              <CircleAlert size={18} />
              Local save failed. Download a copy
            </button>
          )}
          {!ed.focus && (
            <>
              <Toolbar ed={ed} />
              <Palette ed={ed} />
              {!ed.pane && (
                <button
                  className="library-button surface"
                  aria-label="Show AV library"
                  onClick={() => ed.setPane('library')}
                >
                  <PanelRightOpen size={18} />
                  <span>AV library</span>
                </button>
              )}
              {ed.doc.pages.length > 1 && (
                <div className="page-nav surface">
                  <IconButton
                    label="Previous page"
                    disabled={ed.index === 0}
                    onClick={() => ed.goTo(ed.index - 1)}
                  >
                    <ChevronLeft />
                  </IconButton>
                  <button aria-label="Manage pages" onClick={() => ed.setDialog('pages')}>
                    {ed.index + 1} / {ed.doc.pages.length}
                  </button>
                  <IconButton
                    label="Next page"
                    disabled={ed.index === ed.doc.pages.length - 1}
                    onClick={() => ed.goTo(ed.index + 1)}
                  >
                    <ChevronRight />
                  </IconButton>
                </div>
              )}
              <button
                className="help-button"
                title="Tools & shortcuts"
                aria-label="Help"
                onClick={() => ed.setDialog('help')}
              >
                <CircleHelp size={20} />
              </button>
            </>
          )}
          {ed.message && (
            <div className="toast" role="status">
              <Check size={17} />
              <span>{ed.message}</span>
              <button aria-label="Dismiss message" onClick={() => ed.toast('')}>
                <X size={15} />
              </button>
            </div>
          )}
        </div>
        {!ed.focus && ed.pane && <Panel ed={ed} />}
      </main>
      <DocumentDialogs
        ed={ed}
        onInstall={() => {
          void install?.prompt()
          setInstall(null)
          ed.setDialog(null)
        }}
        installable={!!install}
        offline={offline}
      />
      {drag && (
        <div className="file-overlay">
          <div>
            <Upload />
            Drop to import files
          </div>
        </div>
      )}
    </div>
  )
}
