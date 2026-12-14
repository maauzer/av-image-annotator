import type { Project } from './model.ts'

// Immutable page snapshots share the underlying image strings and untouched marks.
export interface Snapshot {
  doc: Project
  index: number
}
export interface History {
  now: Snapshot
  past: Snapshot[]
  future: Snapshot[]
  key?: string
  time?: number
}
export function initial(doc: Project, index = 0): History {
  return { now: { doc, index }, past: [], future: [] }
}
export type Action =
  | { type: 'undo' | 'redo' }
  | { type: 'open'; doc: Project; index?: number }
  | { type: 'page'; index: number }
  | { type: 'edit'; change: (s: Snapshot) => Snapshot; key?: string; time?: number }
export function history(h: History, a: Action): History {
  switch (a.type) {
    case 'open':
      return initial(a.doc, a.index)
    case 'page':
      return { ...h, now: { doc: h.now.doc, index: a.index }, key: undefined }
    case 'undo':
      return !h.past.length
        ? h
        : { now: h.past.at(-1)!, past: h.past.slice(0, -1), future: [h.now, ...h.future] }
    case 'redo':
      return !h.future.length
        ? h
        : { now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1) }
    case 'edit': {
      const now = a.change(h.now)
      if (now === h.now || now.doc === h.now.doc) return h
      const grouped = a.key && a.key === h.key && (a.time ?? 0) - (h.time ?? 0) < 800
      return {
        now,
        past: grouped ? h.past : [...h.past.slice(-79), h.now],
        future: [],
        key: a.key,
        time: a.time,
      }
    }
  }
}
