// Flexible CSV import and lossless CSV/JSON export.
import { detectDelimiter, parseDelimited, toCSV } from './csv'
import { isoDate, makeTs, time24 } from './dates'
import type { Period, Rec, RecordType } from './types'

export const FIELDS = ['date', 'time', 'amount', 'note', 'category', 'type', 'debit', 'credit'] as const
export type Field = (typeof FIELDS)[number]
export type Mapping = Record<Field, number> // column index, -1 = not mapped

const OWN_HEADERS = ['type', 'date', 'time', 'amount', 'note', 'category', 'id']
const CUSTOM = 'custom:'

export interface Table {
  rows: string[][]
  delimiter: string
  headerRow: number // -1 = no header
  headers: string[]
  /** our own export: ids and text are restored exactly */
  own: boolean
}

// ---- spreadsheet formula protection (reversible) ----
const RISKY = /^'*[=+\-@\t\r]/
const guard = (v: string) => (RISKY.test(v) ? `'${v}` : v)
const unguard = (v: string) => (v.startsWith("'") && RISKY.test(v.slice(1)) ? v.slice(1) : v)

// ---- value parsers ----
const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

export interface Time {
  h: number
  m: number
  s: number
  offset?: number // minutes, only when the text carried a time zone
}

const WHOLE_TIME = /^(\d{1,2})(?:[:.](\d{2})(?:[:.](\d{2})(?:\.\d+)?)?)?\s*([ap]\.?\s?m\.?)?\s*(Z|[+-]\d{2}:?\d{2}|IST)?$/i
const TRAILING_TIME =
  /(?:\s*,\s*|\s+at\s+|\s+|T)(\d{1,2}(?:[:.]\d{2}(?:[:.]\d{2}(?:\.\d+)?)?(?:\s*[ap]\.?\s?m\.?)?|\s*[ap]\.?\s?m\.?)\s*(?:Z|[+-]\d{2}:?\d{2}|IST)?)$/i

export function parseTime(text: string): Time | null {
  const match = WHOLE_TIME.exec(text.trim())
  if (!match) return null
  const [, hh, mm, ss, ampm, zone] = match
  if (mm === undefined && !ampm) return null
  let h = Number(hh)
  const m = Number(mm ?? 0)
  const s = Number(ss ?? 0)
  if (ampm) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (ampm.toLowerCase().startsWith('p') ? 12 : 0)
  }
  if (h > 23 || m > 59 || s > 59) return null
  let offset: number | undefined
  if (zone && zone.toUpperCase() !== 'IST') {
    const z = zone.toUpperCase()
    offset = z === 'Z' ? 0 : (z[0] === '-' ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(-2)))
  }
  return { h, m, s, offset }
}

const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y))
const monthFromName = (name: string) => MONTH_NAMES.indexOf(name.slice(0, 3).toLowerCase()) + 1

function ymd(y: number, m: number, d: number) {
  const check = new Date(Date.UTC(y, m - 1, d))
  const ok = y >= 1970 && y <= 2200 && check.getUTCMonth() === m - 1 && check.getUTCDate() === d
  return ok ? { y, m, d } : null
}

export function parseDate(text: string, monthFirst = false) {
  let t = text.trim().replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '')
  let time: Time | null = null
  const tail = TRAILING_TIME.exec(t)
  if (tail) {
    time = parseTime(tail[1])
    if (!time) return null
    t = t.slice(0, tail.index).trim()
  }
  let m: RegExpExecArray | null
  let date: ReturnType<typeof ymd> = null
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t)) || (m = /^(\d{4})(\d{2})(\d{2})$/.exec(t))) {
    date = ymd(Number(m[1]), Number(m[2]), Number(m[3]))
  } else if ((m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(t))) {
    let day = Number(m[1])
    let month = Number(m[2])
    if (monthFirst) [day, month] = [month, day]
    date = ymd(year(m[3]), month, day)
  } else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[-/. ]*([a-z]{3,})\.?[-/.,' ]*(\d{4}|\d{2})$/i.exec(t))) {
    date = ymd(year(m[3]), monthFromName(m[2]), Number(m[1]))
  } else if ((m = /^([a-z]{3,})\.?[-/ ]*(\d{1,2})(?:st|nd|rd|th)?[-/., ']+(\d{4}|\d{2})$/i.exec(t))) {
    date = ymd(year(m[3]), monthFromName(m[1]), Number(m[2]))
  }
  return date && { ...date, time }
}

/** Signed paise, or null if the text is not an amount. `mark` is a Dr/Cr suffix. */
export function parseAmount(text: string): { paise: number; mark?: 'dr' | 'cr' } | null {
  let t = text.trim().replace(/−/g, '-')
  let negative = false
  let mark: 'dr' | 'cr' | undefined
  const suffix = /\s*(dr|cr)\.?$/i.exec(t)
  if (suffix) {
    mark = suffix[1].toLowerCase() as 'dr' | 'cr'
    t = t.slice(0, suffix.index)
  }
  if (/^\(.*\)$/.test(t)) {
    negative = true
    t = t.slice(1, -1)
  }
  t = t.replace(/₹|rs\.?|inr|\/-|\s/gi, '')
  if (/^[+-]/.test(t)) {
    negative ||= t[0] === '-'
    t = t.slice(1)
  } else if (t.endsWith('-')) {
    negative = true
    t = t.slice(0, -1)
  }
  // commas must be thousands separators (1,000 or 1,00,000), so "1,5" is rejected, not read as 15
  if (t.includes(',') && !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(t)) return null
  t = t.replace(/,/g, '')
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null
  const paise = Math.round(Number(t) * 100)
  if (!Number.isSafeInteger(paise)) return null
  return { paise: negative ? -paise : paise, mark }
}

// ---- reading a file ----
const looksLikeValue = (cell: string) => parseDate(cell) !== null || parseAmount(cell) !== null

function findHeaderRow(rows: string[][]) {
  const top = rows.slice(0, 25)
  const width = Math.max(...top.map((r) => r.filter((c) => c.trim()).length), 0)
  for (let i = 0; i < top.length; i++) {
    const filled = top[i].filter((c) => c.trim())
    if (filled.length < Math.max(1, Math.ceil(width * 0.6))) continue // title / preamble lines
    return filled.some(looksLikeValue) ? -1 : i
  }
  return rows.length ? 0 : -1
}

function headersFor(rows: string[][], headerRow: number) {
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0)
  const seen = new Map<string, number>()
  return Array.from({ length: width }, (_, i) => {
    let name = (headerRow >= 0 ? (rows[headerRow][i] ?? '') : '').trim() || `Column ${i + 1}`
    const n = (seen.get(name) ?? 0) + 1
    seen.set(name, n)
    if (n > 1) name = `${name} (${n})`
    return name
  })
}

export function readTable(input: string, headerRow?: number): Table {
  const text = input.replace(/^\uFEFF/, '')
  const own = text.startsWith(OWN_HEADERS.join(','))
  const delimiter = own ? ',' : detectDelimiter(text)
  const rows = parseDelimited(text, delimiter)
  const header = headerRow ?? (own ? 0 : findHeaderRow(rows))
  return { rows, delimiter, headerRow: header, headers: headersFor(rows, header), own }
}

const GUESSES: [Field, RegExp[]][] = [
  ['debit', [/debit|withdraw|paid ?out|money ?out|\bdr\b|spent amount/i]],
  ['credit', [/credit(?! ?card)|deposit|paid ?in|money ?in|received amount|\bcr\b/i]],
  ['type', [/^(type|txn ?type|transaction ?type|dr ?\/ ?cr|cr ?\/ ?dr|kind|in ?\/ ?out)$/i]],
  ['date', [/^date$|txn ?date|transaction ?date|date|^day$|tareekh|timestamp|^when$|created/i]],
  ['time', [/^time$|time(?!stamp)|^at$/i]],
  ['amount', [/^amount$|amount|amt|^value$|price|cost|rupees|^inr$|₹|^rs\.?$|total|spent/i]],
  ['note', [/^note$|note|description|narration|what|detail|particular|remark|item|title|purpose|memo|payee|merchant|name|for$/i]],
  ['category', [/categor|^tag|^group|^head$/i]],
]

export function guessMapping(table: Table): Mapping {
  const map = Object.fromEntries(FIELDS.map((f) => [f, -1])) as Mapping
  const used = new Set<number>()
  const take = (field: Field, i: number) => {
    if (i >= 0 && !used.has(i)) {
      map[field] = i
      used.add(i)
    }
  }
  if (table.own) {
    for (const f of ['type', 'date', 'time', 'amount', 'note', 'category'] as const) take(f, OWN_HEADERS.indexOf(f))
    return map
  }
  if (table.headerRow >= 0) {
    for (const [field, patterns] of GUESSES)
      for (const p of patterns) {
        if (map[field] >= 0) break
        take(field, table.headers.findIndex((h, i) => !used.has(i) && p.test(h)))
      }
  }
  // fall back to looking at the values
  const sample = table.rows.slice(table.headerRow + 1, table.headerRow + 21)
  const column = (i: number, test: (v: string) => boolean) => {
    const values = sample.map((r) => (r[i] ?? '').trim()).filter(Boolean)
    return values.length > 0 && values.filter(test).length >= values.length * 0.7
  }
  const find = (test: (v: string) => boolean) => table.headers.findIndex((_, i) => !used.has(i) && column(i, test))
  if (map.date < 0) take('date', find((v) => parseDate(v) !== null || parseDate(v, true) !== null))
  if (map.time < 0) take('time', find((v) => parseTime(v) !== null))
  if (map.amount < 0 && map.debit < 0 && map.credit < 0) take('amount', find((v) => parseAmount(v) !== null))
  if (map.note < 0) take('note', find((v) => parseAmount(v) === null && parseDate(v) === null))
  return map
}

const cellAt = (row: string[], i: number) => (i >= 0 ? (row[i] ?? '') : '').trim()

export interface ImportOptions {
  monthFirst: boolean
  /** unlabelled positive amounts go to Money I have */
  positiveIsFund: boolean
}

export function guessOptions(table: Table, map: Mapping): ImportOptions {
  const body = table.rows.slice(table.headerRow + 1)
  let monthFirst = false
  let dayFirst = false
  let negative = false
  let positive = false
  for (const row of body) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(cellAt(row, map.date))
    if (m && Number(m[2]) > 12) monthFirst = true
    if (m && Number(m[1]) > 12) dayFirst = true
    const a = parseAmount(cellAt(row, map.amount))
    if (a && a.paise < 0) negative = true
    if (a && a.paise > 0) positive = true
  }
  return {
    monthFirst: monthFirst && !dayFirst,
    positiveIsFund: !table.own && map.type < 0 && map.debit < 0 && map.credit < 0 && negative && positive,
  }
}

const FUND_WORDS = /income|credit|money ?added|added|fund|deposit|salary|received|top.?up|refund|^cr\.?$|^in$/i
const EXPENSE_WORDS = /expense|debit|spen[dt]|paid|payment|withdraw|purchase|^dr\.?$|^out$/i

export interface RowError {
  row: number // 1-based row in the file
  message: string
}
export interface ParseResult {
  records: Rec[]
  errors: RowError[]
  empty: number
}

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export function parseRows(table: Table, map: Mapping, options: ImportOptions): ParseResult {
  const records: Rec[] = []
  const errors: RowError[] = []
  let empty = 0
  const mapped = new Set(Object.values(map).filter((i) => i >= 0))
  const idColumn = table.own ? OWN_HEADERS.indexOf('id') : -1

  for (let r = table.headerRow + 1; r < table.rows.length; r++) {
    const row = table.rows[r]
    if (!row.some((c) => c.trim())) {
      empty++
      continue
    }
    const fail = (message: string) => errors.push({ row: r + 1, message })

    const dateText = cellAt(row, map.date)
    if (!dateText) {
      fail(map.date < 0 ? 'Choose which column has the date' : 'Date is empty')
      continue
    }
    const date = parseDate(dateText, options.monthFirst)
    if (!date) {
      fail(`Could not read date "${dateText}"`)
      continue
    }
    const timeText = cellAt(row, map.time)
    let time = date.time
    if (timeText) {
      time = parseTime(timeText) ?? parseDate(timeText, options.monthFirst)?.time ?? null
      if (!time) {
        fail(`Could not read time "${timeText}"`)
        continue
      }
    }
    const t = time ?? { h: 12, m: 0, s: 0, offset: undefined } // missing time = 12:00 pm
    let ts = makeTs(date.y, date.m, date.d, t.h, t.m, t.s)
    if (t.offset !== undefined) ts += (330 - t.offset) * 60_000

    let type: RecordType
    let paise: number
    const debit = cellAt(row, map.debit)
    const credit = cellAt(row, map.credit)
    if (debit || credit) {
      const dash = /^[-–]+$/
      const d = debit ? parseAmount(debit) : null
      const c = credit ? parseAmount(credit) : null
      const bad = debit && !d && !dash.test(debit) ? debit : credit && !c && !dash.test(credit) ? credit : ''
      if (bad) {
        fail(`Could not read amount "${bad}"`)
        continue
      }
      if (d?.paise && c?.paise) {
        fail('Both debit and credit are filled')
        continue
      }
      type = c?.paise ? 'fund' : 'expense'
      paise = Math.abs(c?.paise || d?.paise || 0)
    } else {
      const text = cellAt(row, map.amount)
      if (!text) {
        fail(map.amount < 0 && map.debit < 0 && map.credit < 0 ? 'Choose which column has the amount' : 'Amount is empty')
        continue
      }
      const a = parseAmount(text)
      if (!a) {
        fail(`Could not read amount "${text}"`)
        continue
      }
      const word = cellAt(row, map.type)
      if (word && EXPENSE_WORDS.test(word)) type = 'expense'
      else if (word && FUND_WORDS.test(word)) type = 'fund'
      else if (a.mark) type = a.mark === 'cr' ? 'fund' : 'expense'
      else type = a.paise > 0 && options.positiveIsFund ? 'fund' : 'expense'
      paise = Math.abs(a.paise)
    }
    if (!paise) {
      fail('Amount is zero')
      continue
    }

    // our own files are restored character for character
    const text = (i: number) => (table.own ? unguard(row[i] ?? '') : cellAt(row, i))
    const custom: [string, string][] = []
    table.headers.forEach((header, i) => {
      if (mapped.has(i) || i === idColumn) return
      const value = text(i)
      if (!value) return
      const name = header.startsWith(CUSTOM) ? header.slice(CUSTOM.length) : header
      custom.push([name, value])
    })
    const note = map.note >= 0 ? text(map.note) : ''
    const category = map.category >= 0 ? text(map.category) : ''
    records.push({
      id: (idColumn >= 0 && row[idColumn]) || '',
      type,
      ts,
      paise,
      note,
      ...(category ? { category } : {}),
      ...(custom.length ? { custom: Object.fromEntries(custom) } : {}),
    })
  }
  return { records, errors, empty }
}

// ---- duplicates ----
export const contentKey = (r: Rec) =>
  JSON.stringify([
    r.type, r.ts, r.paise, r.note, r.category ?? '',
    Object.entries(r.custom ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)),
  ])

export interface ImportPlan {
  add: Rec[]
  update: Rec[] // same id, changed content
  duplicates: Rec[]
}

export function planImport(incoming: Rec[], existing: Rec[], mode: 'add' | 'replace', keepDuplicates = false): ImportPlan {
  const base = mode === 'add' ? existing : []
  const byId = new Map(base.map((r) => [r.id, contentKey(r)]))
  const contents = new Set(base.map(contentKey))
  const plan: ImportPlan = { add: [], update: [], duplicates: [] }
  const inFile = new Map<string, string>()
  for (const row of incoming) {
    const key = contentKey(row)
    // a copied row that was then edited keeps the old ID: import it as its own entry, never overwrite
    const reused = row.id !== '' && inFile.has(row.id) && inFile.get(row.id) !== key
    const rec = reused ? { ...row, id: '' } : row
    if (row.id && !reused) inFile.set(row.id, key)
    if (rec.id) {
      const known = byId.get(rec.id)
      if (known === undefined) plan.add.push(rec)
      else if (known === key) plan.duplicates.push(rec)
      else plan.update.push(rec)
      byId.set(rec.id, key)
    } else if (contents.has(key) && !keepDuplicates) plan.duplicates.push(rec)
    else {
      plan.add.push({ ...rec, id: newId() })
      contents.add(key)
    }
  }
  return plan
}

// ---- export ----
export function exportCSV(records: Rec[]): string {
  const names = [...new Set(records.flatMap((r) => Object.keys(r.custom ?? {})))]
  const rows = [...records]
    .sort((a, b) => a.ts - b.ts)
    .map((r) => [
      r.type === 'fund' ? 'money added' : 'expense',
      isoDate(r.ts),
      time24(r.ts),
      (r.paise / 100).toFixed(2),
      guard(r.note),
      guard(r.category ?? ''),
      r.id,
      ...names.map((n) => guard(r.custom && Object.hasOwn(r.custom, n) ? r.custom[n] : '')),
    ])
  return toCSV([[...OWN_HEADERS, ...names.map((n) => CUSTOM + n)], ...rows])
}

export const exportJSON = (records: Rec[], extra: { period: Period; name: string }) =>
  JSON.stringify({ app: 'expense-tracker', version: 1, ...extra, records }, null, 2)

export function parseJSON(text: string): ParseResult & { period?: Period; name?: string } {
  const data = JSON.parse(text.replace(/^\uFEFF/, ''))
  if (data?.app !== 'expense-tracker' || !Array.isArray(data.records)) throw new Error('Not an Expense Tracker backup')
  const records: Rec[] = []
  const errors: RowError[] = []
  data.records.forEach((r: Rec, i: number) => {
    const ok =
      r && typeof r.id === 'string' && (r.type === 'expense' || r.type === 'fund') &&
      Number.isFinite(r.ts) && Number.isSafeInteger(r.paise) && r.paise > 0 && typeof r.note === 'string'
    if (ok) records.push(r)
    else errors.push({ row: i + 1, message: 'Record is damaged' })
  })
  const iso = /^\d{4}-\d{2}-\d{2}$/
  const period = iso.test(data.period?.start) && iso.test(data.period?.end) ? (data.period as Period) : undefined
  return { records, errors, empty: 0, period, name: typeof data.name === 'string' ? data.name : undefined }
}
