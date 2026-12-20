// Money pieces used on several screens: category icons, the entry row and the add/edit sheet.
import { ArrowDownToLine, Car, Gamepad2, Receipt, ShoppingBag, Utensils, X, Zap, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { dayOf, fmtDateTime, fmtTime, fromInputs, inputTime, isoDate, nowSeconds, dayFromISO } from '../lib/dates'
import { newId } from '../lib/ids'
import { inrExact, toPaise } from '../lib/money'
import { fromForeign, tripStatus } from '../lib/trips'
import type { Rec } from '../lib/types'
import { getState, save, useStore } from '../db/store'
import { openEntry, remove, type EntryState } from './overlay'
import { Field, Sheet } from './ui'

export const CATEGORIES: { name: string; icon: LucideIcon; color: string; match: RegExp }[] = [
  { name: 'Food', icon: Utensils, color: '#b85c0c', match: /food|dining|lunch|dinner|breakfast|snack|tea|coffee|grocer/i },
  { name: 'Travel', icon: Car, color: '#1b6b45', match: /travel|transport|auto|cab|bus|metro|fuel|petrol/i },
  { name: 'Fun', icon: Gamepad2, color: '#d0431f', match: /fun|entertain|movie|game/i },
  { name: 'Shopping', icon: ShoppingBag, color: '#16834a', match: /shop|cloth/i },
  { name: 'Bills', icon: Zap, color: '#8f6a00', match: /bill|utilit|recharge|electric|rent/i },
  { name: 'Other', icon: Receipt, color: '#55625b', match: /other/i },
]
export const categoryStyle = (category?: string, note = '') =>
  CATEGORIES.find((c) => c.match.test(category || note)) ?? CATEGORIES[CATEGORIES.length - 1]

export const recordTitle = (r: Rec) => r.note || r.category || (r.type === 'fund' ? 'Money added' : 'Expense')
export const fundNote = () => (getState().data.money.some((r) => r.type === 'fund') ? 'Extra money' : 'Starting money')

export function RecordRow({ record, compact }: { record: Rec; compact?: boolean }) {
  const { data } = useStore()
  const trip = record.tripId ? data.trips.find((t) => t.id === record.tripId) : undefined
  const fund = record.type === 'fund'
  const style = categoryStyle(record.category, record.note)
  const Icon = fund ? ArrowDownToLine : style.icon
  const title = recordTitle(record)
  return (
    <li className="flex items-center gap-1">
      <button className="press flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left" onClick={() => openEntry({ type: record.type, editing: record })}>
        <span className="sr-only">Edit </span>
        <span className="grid flex-none place-items-center rounded-xl text-white" style={{ background: fund ? '#157a41' : style.color, width: compact ? 36 : 44, height: compact ? 36 : 44 }}>
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="flex items-center gap-1 overflow-hidden text-xs whitespace-nowrap text-muted">
            {compact ? fmtTime(record.ts) : fmtDateTime(record.ts)}
            {trip && <span className="tint-trips truncate rounded-full px-2">{trip.emoji} {trip.name}</span>}
            {!fund && record.countsInPlan === false && <span className="rounded-full border border-line px-2">Paid separately</span>}
          </span>
        </span>
        <span className={`flex-none text-sm font-semibold ${fund ? 'text-income' : 'text-expense'}`}>
          {fund ? '+' : '-'}
          {inrExact(record.paise)}
        </span>
      </button>
      <button className="grid size-11 flex-none place-items-center text-muted" onClick={() => void remove('money', title, record)} aria-label={`Delete ${title}`}>
        <X size={18} aria-hidden />
      </button>
    </li>
  )
}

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

export function EntrySheet({ state, onClose }: { state: EntryState; onClose(): void }) {
  const { data } = useStore()
  const { type, editing } = state
  const expense = type === 'expense'
  const now = Date.now()
  const activeTrip = data.trips.find((t) => tripStatus(t, now) === 'active')

  const [tripId, setTripId] = useState(editing ? (editing.tripId ?? '') : (state.tripId ?? (expense ? (activeTrip?.id ?? '') : '')))
  const trip = data.trips.find((t) => t.id === tripId)
  const [counts, setCounts] = useState<boolean | null>(editing ? editing.countsInPlan !== false : null)
  const countsInPlan = counts ?? trip?.countsInPlan ?? true

  const [amount, setAmount] = useState(editing ? String((editing.foreign?.amount ?? editing.paise / 100)) : (state.amount ?? ''))
  const [foreign, setForeign] = useState(Boolean(editing?.foreign))
  const rate = editing?.foreign?.rate ?? trip?.foreign?.rate
  const code = editing?.foreign?.code ?? trip?.foreign?.code
  const [note, setNote] = useState(editing?.note ?? state.note ?? '')
  const [category, setCategory] = useState(editing?.category ?? state.category ?? '')
  const [date, setDate] = useState(editing ? isoDate(editing.ts) : '')
  const [time, setTime] = useState(editing ? inputTime(editing.ts) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const typed = toPaise(amount)
  const useForeign = foreign && !!rate && !!code
  const paise = typed && useForeign ? fromForeign(typed, rate) : typed

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!paise) return setError('Enter an amount more than 0.')
    // imported rows may have no note, so editing them does not force one
    if (expense && !note.trim() && !(editing && !editing.note)) return setError('Say what it was for.')
    let ts = editing?.ts ?? nowSeconds()
    if (editing && (date !== isoDate(editing.ts) || time !== inputTime(editing.ts))) {
      if (!date || !time) return setError('Choose a date and time.')
      ts = fromInputs(date, time)
    }
    // a trip expense added after the trip is logged on its last day
    if (!editing && trip && dayOf(ts) > dayFromISO(trip.endDate) && state.tripId) ts = fromInputs(trip.endDate, inputTime(ts))
    setBusy(true)
    const ok = await save('money', {
      ...editing,
      id: editing?.id ?? newId(),
      type,
      ts,
      paise,
      note: note.trim() || (expense ? '' : tripId ? 'Trip money' : fundNote()),
      category: category || undefined,
      tripId: tripId || undefined,
      // money added for a trip is the trip's own, never part of the main money
      countsInPlan: tripId && (!expense || !countsInPlan) ? false : undefined,
      foreign: useForeign ? { code, amount: typed! / 100, rate } : undefined,
    })
    setBusy(false)
    if (ok) onClose()
    else setError('Could not save. Your entry is still here, please try again.')
  }

  const title = editing ? (expense ? 'Edit expense' : 'Edit money') : expense ? 'Add an expense' : trip ? `Add money for ${trip.name}` : 'Add money'
  const names = [...CATEGORIES.map((c) => c.name), ...(category && !CATEGORIES.some((c) => c.name === category) ? [category] : [])]

  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="flex gap-2">
          <Field label={useForeign ? `Amount (${code})` : 'Amount (₹)'} className="w-[120px] flex-none">
            <input className="field !text-xl font-bold" data-autofocus={editing ? undefined : true} inputMode="decimal" autoComplete="off" enterKeyHint="done" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label={expense ? 'What was it for?' : 'Note'} className="flex-1">
            <input className="field" maxLength={Math.max(80, editing?.note.length ?? 0)} enterKeyHint="done" placeholder={expense ? 'Lunch, auto, snacks…' : 'Starting money, from parents…'} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>

        {expense && (
          <>
            {!editing && (
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Quick add">
                {quickNotes(data.money).map((q) => (
                  <button type="button" key={q.note} className="chip" aria-pressed={note === q.note} onClick={() => { setNote(q.note); if (q.category) setCategory(q.category) }}>
                    {q.note}
                  </button>
                ))}
              </div>
            )}
            <p className="label mt-3">Category (optional)</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Category">
              {names.map((name) => {
                const Icon = CATEGORIES.find((c) => c.name === name)?.icon
                return (
                  <button type="button" key={name} className="chip justify-center !gap-1 !px-1 !text-[13px]" aria-pressed={category === name} onClick={() => setCategory(category === name ? '' : name)}>
                    {Icon && <Icon size={16} aria-hidden />}
                    <span className="truncate">{name}</span>
                  </button>
                )
              })}
            </div>
            {(data.trips.length > 0 || tripId) && (
              <Field label="Trip" className="mt-3">
                <select className="field" value={tripId} onChange={(e) => { setTripId(e.target.value); setCounts(null); setForeign(false) }}>
                  <option value="">No trip</option>
                  {data.trips.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
                </select>
              </Field>
            )}
            {trip && (
              <label className="mt-2 flex min-h-11 items-center justify-between gap-3 text-sm">
                Also take from my main money
                <input type="checkbox" className="check" checked={countsInPlan} onChange={(e) => setCounts(e.target.checked)} />
              </label>
            )}
            {rate && code && (
              <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
                Enter in {code}
                <input type="checkbox" className="check" checked={foreign} onChange={(e) => setForeign(e.target.checked)} />
              </label>
            )}
            {useForeign && paise && <p className="text-sm text-muted">≈ {inrExact(paise)} at rate {rate}</p>}
          </>
        )}

        {editing && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Field label="Date"><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Time"><input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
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
    </Sheet>
  )
}
