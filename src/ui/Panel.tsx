import { useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Grid2X2,
  Layers,
  LockKeyhole,
  MousePointerClick,
  PanelRightClose,
  RotateCw,
  Ruler,
  Search,
  SlidersHorizontal,
  Strikethrough,
  Trash2,
  Underline,
  UnlockKeyhole,
  X,
} from 'lucide-react'
import { formatDistance } from '../engine/geometry.ts'
import { equipmentName, portNames } from '../engine/connections.ts'
import { isBox, isPath, markName, names, stamps, type Badge, type Mark } from '../engine/model.ts'
import { cables, groups, symbols, type SymbolId } from '../engine/symbols.ts'
import type { Editor } from '../useEditor.ts'
import { IconButton, NumberField, SelectField, SymbolIcon, Toggle } from './common.tsx'
import { ToolIcon } from './icons.tsx'

function Library({ ed }: { ed: Editor }) {
  const [query, setQuery] = useState('')
  const [folded, setFolded] = useState<string[]>([])
  const q = query.toLowerCase().trim()
  const matching = symbols.filter((s) => (s.group + ' ' + s.name).toLowerCase().includes(q))
  function choose(id: SymbolId) {
    if (ed.tool === 'symbol' && ed.brush.symbol === id) ed.chooseTool('select')
    else ed.chooseTool('symbol', { symbol: id })
  }
  return (
    <>
      <div className="search-wrap">
        <div className="search">
          <Search size={17} />
          <input
            aria-label="Search symbols"
            id="symbol-search"
            value={query}
            placeholder="Search symbols"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setQuery('')
                e.currentTarget.blur()
              } else if (e.key === 'Enter' && matching.length) {
                choose(matching[0].id)
                e.currentTarget.blur()
              }
            }}
          />
          {query ? (
            <button aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={15} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      </div>
      <div className="panel-scroll">
        {!matching.length && (
          <div className="empty">
            <Search />
            <strong>No symbols found</strong>
            <button className="link" onClick={() => setQuery('')}>
              Clear search
            </button>
          </div>
        )}
        {groups.map((group) => {
          const items = matching.filter((i) => i.group === group)
          if (!items.length) return null
          const closed = folded.includes(group) && !query
          return (
            <section className="symbol-group" key={group}>
              <button
                className="group-heading"
                aria-expanded={!closed}
                onClick={() =>
                  setFolded(closed ? folded.filter((v) => v !== group) : [...folded, group])
                }
              >
                {group}
                {closed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
              </button>
              {!closed && (
                <div className="symbol-grid">
                  {items.map((item) => (
                    <button
                      type="button"
                      className="symbol"
                      key={item.id}
                      draggable
                      aria-pressed={ed.tool === 'symbol' && ed.brush.symbol === item.id}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'copy'
                        e.dataTransfer.setData('application/x-av-symbol', item.id)
                      }}
                      onClick={() => choose(item.id)}
                    >
                      <SymbolIcon id={item.id} size={25} />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
      <div className="panel-footer">
        <MousePointerClick size={16} />
        {ed.tool === 'symbol'
          ? 'Click the page to place a symbol'
          : 'Click or drag a symbol to place it'}
      </div>
    </>
  )
}

function LayersPanel({ ed }: { ed: Editor }) {
  const { page, selection } = ed
  return (
    <>
      <div className="layers-head">
        <strong>
          {page.marks.length} annotation{page.marks.length === 1 ? '' : 's'}
        </strong>
        <button
          className="link"
          disabled={!page.marks.length}
          onClick={() => ed.select(page.marks.filter((m) => !m.locked && !m.hidden).map((m) => m.id))}
        >
          Select all
        </button>
      </div>
      <div className="panel-scroll layer-items">
        {page.marks
          .slice()
          .reverse()
          .map((m) => (
            <div className={'layer-row' + (selection.includes(m.id) ? ' selected' : '')} key={m.id}>
              <button
                className="layer-info"
                title={markName(m)}
                onClick={(e) => {
                  ed.setCompare(false)
                  if (e.shiftKey)
                    ed.select(
                      selection.includes(m.id)
                        ? selection.filter((id) => id !== m.id)
                        : [...selection, m.id],
                    )
                  else ed.select(selection.length === 1 && selection[0] === m.id ? [] : [m.id])
                }}
                onDoubleClick={() => ed.inspect(m)}
              >
                <span
                  className="layer-icon"
                  style={{ color: m.color === '#ffffff' ? '#747982' : m.color }}
                >
                  {m.symbol ? (
                    <SymbolIcon id={m.symbol} size={19} />
                  ) : (
                    <ToolIcon tool={m.type} size={18} />
                  )}
                </span>
                <span className="truncate">{markName(m)}</span>
              </button>
              <IconButton
                label={m.locked ? 'Unlock' : 'Lock'}
                tip="left"
                className={'layer-lock' + (m.locked ? ' is-locked' : '')}
                onClick={() => ed.patch({ locked: !m.locked }, [m.id], undefined, true)}
              >
                {m.locked ? <LockKeyhole /> : <UnlockKeyhole />}
              </IconButton>
              <IconButton
                label={m.hidden ? 'Show' : 'Hide'}
                tip="left"
                onClick={() => ed.patch({ hidden: !m.hidden }, [m.id], undefined, true)}
              >
                {m.hidden ? <EyeOff /> : <Eye />}
              </IconButton>
              <IconButton label="Layer properties" tip="left" onClick={() => ed.inspect(m)}>
                <SlidersHorizontal />
              </IconButton>
            </div>
          ))}
        {!page.marks.length && (
          <div className="empty">
            <Layers />
            <strong>No annotations yet</strong>
            <span>Draw on the page or place an AV symbol to add a layer.</span>
          </div>
        )}
      </div>
      <div className="panel-footer">
        <button
          className="link danger"
          disabled={!page.marks.some((m) => !m.locked)}
          onClick={() => ed.setDialog('clear')}
        >
          Clear annotations
        </button>
      </div>
    </>
  )
}
function Inspector({ ed, m }: { ed: Editor; m: Mark }) {
  const { page } = ed,
    t = m.type
  const i = page.marks.indexOf(m)
  const isGraphic = t === 'text' || t === 'stamp' || t === 'symbol'
  const isRoute = t === 'cable' || t === 'measure'
  const canLabel = !['pixelate', 'pen', 'highlight'].includes(t)
  const patch = (p: Partial<Mark>) => ed.patch(p, [m.id], m.id + Object.keys(p)[0])
  const distance = formatDistance(m.points, page.scale)
  const equipment = page.marks.filter((item) => item.type === 'symbol' && !item.hidden)
  const directional = [
    'speaker',
    'array',
    'sub',
    'monitor',
    'camera',
    'projector',
    'moving',
    'par',
    'spot',
    'mic',
  ].includes(m.symbol || '')
  const reachFactor = page.scale?.perPixel ?? 1
  return (
    <>
      <div className="inspector-head">
        <IconButton label="Back to layers" onClick={() => ed.setPane('layers')}>
          <ChevronLeft />
        </IconButton>
        <h2>{names[t]}</h2>
        <IconButton label="Close properties" tip="left" onClick={() => ed.setPane('library')}>
          <X />
        </IconButton>
      </div>
      <div className="panel-scroll inspector">
        {m.locked && (
          <button
            className="secondary wide"
            onClick={() => ed.patch({ locked: false }, [m.id], undefined, true)}
          >
            <UnlockKeyhole />
            Unlock layer to edit
          </button>
        )}
        <fieldset disabled={m.locked}>
          {t === 'stamp' && (
            <label>
              Stamp
              <SelectField
                value={m.badge || 'Approved'}
                options={stamps}
                label="Stamp type"
                onChange={(s) =>
                  patch({ badge: s as Badge, number: s === 'Number' ? m.number || 1 : undefined })
                }
              />
            </label>
          )}
          {t === 'stamp' && m.badge === 'Number' && (
            <div className="row">
              Number
              <NumberField
                value={m.number || 1}
                min={1}
                max={99999}
                unit=""
                label="Stamp number"
                onChange={(n) => patch({ number: Math.round(n) })}
              />
            </div>
          )}
          {t === 'cable' && (
            <label>
              Cable type
              <SelectField
                value={m.cable || 'XLR'}
                options={cables.map((c) => c[0])}
                label="Cable type"
                onChange={(c) =>
                  patch({ cable: c, color: cables.find((v) => v[0] === c)?.[1] || m.color })
                }
              />
            </label>
          )}
          {t === 'symbol' && (
            <label>
              Equipment
              <SelectField
                value={symbols.find((s) => s.id === m.symbol)!.name}
                options={symbols.map((s) => s.name)}
                label="Equipment type"
                onChange={(value) => {
                  const item = symbols.find((s) => s.name === value)!
                  patch({
                    symbol: item.id,
                    coverage: undefined,
                    text: m.text === symbols.find((s) => s.id === m.symbol)?.name ? value : m.text,
                  })
                }}
              />
            </label>
          )}
          {canLabel && (
            <label>
              {t === 'text' ? 'Text' : 'Label'}
              {t === 'text' ? (
                <textarea
                  value={m.text}
                  maxLength={4096}
                  rows={3}
                  onChange={(e) => patch({ text: e.target.value })}
                />
              ) : (
                <input
                  type="text"
                  placeholder="Add a label"
                  value={m.text}
                  maxLength={t === 'stamp' ? 16 : 120}
                  onChange={(e) => patch({ text: e.target.value })}
                />
              )}
            </label>
          )}
          {m.labelOffset && (
            <button className="link" onClick={() => patch({ labelOffset: undefined })}>
              Reset label position
            </button>
          )}
          {t === 'text' && (
            <div className="format-options">
              <IconButton
                label="Bold"
                active={m.fontStyle !== 'normal'}
                onClick={() => patch({ fontStyle: m.fontStyle === 'normal' ? 'bold' : 'normal' })}
              >
                <Bold />
              </IconButton>
              <IconButton
                label="Underline"
                active={!!m.underline}
                onClick={() => patch({ underline: !m.underline })}
              >
                <Underline />
              </IconButton>
              <IconButton
                label="Strikethrough"
                active={!!m.strike}
                onClick={() => patch({ strike: !m.strike })}
              >
                <Strikethrough />
              </IconButton>
              <div className="divider" />
              {(['left', 'center', 'right'] as const).map((value, index) => {
                const Icon = [AlignLeft, AlignCenter, AlignRight][index]
                return (
                  <IconButton
                    key={value}
                    active={(m.align ?? 'left') === value}
                    label={'Align ' + value}
                    onClick={() => patch({ align: value })}
                  >
                    <Icon />
                  </IconButton>
                )
              })}
            </div>
          )}
          {t !== 'pixelate' && (
            <label className="row">
              Color
              <input type="color" value={m.color} onChange={(e) => patch({ color: e.target.value })} />
            </label>
          )}
          {!isGraphic && (
            <div className="row">
              {t === 'pixelate' ? 'Block size' : 'Stroke width'}
              <NumberField
                label="Stroke in pixels"
                value={Number(m.width.toFixed(1))}
                min={0.1}
                max={1024}
                onChange={(width) => patch({ width })}
              />
            </div>
          )}
          {canLabel && (
            <div className="row">
              {isGraphic ? 'Size' : 'Label size'}
              <NumberField
                label="Annotation size"
                value={Number(m.size.toFixed(1))}
                min={1}
                max={3000}
                onChange={(size) => patch({ size })}
              />
            </div>
          )}
          {t === 'arrow' && (
            <div className="segments">
              {(['bold', 'thin', 'double'] as const).map((a) => (
                <button
                  key={a}
                  aria-pressed={(m.arrowStyle || 'bold') === a}
                  onClick={() => patch({ arrowStyle: a, dash: a === 'bold' ? false : m.dash })}
                >
                  {a[0].toUpperCase() + a.slice(1)}
                </button>
              ))}
            </div>
          )}
          {(t === 'text' || t === 'arrow' || t === 'symbol') && (
            <Toggle label="Outline" checked={!!m.outline} onChange={(outline) => patch({ outline })} />
          )}
          {(isBox(t) || isPath(t)) && t !== 'pixelate' && (
            <Toggle label="Dashed line" checked={!!m.dash} onChange={(dash) => patch({ dash })} />
          )}
          {isBox(t) && t !== 'pixelate' && (
            <Toggle label="Fill shape" checked={!!m.filled} onChange={(filled) => patch({ filled })} />
          )}
          {t === 'stamp' && (
            <Toggle
              label="Pointer"
              checked={m.pointer != null}
              onChange={(v) => patch({ pointer: v ? 180 : undefined })}
            />
          )}
          {t === 'symbol' && (
            <div className="row">
              Rotation
              <button
                className="secondary small"
                onClick={() => patch({ angle: ((m.angle ?? 0) + 90) % 360 })}
              >
                <RotateCw />
                {m.angle || 0}°
              </button>
            </div>
          )}
          {t === 'symbol' && directional && (
            <Toggle
              label="Show coverage"
              checked={!!m.coverage}
              onChange={(v) =>
                patch({
                  coverage: v
                    ? { angle: 70, reach: Math.min(page.width, page.height) * 0.24 }
                    : undefined,
                })
              }
            />
          )}
          {m.coverage && (
            <div className="coverage-settings">
              <label>
                <span className="row">
                  Direction <span>{m.angle ?? 0}°</span>
                </span>
                <input
                  aria-label="Direction"
                  type="range"
                  min={0}
                  max={359}
                  value={m.angle ?? 0}
                  onChange={(e) => patch({ angle: Number(e.target.value) })}
                />
              </label>
              <div className="row">
                Spread
                <NumberField
                  label="Spread"
                  value={m.coverage.angle}
                  min={1}
                  max={360}
                  unit="°"
                  onChange={(angle) => patch({ coverage: { ...m.coverage!, angle } })}
                />
              </div>
              <div className="row">
                Reach
                <NumberField
                  label="Reach"
                  value={Number((m.coverage.reach * reachFactor).toFixed(2))}
                  min={0.001}
                  max={100000 * reachFactor}
                  unit={page.scale?.unit ?? 'px'}
                  onChange={(value) =>
                    patch({ coverage: { ...m.coverage!, reach: value / reachFactor } })
                  }
                />
              </div>
              <small>Indicative coverage on a plan. Check actual angles and range on site.</small>
            </div>
          )}
          {t === 'cable' &&
            equipment.length > 0 &&
            portNames.map((port, index) => (
              <label key={port}>
                {index ? 'To' : 'From'}
                <span className="select-field">
                  <select
                    value={m[port] || ''}
                    onChange={(e) => patch({ [port]: e.target.value || undefined })}
                  >
                    <option value="">Free endpoint</option>
                    {equipment.map((item, i) => (
                      <option key={item.id} value={item.id}>
                        {i + 1}. {equipmentName(item)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} />
                </span>
              </label>
            ))}
          {isRoute && (
            <div className="distance">
              <div className="row">
                <strong>{distance}</strong>
                <button className="link" onClick={() => ed.setDialog('calibrate')}>
                  <Ruler size={16} />
                  Set scale
                </button>
              </div>
              <small>
                {page.scale
                  ? 'Scaled length on this page.'
                  : 'Set a known distance to measure in real units.'}
              </small>
            </div>
          )}
          {(t === 'symbol' || t === 'cable') && (
            <label>
              ID / Channel
              <input
                type="text"
                placeholder={t === 'symbol' ? 'e.g. CH 12' : 'e.g. Stage → FOH'}
                maxLength={96}
                value={m.ref || ''}
                onChange={(e) => patch({ ref: e.target.value })}
              />
            </label>
          )}
          <label>
            Notes
            <textarea
              rows={3}
              placeholder="Add details for the AV schedule"
              value={m.notes || ''}
              maxLength={2048}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
          {t === 'cable' && (
            <small>Double-click a line to add a bend, or double-click a bend to remove it.</small>
          )}
        </fieldset>
      </div>
      <div className="panel-footer layer-controls">
        <IconButton
          tip="top"
          label="Move down"
          disabled={i <= 0 || m.locked}
          onClick={() => ed.order(m.id, false)}
        >
          <ArrowDown />
        </IconButton>
        <IconButton
          tip="top"
          label="Move up"
          disabled={i === page.marks.length - 1 || m.locked}
          onClick={() => ed.order(m.id, true)}
        >
          <ArrowUp />
        </IconButton>
        <div className="divider" />
        <IconButton tip="top" label="Duplicate layer" onClick={() => ed.duplicate()}>
          <Copy />
        </IconButton>
        <IconButton
          tip="top"
          label={m.locked ? 'Unlock layer' : 'Lock layer'}
          onClick={() => ed.patch({ locked: !m.locked }, [m.id], undefined, true)}
        >
          {m.locked ? <LockKeyhole /> : <UnlockKeyhole />}
        </IconButton>
        <IconButton
          className="danger"
          tip="top"
          label="Delete layer"
          disabled={m.locked}
          onClick={() => ed.remove()}
        >
          <Trash2 />
        </IconButton>
      </div>
    </>
  )
}

export function Panel({ ed }: { ed: Editor }) {
  return (
    <>
      <div className="panel-curtain" onClick={() => ed.setPane(null)} />
      <aside className="panel" aria-label="Side panel">
        {ed.pane === 'properties' && ed.single ? (
          <Inspector key={ed.single.id} ed={ed} m={ed.single} />
        ) : (
          <>
            <div className="panel-tabs">
              <button aria-pressed={ed.pane === 'library'} onClick={() => ed.setPane('library')}>
                <Grid2X2 size={17} />
                AV library
              </button>
              <button aria-pressed={ed.pane === 'layers'} onClick={() => ed.setPane('layers')}>
                <Layers size={17} />
                Layers
              </button>
              <IconButton label="Hide panel" tip="left" onClick={() => ed.setPane(null)}>
                <PanelRightClose size={17} />
              </IconButton>
            </div>
            {ed.pane === 'library' ? <Library ed={ed} /> : <LayersPanel ed={ed} />}
          </>
        )}
      </aside>
    </>
  )
}
