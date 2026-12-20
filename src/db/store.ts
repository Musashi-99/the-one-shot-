// The only code that touches storage. All rows are cached in memory so screens update instantly;
// every write goes to IndexedDB and other open tabs are told to reload.
import Dexie, { type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import { savedPlan } from '../lib/money'
import { TABLE_NAMES, emptyTables, type Base, type Settings, type TableName, type Tables } from '../lib/types'
import { legacyRecords } from './legacy'

export type Row<T extends TableName> = Tables[T][number]
export interface State {
  data: Tables // live rows only
  trash: Tables // soft-deleted rows
  settings: Settings
  persistent: boolean // false = IndexedDB unavailable, data lasts until the page closes
}

const SETTINGS_KEY = 'lh-settings'
export const TRASH_DAYS = 30

const defaults = (): Settings => ({
  name: '', theme: 'light', reminders: true, hideAmounts: false,
  firstUse: Date.now(), lastBackup: null, backupEveryDays: 5,
})

type DB = Dexie & Record<TableName, Table<Base, string>> & { meta: Table<{ key: string; value: unknown }, string> }

let db: DB | null = null
let all: Tables = emptyTables()
let state: State = { data: emptyTables(), trash: emptyTables(), settings: defaults(), persistent: true }
const listeners = new Set<() => void>()

function publish(patch: Partial<State> = {}) {
  const data = emptyTables()
  const trash = emptyTables()
  for (const name of TABLE_NAMES)
    for (const row of all[name] as Base[]) (row.deletedAt ? trash : data)[name].push(row as never)
  state = { ...state, ...patch, data, trash }
  listeners.forEach((fn) => fn())
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const getState = () => state
export const useStore = () => useSyncExternalStore(subscribe, getState)

async function readAll() {
  const tables = emptyTables()
  for (const name of TABLE_NAMES) tables[name] = (await db![name].toArray()) as never
  return tables
}

const readJSON = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
const writeMirror = (s: Settings) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* storage blocked */
  }
}

async function migrateLegacy() {
  if (localStorage.getItem('lh-legacy-done')) return
  const list = (key: string) => {
    const value = readJSON(key)
    return Array.isArray(value) ? value : []
  }
  const expenses = list('expenses-v1')
  const funds = list('funds-v1')
  const rows = legacyRecords(expenses, funds)
  if (rows.length) {
    await db!.money.bulkPut(rows)
    localStorage.setItem('legacy-backup-v1', JSON.stringify({ expenses, funds }))
  }
  localStorage.setItem('lh-legacy-done', '1')
}

function upgrade(saved: Settings & { period?: Settings['dailyPlan'] }): Settings {
  const { period, ...settings } = saved
  // earlier versions followed the phone's dark mode by default; start light once
  if (!settings.lightLook) Object.assign(settings, { lightLook: true, theme: settings.theme === 'system' ? 'light' : settings.theme })
  return { ...settings, dailyPlan: savedPlan({ ...settings, period }) }
}

let started: Promise<void> | null = null
export const init = () => (started ??= start())

async function start() {
  let settings: Settings = { ...defaults(), ...(readJSON(SETTINGS_KEY) as Partial<Settings> | null) }
  let persistent = true
  let channel: BroadcastChannel | null = null
  try {
    const open = new Dexie('lifehub') as DB
    open.version(1).stores({
      money: 'id, ts, tripId', notes: 'id, updatedAt', inbox: 'id, createdAt', tasks: 'id, status, dueAt',
      trips: 'id', tripItems: 'id, tripId', packing: 'id, tripId', bookings: 'id, tripId', meta: 'key',
    })
    await open.open()
    db = open
    void navigator.storage?.persist?.().catch(() => false)
    try {
      await migrateLegacy()
    } catch (error) {
      console.warn('Old data was not imported; will retry next time', error)
    }
    const saved = (await db.meta.get('settings'))?.value as Settings | undefined
    if (saved) settings = { ...settings, ...saved }
    all = await readAll()
    settings = upgrade(settings)
    // empty the Trash of anything older than 30 days
    const cutoff = Date.now() - TRASH_DAYS * 86_400_000
    for (const name of TABLE_NAMES) {
      const old = (all[name] as Base[]).filter((r) => r.deletedAt && r.deletedAt < cutoff).map((r) => r.id)
      if (!old.length) continue
      await db[name].bulkDelete(old)
      all[name] = (all[name] as Base[]).filter((r) => !old.includes(r.id)) as never
    }
    await db.meta.put({ key: 'settings', value: settings })
    channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('lifehub')
  } catch (error) {
    console.error(error)
    db = null
    persistent = false
  }
  settings = upgrade(settings)
  writeMirror(settings)
  publish({ settings, persistent })
  notifyOthers = () => channel?.postMessage(1)
  channel?.addEventListener('message', async () => {
    all = await readAll()
    publish({ settings: ((await db!.meta.get('settings'))?.value as Settings) ?? state.settings })
  })
}

let notifyOthers = () => {}

async function persist(action: (db: DB) => PromiseLike<unknown>) {
  if (!db) return true
  try {
    await action(db)
    notifyOthers()
    return true
  } catch (error) {
    console.error(error)
    all = await readAll() // show what is really stored
    publish()
    window.dispatchEvent(new CustomEvent('lh-save-failed'))
    return false
  }
}

const upsert = (list: Base[], rows: Base[]) => [...new Map([...list, ...rows].map((r) => [r.id, r])).values()]

/** Add or change rows. */
export function save<T extends TableName>(table: T, ...rows: Row<T>[]): Promise<boolean> {
  const now = Date.now()
  const stamped = (rows as Base[]).map((r) => ({ ...r, createdAt: r.createdAt ?? now, updatedAt: now }))
  all[table] = upsert(all[table], stamped) as never
  publish()
  return persist((db) => db[table].bulkPut(stamped))
}

/** Move to Trash (or bring back with `restore`). */
export const softDelete = <T extends TableName>(table: T, ...rows: Row<T>[]) =>
  save(table, ...rows.map((r) => ({ ...r, deletedAt: Date.now() })))
export const restore = <T extends TableName>(table: T, ...rows: Row<T>[]) =>
  save(table, ...rows.map((r) => ({ ...r, deletedAt: undefined })))

export function destroy(table: TableName, ...ids: string[]) {
  all[table] = (all[table] as Base[]).filter((r) => !ids.includes(r.id)) as never
  publish()
  return persist((db) => db[table].bulkDelete(ids))
}

/** Swap in a whole new data set (restore "Replace all", or reset). All or nothing. */
export async function replaceAll(tables: Tables) {
  const ok = await persist((db) =>
    db.transaction('rw', TABLE_NAMES.map((n) => db[n]), async () => {
      for (const name of TABLE_NAMES) {
        await db[name].clear()
        await db[name].bulkPut(tables[name])
      }
    }),
  )
  if (ok) {
    all = { ...emptyTables(), ...tables }
    publish()
  }
  return ok
}

/** Every row, including the Trash. Used by backups. */
export const allTables = () => all

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch }
  writeMirror(settings)
  publish({ settings })
  return persist((db) => db.meta.put({ key: 'settings', value: settings }))
}

export async function resetApp() {
  await replaceAll(emptyTables())
  for (const key of ['legacy-backup-v1', 'expenses-v1', 'funds-v1']) localStorage.removeItem(key)
  await updateSettings({ ...defaults(), dailyPlan: undefined, lock: undefined })
}
