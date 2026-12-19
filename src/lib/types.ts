export type RecordType = 'expense' | 'fund'

export interface Rec {
  id: string
  type: RecordType
  /** epoch milliseconds, whole seconds */
  ts: number
  /** money as integer paise */
  paise: number
  note: string
  category?: string
  /** extra CSV columns, never thrown away */
  custom?: Record<string, string>
}

export interface Period {
  start: string // YYYY-MM-DD
  end: string
}

export const DEFAULT_PERIOD: Period = { start: '2026-12-15', end: '2027-01-09' }
