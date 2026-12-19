// Records live in IndexedDB (Dexie); localStorage is the fallback.
import Dexie, { type Table } from 'dexie'
import { newId } from './importer'
import type { Rec } from './types'

const LS_RECORDS = 'et-records'
const LS_LEGACY_DONE = 'et-legacy-done'

export type Mode = 'indexeddb' | 'localstorage' | 'memory'

export interface Store {
  mode: Mode
  all(): Promise<Rec[]>
  put(records: Rec[]): Promise<void>
  remove(id: string): Promise<void>
  replaceAll(records: Rec[]): Promise<void>
}

async function idbStore(): Promise<Store> {
  const db = new Dexie('expense-tracker') as Dexie & { records: Table<Rec, string> }
  db.version(1).stores({ records: 'id, ts' })
  await db.open()
  return {
    mode: 'indexeddb',
    all: () => db.records.toArray(),
    put: async (r) => void (await db.records.bulkPut(r)),
    remove: async (id) => void (await db.records.delete(id)),
    replaceAll: async (r) =>
      db.transaction('rw', db.records, async () => {
        await db.records.clear()
        await db.records.bulkPut(r)
      }),
  }
}

const readLS = (key: string): unknown[] => {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function listStore(mode: Mode, read: () => Rec[], write: (r: Rec[]) => void): Store {
  const upsert = (list: Rec[], incoming: Rec[]) => [...new Map([...list, ...incoming].map((r) => [r.id, r])).values()]
  return {
    mode,
    all: async () => read(),
    put: async (r) => write(upsert(read(), r)),
    remove: async (id) => write(read().filter((r) => r.id !== id)),
    replaceAll: async (r) => write(r),
  }
}

/** One-time import of the old prototype's data ({id, ts, what, amt} / {id, ts, amt, note}). */
export function legacyRecords(expenses: unknown[], funds: unknown[]): Rec[] {
  const convert = (list: unknown[], type: Rec['type']) =>
    list.flatMap((raw): Rec[] => {
      const item = (raw ?? {}) as Record<string, unknown>
      const ts = typeof item.ts === 'number' ? item.ts : Date.parse(String(item.ts))
      const paise = Math.round(Number(item.amt) * 100)
      if (!Number.isFinite(ts) || !(paise > 0)) return []
      const note = String((type === 'expense' ? item.what : item.note) ?? '')
      const id = `legacy-${type}-${String(item.id ?? newId())}`
      return [{ id, type, ts: Math.floor(ts / 1000) * 1000, paise, note }]
    })
  return [...convert(expenses, 'expense'), ...convert(funds, 'fund')]
}

export async function openStore(): Promise<Store> {
  let store: Store
  try {
    store = await idbStore()
  } catch {
    try {
      localStorage.setItem('et-test', '1')
      localStorage.removeItem('et-test')
      store = listStore(
        'localstorage',
        () => readLS(LS_RECORDS) as Rec[],
        (r) => localStorage.setItem(LS_RECORDS, JSON.stringify(r)),
      )
    } catch {
      let memory: Rec[] = []
      return listStore('memory', () => memory, (r) => void (memory = r))
    }
  }

  // entries saved while IndexedDB was unavailable move back into it
  if (store.mode === 'indexeddb') {
    const stranded = readLS(LS_RECORDS) as Rec[]
    if (stranded.length) {
      await store.put(stranded)
      localStorage.removeItem(LS_RECORDS)
    }
  }

  try {
    if (!localStorage.getItem(LS_LEGACY_DONE)) {
      const old = legacyRecords(readLS('expenses-v1'), readLS('funds-v1'))
      if (old.length) await store.put(old)
      localStorage.setItem(LS_LEGACY_DONE, '1')
    }
  } catch (error) {
    console.warn('Old data was not imported; will retry next time', error)
  }
  return store
}
