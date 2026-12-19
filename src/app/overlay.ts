// UI-only state: which global sheet is open, and the toast.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import type { Base, Rec, RecordType, TableName } from '../lib/types'
import { restore, softDelete, type Row } from '../db/store'

export interface EntryState {
  type: RecordType
  editing?: Rec
  note?: string
  amount?: string
  category?: string
  tripId?: string
}
export interface Toast {
  id: number
  text: string
  action?: { label: string; run(): void }
  open?: () => void
}
interface Overlay {
  entry?: EntryState
  capture?: boolean
  search?: boolean
  toast?: Toast
}

let state: Overlay = {}
const listeners = new Set<() => void>()
const set = (patch: Partial<Overlay>) => {
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn())
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const useOverlay = () => useSyncExternalStore(subscribe, () => state)

// flushSync keeps focus() inside the tap, so the phone keypad opens
export const openEntry = (entry: EntryState) => flushSync(() => set({ entry, capture: false }))
export const openCapture = () => flushSync(() => set({ capture: true }))
export const openSearch = () => flushSync(() => set({ search: true }))
export const closeEntry = () => set({ entry: undefined })
export const closeCapture = () => set({ capture: false })
export const closeSearch = () => set({ search: false })

let timer = 0
export function toast(text: string, action?: Toast['action'], open?: () => void) {
  clearTimeout(timer)
  set({ toast: { id: Date.now(), text, action, open } })
  timer = window.setTimeout(() => set({ toast: undefined }), action ? 6000 : 3000)
}
export const clearToast = () => set({ toast: undefined })

/** Delete with a 6 second Undo. */
export async function remove<T extends TableName>(table: T, label: string, ...rows: Row<T>[]) {
  if (await softDelete(table, ...rows)) {
    toast(`Deleted ${label}`, { label: 'Undo', run: () => void restore(table, ...(rows as Base[] as Row<T>[])) })
  }
}
