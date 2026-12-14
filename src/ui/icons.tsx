import {
  ArrowUpRight,
  BadgeCheck,
  Cable,
  Circle,
  Eraser,
  Hand,
  Highlighter,
  MousePointer2,
  PenLine,
  RectangleHorizontal,
  Ruler,
  Slash,
  Square,
  Type,
  Crop,
  Check,
  X,
  Star,
  CircleHelp,
  CircleAlert,
  Hash,
  AudioLines,
  type LucideIcon,
} from 'lucide-react'
import type { Badge, Tool } from '../engine/model.ts'

export const badgeIcons: Record<Badge, LucideIcon> = {
  Approved: Check,
  'What?': CircleHelp,
  Rejected: X,
  'Wow!': CircleAlert,
  Perfect: Star,
  Number: Hash,
}
export const icons: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  pan: Hand,
  arrow: ArrowUpRight,
  text: Type,
  pen: PenLine,
  highlight: Highlighter,
  eraser: Eraser,
  line: Slash,
  rectangle: Square,
  rounded: RectangleHorizontal,
  ellipse: Circle,
  stamp: BadgeCheck,
  cable: Cable,
  measure: Ruler,
  symbol: AudioLines,
  crop: Crop,
  pixelate: Square,
}
export function ToolIcon({ tool, size = 21 }: { tool: Tool; size?: number }) {
  const Icon = icons[tool]
  if (tool === 'pixelate')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <rect
            key={i}
            x={2.25 + (i % 4) * 5}
            y={2.25 + Math.floor(i / 4) * 5}
            width="4.3"
            height="4.3"
            rx=".45"
            opacity={((i % 2) + Math.floor(i / 4)) % 2 ? 1 : 0.32}
          />
        ))}
      </svg>
    )
  if (tool === 'arrow')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M3.3 20.7a.63.63 0 0 1 0-.83l9.1-11.48-3.63-1.6a.55.55 0 0 1 .07-1.03L20.61 2.8a.5.5 0 0 1 .61.61l-2.95 11.74a.55.55 0 0 1-1.06.09l-1.6-3.66-11.46 9.1a.62.62 0 0 1-.85.02Z" />
      </svg>
    )
  if (tool === 'cable')
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.85}
        aria-hidden="true"
      >
        <circle cx="4.5" cy="17.5" r="2.5" />
        <path d="M7 17.5h3a2 2 0 0 0 2-2v-7a2 2 0 0 1 2-2h3" />
        <circle cx="19.5" cy="6.5" r="2.5" />
      </svg>
    )
  return <Icon size={size} strokeWidth={1.85} fill={tool === 'select' ? 'currentColor' : 'none'} />
}
