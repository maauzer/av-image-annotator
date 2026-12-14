import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, X } from 'lucide-react'
import type { SymbolId } from '../engine/symbols.ts'
import { symbolById } from '../engine/symbols.ts'

export function SymbolIcon({ id, size = 24 }: { id: SymbolId; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={symbolById.get(id)!.path} />
    </svg>
  )
}

type IconProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  active?: boolean
  shortcut?: string
  tip?: 'top' | 'bottom' | 'right' | 'left'
}
export function IconButton({
  label,
  active,
  shortcut,
  tip = 'bottom',
  className = '',
  children,
  ...props
}: IconProps) {
  return (
    <button
      type="button"
      className={'icon-button ' + className}
      aria-label={label}
      aria-pressed={active}
      data-tip={label + (shortcut ? '   ' + shortcut : '')}
      data-side={tip}
      {...props}
    >
      {children}
    </button>
  )
}

export function useDismiss(ref: RefObject<HTMLElement | null>, onDismiss: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const handle = (e: PointerEvent) => {
      const target = e.target as Element
      if (ref.current?.parentElement?.contains(target.closest('button[aria-expanded=true]'))) return
      if (ref.current && !ref.current.contains(target)) onDismiss()
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onDismiss()
      }
    }
    document.addEventListener('pointerdown', handle, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', handle, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [enabled, ref, onDismiss])
}

export function Popover({
  children,
  onDismiss,
  className = '',
}: {
  children: ReactNode
  onDismiss: () => void
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, onDismiss)
  return (
    <div ref={ref} className={'popover ' + className}>
      {children}
    </div>
  )
}

export function Modal({
  title,
  children,
  onClose,
  className = '',
}: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      aria-label={title}
      className={'dialog ' + className}
      onPointerDown={(e) => {
        if (e.target === ref.current) {
          const rect = ref.current.getBoundingClientRect()
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            onClose()
        }
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <IconButton label="Close" onClick={onClose}>
          <X size={20} />
        </IconButton>
      </div>
      {children}
    </dialog>,
    document.body,
  )
}

export function NumberField({
  value,
  onChange,
  label,
  min,
  max,
  unit = 'px',
}: {
  value: number
  onChange: (n: number) => void
  label: string
  min: number
  max: number
  unit?: string
}) {
  const [s, setS] = useState(String(value))
  useEffect(() => setS(String(value)), [value])
  function apply() {
    const next = Number(s)
    if (s && Number.isFinite(next) && next >= min && next <= max) onChange(next)
    else setS(String(value))
  }
  return (
    <div className="number-field">
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        aria-label={label}
        value={s}
        onChange={(e) => setS(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <span>{unit}</span>
    </div>
  )
}
export function SelectField({
  value,
  onChange,
  options,
  label,
}: {
  value: string
  onChange: (v: string) => void
  options: readonly string[]
  label: string
}) {
  return (
    <span className="select-field">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <ChevronDown size={16} />
    </span>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className="toggle">
      <input checked={checked} onChange={(e) => onChange(e.target.checked)} type="checkbox" />
      <span>
        <Check size={14} strokeWidth={3} />
      </span>
      {label}
    </label>
  )
}
