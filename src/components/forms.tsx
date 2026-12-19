// Add / edit forms: the bottom sheet and the inline "Add money" form.
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { App, SheetState } from '../context'
import { isoDate, makeTs, nowSeconds, time24 } from '../lib/dates'
import { newId } from '../lib/importer'
import { toPaise } from '../lib/money'
import type { Rec } from '../lib/types'
import { CATEGORIES } from './ui'

const defaultFundNote = (records: Rec[]) => (records.some((r) => r.type === 'fund') ? 'Extra money' : 'Starting money')

/** The user's most used notes, padded with common ones. */
export function quickNotes(records: Rec[]) {
  const counts = new Map<string, { n: number; category?: string }>()
  for (const r of records) {
    if (r.type !== 'expense' || !r.note || r.note.length > 24) continue
    const entry = counts.get(r.note) ?? { n: 0 }
    counts.set(r.note, { n: entry.n + 1, category: r.category ?? entry.category })
  }
  const top = [...counts].sort((a, b) => b[1].n - a[1].n).map(([note, v]) => ({ note, category: v.category }))
  for (const [note, category] of [['Lunch', 'Food'], ['Auto', 'Travel'], ['Tea', 'Food'], ['Snacks', 'Food']])
    if (top.length < 4 && !top.some((t) => t.note.toLowerCase() === note.toLowerCase())) top.push({ note, category })
  return top.slice(0, 4)
}

export function MoneyForm({ app }: { app: App }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const amountRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const paise = toPaise(amount)
    if (!paise) return setError('Enter an amount more than 0.')
    const ok = await app.save([
      { id: newId(), type: 'fund', ts: nowSeconds(), paise, note: note.trim() || defaultFundNote(app.records) },
    ])
    if (!ok) return
    setAmount('')
    setNote('')
    setError('')
    amountRef.current?.focus()
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex gap-2">
        <label className="w-[120px] flex-none">
          <span className="label">Amount (₹)</span>
          <input ref={amountRef} className="field" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="min-w-0 flex-1">
          <span className="label">Note</span>
          <input className="field" maxLength={80} placeholder="Starting money, from parents…" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-expense">{error}</p>}
      <button className="btn btn-primary mt-3 w-full">Add money</button>
      <p className="mt-2 text-xs text-muted">Each time you get more money, add it here. Your daily allowance adjusts automatically.</p>
    </form>
  )
}

export function EntrySheet({ app, state, onClose }: { app: App; state: SheetState; onClose(): void }) {
  const { type, editing } = state
  const expense = type === 'expense'
  const [amount, setAmount] = useState(editing ? String(editing.paise / 100) : '')
  const [note, setNote] = useState(editing?.note ?? state.note ?? '')
  const [category, setCategory] = useState(editing?.category ?? state.category ?? '')
  const [date, setDate] = useState(editing ? isoDate(editing.ts) : '')
  const [time, setTime] = useState(editing ? time24(editing.ts).slice(0, 5) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)

  // layout effect so focus stays inside the tap gesture and the keypad opens
  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
    if (!editing) amountRef.current!.focus()
  }, [editing])

  // keep the sheet above the on-screen keyboard
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const fit = () => {
      const keyboard = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      if (dialog.current) dialog.current.style.marginBottom = `${keyboard}px`
    }
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const paise = toPaise(amount)
    if (!paise) return setError('Enter an amount more than 0.')
    // imported rows may have no note, so editing them does not force one
    if (expense && !note.trim() && !(editing && !editing.note)) return setError('Say what it was for.')
    let ts = editing?.ts ?? nowSeconds()
    if (editing && (date !== isoDate(editing.ts) || time !== time24(editing.ts).slice(0, 5))) {
      if (!date || !time) return setError('Choose a date and time.')
      const [y, m, d] = date.split('-').map(Number)
      const [h, min] = time.split(':').map(Number)
      ts = makeTs(y, m, d, h, min)
    }
    setBusy(true)
    const ok = await app.save([
      {
        id: editing?.id ?? newId(),
        type,
        ts,
        paise,
        note: note.trim() || (expense ? '' : defaultFundNote(app.records)),
        ...(category ? { category } : {}),
        ...(editing?.custom ? { custom: editing.custom } : {}),
      },
    ])
    setBusy(false)
    if (ok) onClose()
    else setError('Could not save. Your entry is still here, please try again.')
  }

  const title = editing ? (expense ? 'Edit expense' : 'Edit money') : expense ? 'Add an expense' : 'Add money'

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={onClose} onClick={(e) => e.target === dialog.current && e.clientY < dialog.current.getBoundingClientRect().top && onClose()}>
      <form onSubmit={submit} noValidate>
        <div className="mb-3 flex items-center justify-between">
          <h2 id="sheet-title" className="section-title">{title}</h2>
          <button type="button" className="round" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="flex gap-2">
          <label className="w-[120px] flex-none">
            <span className="label">Amount (₹)</span>
            <input ref={amountRef} className="field !text-xl font-bold" inputMode="decimal" autoComplete="off" enterKeyHint="done" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="min-w-0 flex-1">
            <span className="label">{expense ? 'What was it for?' : 'Note'}</span>
            <input
              className="field"
              maxLength={Math.max(80, editing?.note.length ?? 0)}
              enterKeyHint="done"
              placeholder={expense ? 'Lunch, auto, snacks…' : 'Starting money, from parents…'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {expense && (
          <>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Quick add">
              {quickNotes(app.records).map((q) => (
                <button
                  type="button"
                  key={q.note}
                  className="chip"
                  aria-pressed={note === q.note}
                  onClick={() => {
                    setNote(q.note)
                    if (q.category) setCategory(q.category)
                  }}
                >
                  {q.note}
                </button>
              ))}
            </div>
            <p className="label mt-3">Category (optional)</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Category">
              {[...CATEGORIES.map((c) => c.name), ...(category && !CATEGORIES.some((c) => c.name === category) ? [category] : [])].map((name) => {
                const Icon = CATEGORIES.find((c) => c.name === name)?.icon
                return (
                  <button type="button" key={name} className="chip justify-center !gap-1 !px-1 !text-[13px]" aria-pressed={category === name} onClick={() => setCategory(category === name ? '' : name)}>
                    {Icon && <Icon size={16} aria-hidden />}
                    <span className="truncate">{name}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {editing && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label>
              <span className="label">Date</span>
              <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              <span className="label">Time</span>
              <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
        )}
        {editing?.custom && (
          <dl className="mt-3 text-xs text-muted">
            {Object.entries(editing.custom).map(([key, value]) => (
              <div key={key} className="flex gap-2">
                <dt className="font-semibold">{key}:</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {error && <p role="alert" className="mt-3 text-sm text-expense">{error}</p>}
        <button className="btn btn-primary mt-4 w-full" disabled={busy}>
          {editing ? 'Save changes' : expense ? 'Add expense' : 'Add money'}
        </button>
        {!editing && <p className="mt-2 text-center text-xs text-muted">Date and time are saved automatically.</p>}
      </form>
    </dialog>
  )
}
