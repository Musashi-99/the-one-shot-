// One backup file for everything, and per-module CSV exports.
import { savedPlan } from '../lib/money'
import { toCSV } from '../lib/csv'
import { isoDate, time24 } from '../lib/dates'
import { exportCSV } from '../lib/importer'
import { TABLE_NAMES, emptyTables, type Base, type Rec, type Settings, type TableName, type Tables, type Period } from '../lib/types'

/** Tables stored under their own name. Money is split into expenses and funds. */
const KEYS = TABLE_NAMES.filter((n) => n !== 'money')

export function exportBackup(tables: Tables, settings: Settings): string {
  const safeSettings = { ...settings, lock: undefined } // the PIN never leaves the phone
  return JSON.stringify(
    {
      app: 'life-hub',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: safeSettings,
      expenses: tables.money.filter((r) => r.type === 'expense'),
      funds: tables.money.filter((r) => r.type === 'fund'),
      ...Object.fromEntries(KEYS.map((k) => [k, tables[k]])),
    },
    null,
    1,
  )
}

export interface Backup {
  tables: Tables
  settings: Partial<Settings>
  /** rows that were damaged and will not be imported */
  skipped: number
}

type Obj = Record<string, unknown>
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const arr = Array.isArray
const iso = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** What each row must have. Unknown extra fields are kept. */
const CHECKS: Record<TableName, (r: Obj) => boolean> = {
  money: (r) => (r.type === 'expense' || r.type === 'fund') && num(r.ts) && Number.isSafeInteger(r.paise) && (r.paise as number) > 0 && str(r.note),
  notes: (r) => str(r.title) && str(r.body) && arr(r.tags) && arr(r.links),
  inbox: (r) => str(r.text),
  tasks: (r) => str(r.title) && str(r.status) && num(r.priority) && arr(r.checklist) && arr(r.tags) && arr(r.links),
  trips: (r) => str(r.name) && iso(r.startDate) && iso(r.endDate),
  tripItems: (r) => str(r.tripId) && str(r.title) && num(r.dayIndex),
  packing: (r) => str(r.tripId) && str(r.text) && str(r.category),
  bookings: (r) => str(r.tripId) && str(r.provider) && num(r.startAt),
}

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text.replace(/^\uFEFF/, '')) as Obj
  const tables = emptyTables()
  let skipped = 0
  const take = (table: TableName, rows: unknown, type?: Rec['type']) => {
    if (!arr(rows)) return
    for (const raw of rows as Obj[]) {
      const row = raw && type ? { ...raw, type } : raw
      if (row && str(row.id) && CHECKS[table](row)) tables[table].push(row as never)
      else skipped++
    }
  }
  if (data?.app === 'expense-tracker' && arr(data.records)) take('money', data.records)
  else if (data?.app === 'life-hub') {
    take('money', data.expenses, 'expense')
    take('money', data.funds, 'fund')
    for (const k of KEYS) take(k, data[k])
  } else throw new Error('This is not a Life Hub backup file')

  const settings: Partial<Settings> = {}
  const s = (data.settings ?? data) as Obj
  const valid = (p: unknown) => {
    const period = p as Obj | undefined
    return period && iso(period.start) && iso(period.end) ? (period as unknown as Period) : undefined
  }
  settings.dailyPlan = savedPlan({ dailyPlan: valid(s.dailyPlan), period: valid(s.period) })
  if (str(s.name)) settings.name = s.name as string
  if (s.theme === 'light' || s.theme === 'dark' || s.theme === 'system') settings.theme = s.theme
  if (num(s.backupEveryDays)) settings.backupEveryDays = s.backupEveryDays as number
  return { tables, settings, skipped }
}

/** Merge by id; the newer `updatedAt` wins. */
export function mergeTables(current: Tables, incoming: Tables) {
  const tables = emptyTables()
  let added = 0
  let updated = 0
  for (const name of TABLE_NAMES) {
    const rows = new Map((current[name] as Base[]).map((r) => [r.id, r]))
    for (const row of incoming[name] as Base[]) {
      const old = rows.get(row.id)
      if (!old) added++
      else if ((row.updatedAt ?? 0) > (old.updatedAt ?? 0)) updated++
      else continue
      rows.set(row.id, row)
    }
    tables[name] = [...rows.values()] as never
  }
  return { tables, added, updated }
}

const cell = (v: unknown): string =>
  v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v) // no spreadsheet formulas
const table = (rows: Obj[]) => {
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return toCSV([headers, ...rows.map((r) => headers.map((h) => safe(cell(r[h]))))])
}

export type CsvKind = Exclude<TableName, 'inbox'>

export function moduleCSV(kind: CsvKind, tables: Tables): string {
  const live = <T extends Base>(rows: T[]) => rows.filter((r) => !r.deletedAt)
  if (kind === 'money') return exportCSV(live(tables.money))
  if (kind === 'notes')
    return table(
      live(tables.notes).map((n) => ({
        title: n.title, body: n.body, tags: n.tags.join(' '), created: isoDate(n.createdAt ?? 0), updated: isoDate(n.updatedAt ?? 0),
      })),
    )
  return table(
    live(tables[kind] as Base[]).map((r) => {
      const out: Obj = { ...r }
      for (const [k, v] of Object.entries(out)) {
        if (typeof v !== 'number') continue
        if (/At$/.test(k)) out[k] = `${isoDate(v)} ${time24(v)}`
        else if (/Paise$/.test(k)) out[k] = (v / 100).toFixed(2)
      }
      return out
    }),
  )
}
