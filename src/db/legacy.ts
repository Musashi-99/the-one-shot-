import { newId } from '../lib/ids'
import type { Rec } from '../lib/types'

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
      return [{ id, type, ts: Math.floor(ts / 1000) * 1000, paise, note, createdAt: ts, updatedAt: ts }]
    })
  return [...convert(expenses, 'expense'), ...convert(funds, 'fund')]
}
