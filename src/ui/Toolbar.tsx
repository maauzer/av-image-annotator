import { useState } from 'react'
import { Check, ChevronDown, Pipette, RotateCcw, RotateCw, Scaling } from 'lucide-react'
import {
  isBox,
  isInk,
  isPath,
  names,
  pageFactor,
  palette,
  shortcuts,
  stamps,
  type Tool,
} from '../engine/model.ts'
import { cables } from '../engine/symbols.ts'
import type { Editor } from '../useEditor.ts'
import { IconButton, Popover } from './common.tsx'
import { badgeIcons, ToolIcon } from './icons.tsx'

const shapeTools: Tool[] = ['rectangle', 'rounded', 'ellipse', 'line']
const tools: Tool[] = [
  'select',
  'pan',
  'arrow',
  'text',
  'rectangle',
  'pen',
  'highlight',
  'stamp',
  'cable',
  'measure',
  'pixelate',
  'eraser',
  'crop',
]
const menus: Tool[] = ['rectangle', 'stamp', 'cable', 'crop']
const groups: Tool[] = ['arrow', 'cable', 'pixelate']
const keyFor = (t: Tool) =>
  Object.keys(shortcuts)
    .find((k) => shortcuts[k] === t)
    ?.toUpperCase()
export function Toolbar({ ed }: { ed: Editor }) {
  const [menu, setMenu] = useState<Tool | null>(null)
  const [shape, setShape] = useState<Tool>('rectangle')
  const { tool, chooseTool } = ed
  const selectedShape = shapeTools.includes(tool) ? tool : shape
  function pick(t: Tool) {
    if (menus.includes(t)) setMenu(menu === t ? null : t)
    else {
      setMenu(null)
      chooseTool(t)
    }
  }
  return (
    <div className="tools-wrap">
      <div role="toolbar" aria-label="Drawing tools" className="tools surface">
        {tools.map((t) => {
          const isShape = t === 'rectangle'
          const actual = isShape ? selectedShape : t
          const title = isShape
            ? 'Shapes'
            : t === 'stamp'
              ? 'Stamps'
              : t === 'crop'
                ? 'Crop and rotate'
                : t === 'cable'
                  ? 'Cable routes'
                  : names[t]
          return (
            <div key={t} className={'tool-cell' + (groups.includes(t) ? ' group-start' : '')}>
              <IconButton
                label={title}
                aria-keyshortcuts={keyFor(actual)}
                shortcut={keyFor(actual)}
                active={menu === t || tool === actual}
                tip="right"
                aria-expanded={menus.includes(t) ? menu === t : undefined}
                onClick={() => pick(t)}
              >
                <ToolIcon tool={actual} size={t === 'arrow' ? 24 : 21} />
                {menus.includes(t) && <span className="corner" />}
              </IconButton>
            </div>
          )
        })}
      </div>
      {menu && (
        <Popover
          className={
            'flyout menu ' +
            (menu === 'crop' ? 'down' : menu === 'cable' || menu === 'stamp' ? 'middle' : 'up')
          }
          onDismiss={() => setMenu(null)}
        >
          {menu === 'rectangle' &&
            shapeTools.map((t) => (
              <button
                key={t}
                onClick={() => {
                  setShape(t)
                  chooseTool(t)
                  setMenu(null)
                }}
              >
                <ToolIcon tool={t} size={18} />
                {names[t]}
                <kbd>{keyFor(t)}</kbd>
              </button>
            ))}
          {menu === 'stamp' &&
            stamps.map((s, i) => {
              const Icon = badgeIcons[s]
              const color = [palette[4], palette[5], palette[1], palette[2], palette[6], palette[0]][i]
              return (
                <button
                  key={s}
                  onClick={() => {
                    chooseTool('stamp', { badge: s, color })
                    setMenu(null)
                  }}
                >
                  <span className="stamp" style={{ background: color }}>
                    <Icon size={16} strokeWidth={2.6} />
                  </span>
                  {s}
                </button>
              )
            })}
          {menu === 'cable' && (
            <>
              <div className="menu-caption">Cable type</div>
              {cables.map(([name, color]) => (
                <button
                  key={name}
                  onClick={() => {
                    chooseTool('cable', { cable: name, color })
                    setMenu(null)
                  }}
                >
                  <span className="cable-dot" style={{ background: color }} />
                  {name}
                  {name === ed.brush.cable && <Check className="right" size={15} />}
                </button>
              ))}
            </>
          )}
          {menu === 'crop' && (
            <>
              <button
                onClick={() => {
                  chooseTool('crop')
                  setMenu(null)
                }}
              >
                <ToolIcon tool="crop" size={18} />
                Crop<kbd>K</kbd>
              </button>
              <button
                onClick={() => {
                  void ed.transform()
                  setMenu(null)
                }}
              >
                <RotateCw />
                Rotate 90°
              </button>
              <button
                onClick={() => {
                  void ed.transform(undefined, false)
                  setMenu(null)
                }}
              >
                <RotateCcw />
                Rotate left 90°
              </button>
              <button
                onClick={() => {
                  ed.setDialog('resize')
                  setMenu(null)
                }}
              >
                <Scaling />
                Resize page
              </button>
            </>
          )}
        </Popover>
      )}
    </div>
  )
}

export function Palette({ ed }: { ed: Editor }) {
  const { single, selected, page, tool, brush } = ed
  const [widthOpen, setWidthOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('av:colors') || '[]')
    } catch {
      return []
    }
  })
  const color = single?.color || brush.color
  const factor = pageFactor(page)
  const type = single?.type || tool
  const sizing = type === 'text' || type === 'stamp' || type === 'symbol'
  const scale = sizing
    ? type === 'text'
      ? 1
      : type === 'stamp'
        ? 2
        : 1.6
    : type === 'highlight'
      ? 4
      : type === 'pixelate'
        ? 2
        : 1
  const raw = single
    ? (sizing ? single.size : single.width) / factor / scale
    : sizing
      ? brush.size
      : brush.width
  const sizes = sizing ? [20, 28, 40, 52, 68, 88] : [2, 4, 7, 10, 14, 20]
  const setColor = (next: string, remember = false) => {
    if (selected.length) ed.patch({ color: next }, undefined, 'color:' + ed.selection.join())
    else ed.patchBrush({ color: next })
    if (remember && !palette.includes(next)) {
      const fresh = [next, ...recent.filter((c) => c !== next)].slice(0, 8)
      setRecent(fresh)
      try {
        localStorage.setItem('av:colors', JSON.stringify(fresh))
      } catch {
        /* private mode */
      }
    }
  }
  const setSize = (n: number) => {
    const property = sizing ? 'size' : 'width'
    if (selected.length) {
      ed.changeMarks(
        (marks) =>
          marks.map((m) => {
            if (!ed.selection.includes(m.id) || m.locked) return m
            if (m.type === 'text' || m.type === 'symbol' || m.type === 'stamp')
              return { ...m, size: n * factor * (sizing ? scale : 5) }
            return {
              ...m,
              width: n * factor * (m.type === 'highlight' ? 4 : m.type === 'pixelate' ? 2 : 1),
            }
          }),
        'size:' + ed.selection.join(),
      )
    } else ed.patchBrush({ [property]: n })
  }
  const canDash = isPath(type) || (isBox(type) && type !== 'pixelate' && type !== 'crop')
  const dash = single ? single.dash : brush.dash
  const noColor = type === 'pixelate' || tool === 'eraser' || tool === 'crop'
  const EyeDropperCtor = (
    window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }
  ).EyeDropper
  return (
    <div className="palette surface" role="toolbar" aria-label="Annotation style">
      <button
        className="width-trigger"
        aria-label={sizing ? 'Size' : 'Stroke width'}
        aria-expanded={widthOpen}
        onClick={() => setWidthOpen(!widthOpen)}
      >
        {sizing ? (
          <span>{Math.round(raw * factor * scale)} px</span>
        ) : (
          <i style={{ height: Math.min(14, Math.max(2, raw * 0.85)) }} />
        )}
        <ChevronDown size={14} />
      </button>
      {widthOpen && (
        <Popover className="width-box" onDismiss={() => setWidthOpen(false)}>
          <div className="row">
            <strong>{sizing ? 'Size' : type === 'pixelate' ? 'Block size' : 'Stroke width'}</strong>
            <span>{Math.round(raw * factor * scale)} px</span>
          </div>
          <input
            type="range"
            min={sizing ? 10 : 1}
            max={sizing ? 125 : 36}
            value={raw}
            aria-label="Change size"
            onChange={(e) => setSize(Number(e.target.value))}
          />
          <div className="swatch-list">
            {sizes.map((n) => (
              <button
                className="icon-button"
                aria-label={String(n)}
                key={n}
                aria-pressed={Math.round(raw) === n}
                onClick={() => {
                  setSize(n)
                  setWidthOpen(false)
                }}
              >
                <b style={{ width: sizing ? n / 4 : n, height: sizing ? n / 4 : n }} />
              </button>
            ))}
          </div>
          {canDash && (
            <div className="segments">
              <button
                aria-pressed={!dash}
                onClick={() =>
                  selected.length ? ed.patch({ dash: false }) : ed.patchBrush({ dash: false })
                }
              >
                Solid
              </button>
              <button
                aria-pressed={!!dash}
                onClick={() =>
                  selected.length ? ed.patch({ dash: true }) : ed.patchBrush({ dash: true })
                }
              >
                Dashed
              </button>
            </div>
          )}
          {isInk(type) && <small>Drag on the page to draw.</small>}
        </Popover>
      )}
      <div className="divider" />
      {palette.map((c, i) => (
        <button
          key={c}
          disabled={noColor}
          type="button"
          aria-label={
            ['Pink', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Black', 'White'][i]
          }
          aria-pressed={c === color}
          className="swatch"
          style={{ '--swatch': c } as React.CSSProperties}
          onClick={() => setColor(c)}
        >
          <span />
        </button>
      ))}
      <button
        type="button"
        aria-label="Custom color"
        aria-expanded={custom}
        aria-pressed={!palette.includes(color)}
        className="swatch rainbow"
        disabled={noColor}
        onClick={() => setCustom(!custom)}
        style={{ '--swatch': color } as React.CSSProperties}
      >
        <span />
      </button>
      {custom && (
        <Popover className="color-box" onDismiss={() => setCustom(false)}>
          <div className="row">
            <strong>Custom color</strong>
            {EyeDropperCtor && (
              <IconButton
                label="Eyedropper"
                tip="top"
                onClick={() =>
                  new EyeDropperCtor()
                    .open()
                    .then((c) => setColor(c.sRGBHex, true))
                    .catch(() => {})
                }
              >
                <Pipette size={17} />
              </IconButton>
            )}
          </div>
          <div className="color-choice">
            <input
              aria-label="Choose a color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              onBlur={(e) => setColor(e.target.value, true)}
            />
            <input
              aria-label="Hex color"
              key={color}
              maxLength={7}
              defaultValue={color}
              onBlur={(e) => {
                if (/^#?[0-9a-f]{6}$/i.test(e.target.value))
                  setColor('#' + e.target.value.replace('#', '').toLowerCase(), true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            <IconButton
              label="Use color"
              onClick={() => {
                setColor(color, true)
                setCustom(false)
              }}
            >
              <Check />
            </IconButton>
          </div>
          {!!recent.length && (
            <div className="swatch-list">
              {recent.map((c) => (
                <button
                  key={c}
                  style={{ '--swatch': c } as React.CSSProperties}
                  aria-label={c}
                  className="swatch"
                  onClick={() => {
                    setColor(c)
                    setCustom(false)
                  }}
                >
                  <span />
                </button>
              ))}
            </div>
          )}
        </Popover>
      )}
    </div>
  )
}
