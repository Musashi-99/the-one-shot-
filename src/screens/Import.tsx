import { FileUp } from 'lucide-react'
import { useMemo, useState, type ChangeEvent } from 'react'
import type { App } from '../context'
import { PageHeader, recordTitle } from '../components/ui'
import { fmtDateTime, fmtFull, dayOf } from '../lib/dates'
import {
  FIELDS, guessMapping, guessOptions, parseJSON, parseRows, planImport, readTable,
  type Field, type ImportOptions, type Mapping, type Table,
} from '../lib/importer'
import { inrExact } from '../lib/money'

const LABELS: Record<Field, string> = {
  date: 'Date', time: 'Time', amount: 'Amount', note: 'Note', category: 'Category',
  type: 'Type (expense / money added)', debit: 'Debit (money out)', credit: 'Credit (money in)',
}

type Source =
  | { kind: 'csv'; text: string; table: Table; map: Mapping; options: ImportOptions }
  | { kind: 'json'; data: ReturnType<typeof parseJSON> }

export default function Import({ app }: { app: App }) {
  const [source, setSource] = useState<Source | null>(null)
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'add' | 'replace'>('add')
  const [keepDuplicates, setKeepDuplicates] = useState(false)
  const [busy, setBusy] = useState(false)

  function csvSource(text: string, headerRow?: number): Source {
    const table = readTable(text, headerRow)
    const map = guessMapping(table)
    return { kind: 'csv', text, table, map, options: guessOptions(table, map) }
  }

  function load(text: string) {
    setError('')
    try {
      if (!text.trim()) return setError('There is nothing to import.')
      if (text.includes('\u0000') || text.startsWith('PK')) return setError('This looks like an Excel file. Save it as CSV first.')
      if (text.replace(/^\uFEFF/, '').trimStart().startsWith('{')) return setSource({ kind: 'json', data: parseJSON(text) })
      setSource(csvSource(text))
    } catch (e) {
      setError(`Could not read this file: ${(e as Error).message}`)
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 5_000_000) return setError('This file is larger than 5 MB.')
    const bytes = await file.arrayBuffer()
    // Excel sometimes saves CSV as UTF-16
    const [a, b] = new Uint8Array(bytes)
    const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8'
    load(new TextDecoder(encoding).decode(bytes))
  }

  const parsed = useMemo(
    () => (!source ? null : source.kind === 'json' ? source.data : parseRows(source.table, source.map, source.options)),
    [source],
  )
  const plan = useMemo(
    () => (parsed ? planImport(parsed.records, app.records, mode, keepDuplicates) : null),
    [parsed, app.records, mode, keepDuplicates],
  )

  const incoming = plan ? plan.add.length + plan.update.length : 0

  async function confirm() {
    if (!plan || !parsed) return
    if (
      mode === 'replace' && app.records.length > 0 &&
      !window.confirm(`Replace all: delete your ${app.records.length} current entries and keep only the ${incoming} from this import? This cannot be undone.`)
    ) return
    setBusy(true)
    const records = [...plan.add, ...plan.update]
    const ok = mode === 'replace' ? await app.replaceAll(records) : await app.save(records)
    setBusy(false)
    if (!ok) return setError('Could not save. Nothing was changed, please try again.')
    if (mode === 'replace' && source?.kind === 'json') {
      const { period, name } = source.data
      app.update({ ...(period ? { period } : {}), ...(name !== undefined ? { name } : {}) })
    }
    app.toast(`Imported ${incoming} ${incoming === 1 ? 'entry' : 'entries'}`)
    app.go('home')
  }

  const header = <PageHeader app={app} title={['Import', 'your data']} />

  if (!source || !parsed || !plan) {
    return (
      <>
        {header}
        <label className="btn btn-primary w-full cursor-pointer focus-within:outline-2">
          <FileUp size={20} aria-hidden /> Choose a .csv file
          <input type="file" className="sr-only" accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json" onChange={(e) => void pick(e)} />
        </label>
        <p className="my-3 text-center text-sm text-muted">or paste CSV text</p>
        <textarea className="field" rows={8} aria-label="CSV text" placeholder={'Date,Amount,Note\n15/12/2026,150,Lunch'} value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button className="btn btn-secondary mt-3 w-full" onClick={() => load(pasted)}>Read pasted text</button>
        {error && <p role="alert" className="mt-3 text-sm text-expense">{error}</p>}
      </>
    )
  }

  const setCsv = (patch: Partial<Extract<Source, { kind: 'csv' }>>) => source.kind === 'csv' && setSource({ ...source, ...patch })
  const skipped = parsed.errors.length + parsed.empty

  return (
    <>
      {header}

      {source.kind === 'csv' && (
        <section className="card">
          <h2 className="section-title mb-1">Match your columns</h2>
          <p className="mb-3 text-xs text-muted">Columns you don't match are kept as extra fields on each entry.</p>
          {!source.table.own && (
            <label className="mb-3 block">
              <span className="label">Header row</span>
              <select className="field" value={source.table.headerRow} onChange={(e) => setSource(csvSource(source.text, Number(e.target.value)))}>
                <option value={-1}>No header row</option>
                {source.table.rows.slice(0, 15).map((row, i) => (
                  <option key={i} value={i}>Row {i + 1}: {row.join(', ').slice(0, 40)}</option>
                ))}
              </select>
            </label>
          )}
          <div className="grid gap-2">
            {FIELDS.map((field) => (
              <label key={field} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-2">
                <span className="text-sm">{LABELS[field]}</span>
                <select className="field" value={source.map[field]} onChange={(e) => setCsv({ map: { ...source.map, [field]: Number(e.target.value) } })}>
                  <option value={-1}>—</option>
                  {source.table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          <label className="mt-3 block">
            <span className="label">Dates like 05/12/2026 mean</span>
            <select className="field" value={source.options.monthFirst ? 'm' : 'd'} onChange={(e) => setCsv({ options: { ...source.options, monthFirst: e.target.value === 'm' } })}>
              <option value="d">5 December (day first)</option>
              <option value="m">12 May (month first)</option>
            </select>
          </label>
          <label className="mt-2 flex min-h-11 items-center justify-between gap-3 text-sm">
            Positive amounts (without a type) are money added
            <input type="checkbox" className="size-6 flex-none accent-[#1b6b45]" checked={source.options.positiveIsFund} onChange={(e) => setCsv({ options: { ...source.options, positiveIsFund: e.target.checked } })} />
          </label>
        </section>
      )}

      <section className="card mt-3">
        <h2 className="section-title mb-2">Preview</h2>
        <div className="grid grid-cols-3 gap-2 text-center" data-testid="counts">
          {[['Will import', incoming], ['Skipped', skipped], ['Duplicates', plan.duplicates.length]].map(([label, n]) => (
            <div key={label} className="tile">
              <p className="text-xl font-bold">{n}</p>
              <p className="text-[11px] text-muted">{label}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {plan.add.filter((r) => r.type === 'expense').length} new expenses · {plan.add.filter((r) => r.type === 'fund').length} new money added
          {plan.update.length > 0 && ` · ${plan.update.length} existing entries will be updated`}
        </p>

        <ul className="mt-3 divide-y divide-line">
          {[...plan.add, ...plan.update].slice(0, 5).map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{recordTitle(r)}</span>
                <span className="block text-xs text-muted">{fmtDateTime(r.ts).replace(',', ` ${fmtFull(dayOf(r.ts)).slice(-4)},`)}</span>
              </span>
              <span className={`flex-none font-semibold ${r.type === 'fund' ? 'text-income' : 'text-expense'}`}>{r.type === 'fund' ? '+' : '-'}{inrExact(r.paise)}</span>
            </li>
          ))}
        </ul>

        {parsed.errors.length > 0 && (
          <div className="mt-3 rounded-xl bg-soft-red p-3 text-sm">
            <p className="font-semibold">{parsed.errors.length} {parsed.errors.length === 1 ? 'row' : 'rows'} will be skipped</p>
            <ul className="mt-1 max-h-48 overflow-y-auto break-words" tabIndex={0} aria-label="Row errors">
              {parsed.errors.slice(0, 100).map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
              {parsed.errors.length > 100 && <li>…and {parsed.errors.length - 100} more</li>}
            </ul>
          </div>
        )}
        {(plan.duplicates.length > 0 || keepDuplicates) && (
          <label className="mt-2 flex min-h-11 items-center justify-between gap-3 text-sm">
            Also import repeated rows (for files without IDs)
            <input type="checkbox" className="size-6 flex-none accent-[#1b6b45]" checked={keepDuplicates} onChange={(e) => setKeepDuplicates(e.target.checked)} />
          </label>
        )}
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Import mode">
        <button className="chip justify-center" aria-pressed={mode === 'add'} onClick={() => setMode('add')}>Add to existing</button>
        <button className="chip justify-center" aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>Replace all</button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-expense">{error}</p>}
      <button className="btn btn-primary mt-3 w-full" disabled={busy || incoming === 0} onClick={() => void confirm()}>
        Import {incoming} {incoming === 1 ? 'entry' : 'entries'}
      </button>
      <button className="btn mt-1 w-full text-muted" onClick={() => setSource(null)}>Choose another file</button>
    </>
  )
}
