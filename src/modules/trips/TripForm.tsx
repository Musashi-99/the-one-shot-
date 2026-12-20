import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { isoDay, dayOf, dayFromISO } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { toPaise } from '../../lib/money'
import type { Trip } from '../../lib/types'
import { save } from '../../db/store'
import { Field, Sheet } from '../../app/ui'

const EMOJIS = ['🏖️', '🏔️', '🏙️', '✈️', '🚆', '🛕', '🌴', '🏕️', '🎉', '💼', '🚗', '🌧️']
export const COLORS: Record<string, string> = {
  blue: '#1d4ed8', green: '#1b6b45', teal: '#0f6e6e', amber: '#8a5a00', plum: '#6b3a8a',
}

export default function TripForm({ trip, onClose }: { trip?: Trip; onClose(): void }) {
  const navigate = useNavigate()
  const today = dayOf(Date.now())
  const [form, setForm] = useState({
    name: trip?.name ?? '',
    destination: trip?.destination ?? '',
    emoji: trip?.emoji ?? EMOJIS[0],
    color: trip?.color ?? 'blue',
    startDate: trip?.startDate ?? isoDay(today),
    endDate: trip?.endDate ?? isoDay(today + 2),
    budget: trip?.budgetPaise ? String(trip.budgetPaise / 100) : '',
    notesText: trip?.notesText ?? '',
    countsInPlan: trip?.countsInPlan ?? false,
    code: trip?.foreign?.code ?? '',
    rate: trip?.foreign ? String(trip.foreign.rate) : '',
  })
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const set = (patch: Partial<typeof form>) => {
    setForm({ ...form, ...patch })
    setTouched(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Give the trip a name.')
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) return setError('The end date must be on or after the start date.')
    if (dayFromISO(form.endDate) - dayFromISO(form.startDate) > 90) return setError('A trip can be up to 90 days long.')
    const budgetPaise = form.budget.trim() ? toPaise(form.budget) : undefined
    if (budgetPaise === null) return setError('Enter the trip money as a number.')
    const rate = Number(form.rate)
    const id = trip?.id ?? newId()
    const ok = await save('trips', {
      ...trip,
      id,
      name: form.name.trim(),
      destination: form.destination.trim(),
      emoji: form.emoji,
      color: form.color,
      startDate: form.startDate,
      endDate: form.endDate,
      budgetPaise,
      notesText: form.notesText,
      countsInPlan: form.countsInPlan,
      foreign: form.code.trim() && rate > 0 ? { code: form.code.trim().toUpperCase(), rate } : undefined,
    })
    if (!ok) return
    onClose()
    if (!trip) void navigate(`/trips/${id}`)
  }

  return (
    <Sheet title={trip ? 'Edit trip' : 'New trip'} onClose={onClose} dirty={touched} full>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Trip name"><input className="field" data-autofocus={trip ? undefined : true} maxLength={60} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Destination"><input className="field" maxLength={60} value={form.destination} onChange={(e) => set({ destination: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Start date">
            <input type="date" className="field" value={form.startDate} onChange={(e) => set({ startDate: e.target.value, ...(form.endDate < e.target.value ? { endDate: e.target.value } : {}) })} />
          </Field>
          <Field label="End date"><input type="date" className="field" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Field>
        </div>
        <div>
          <p className="label">Icon</p>
          <div className="grid grid-cols-6 gap-1" role="group" aria-label="Icon">
            {EMOJIS.map((e) => (
              <button type="button" key={e} className="chip justify-center !px-0 !text-xl" aria-pressed={form.emoji === e} onClick={() => set({ emoji: e })}>{e}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="label">Colour</p>
          <div className="flex gap-2" role="group" aria-label="Colour">
            {Object.entries(COLORS).map(([name, color]) => (
              <button type="button" key={name} aria-label={name} aria-pressed={form.color === name} className="size-11 rounded-full border-4 border-card aria-pressed:outline-2 aria-pressed:outline-ink" style={{ background: color }} onClick={() => set({ color: name })} />
            ))}
          </div>
        </div>
        <Field label="Money for this trip (₹)"><input className="field" inputMode="decimal" value={form.budget} onChange={(e) => set({ budget: e.target.value })} /></Field>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
          Also take trip spending from my main money
          <input type="checkbox" className="check" checked={form.countsInPlan} onChange={(e) => set({ countsInPlan: e.target.checked })} />
        </label>
        <Field label="Notes"><textarea className="field" rows={2} value={form.notesText} onChange={(e) => set({ notesText: e.target.value })} /></Field>
        <details>
          <summary className="flex min-h-11 items-center text-sm font-medium text-brand">More options</summary>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Foreign currency code"><input className="field" maxLength={3} placeholder="THB" value={form.code} onChange={(e) => set({ code: e.target.value })} /></Field>
            <Field label="₹ per 1 unit"><input className="field" inputMode="decimal" placeholder="2.4" value={form.rate} onChange={(e) => set({ rate: e.target.value })} /></Field>
          </div>
        </details>
        <div className="sticky-save">
          {error && <p role="alert" className="mb-1 text-sm text-expense">{error}</p>}
          <button className="btn btn-primary w-full">Save trip</button>
        </div>
      </form>
    </Sheet>
  )
}
