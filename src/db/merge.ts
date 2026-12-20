// How two copies of the data are combined. Pure functions, no storage or network.
import { TABLE_NAMES, emptyTables, type Base, type Period, type Tables } from '../lib/types'
import { TRASH_DAYS } from './store'

/** Ids removed for good, with the time it happened. */
export type Gone = Record<string, number>
/** The settings that follow you between devices. */
export interface Shared {
  name: string
  dailyPlan?: Period
  sharedAt: number
}
export interface Copy {
  tables: Tables
  gone: Gone
  shared: Shared
}

/** Union by id, newest change wins, removals stick. */
export function mergeCopies(local: Copy, remote: Copy, now: number): Copy {
  const gone: Gone = { ...remote.gone }
  for (const [id, at] of Object.entries(local.gone)) gone[id] = Math.max(at, gone[id] ?? 0)
  const expired = now - TRASH_DAYS * 86_400_000
  const tables = emptyTables()
  for (const name of TABLE_NAMES) {
    const rows = new Map((local.tables[name] as Base[]).map((r) => [r.id, r]))
    for (const row of remote.tables[name] as Base[]) {
      const mine = rows.get(row.id)
      if (!mine || (row.updatedAt ?? 0) > (mine.updatedAt ?? 0)) rows.set(row.id, row)
    }
    tables[name] = [...rows.values()]
      .filter((r) => !(gone[r.id] >= (r.updatedAt ?? 0)) && !(r.deletedAt && r.deletedAt < expired))
      .sort((a, b) => a.id.localeCompare(b.id)) as never
  }
  return { tables, gone, shared: remote.shared.sharedAt > local.shared.sharedAt ? remote.shared : local.shared }
}

/** Text that is equal exactly when two copies hold the same data. */
export const fingerprint = (copy: Copy) =>
  JSON.stringify(
    {
      ...copy,
      tables: TABLE_NAMES.map((n) => [...(copy.tables[n] as Base[])].sort((a, b) => a.id.localeCompare(b.id))),
    },
    (_key, value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
        : value,
  )
