import { BedDouble, Bus, Pencil, Plane, Ticket, TrainFront } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { fmtDateTime, fromInputs, inputTime, isoDate } from '../../lib/dates'
import { newId } from '../../lib/ids'
import type { Booking, BookingKind, Trip } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { remove } from '../../app/overlay'
import { Empty, Field, Sheet, Tile, useNow } from '../../app/ui'

const KINDS: Record<BookingKind, [string, typeof Bus]> = {
  flight: ['Flight', Plane], train: ['Train', TrainFront], bus: ['Bus', Bus], hotel: ['Hotel', BedDouble], other: ['Other', Ticket],
}
const at = (ts?: number) => (ts === undefined ? '' : `${isoDate(ts)}T${inputTime(ts)}`)
const parse = (value: string) => (value ? fromInputs(value.slice(0, 10), value.slice(11, 16)) : undefined)

export default function Bookings({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const now = useNow()
  const [editing, setEditing] = useState<{ booking?: Booking } | null>(null)
  const list = data.bookings.filter((b) => b.tripId === trip.id).sort((a, b) => a.startAt - b.startAt)

  return (
    <>
      <p className="mb-3 text-xs text-muted">Don't store passport or card numbers here.</p>
      {list.length === 0 && <Empty icon={Ticket} module="trips" title="No bookings yet" hint="Flights, trains, buses and hotels, sorted by time." />}
      <ul className="space-y-3">
        {list.map((b) => {
          const [label, Icon] = KINDS[b.kind] ?? KINDS.other
          return (
            <li key={b.id} className="card">
              <div className="flex items-center gap-2">
                <Tile module="trips" icon={Icon} size={36} />
                <span className="min-w-0 flex-1 truncate font-semibold">{b.provider}</span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold">{(b.endAt ?? b.startAt) < now ? 'Done' : 'Upcoming'}</span>
                <button className="grid size-11 place-items-center text-muted" aria-label={`Edit ${b.provider}`} onClick={() => setEditing({ booking: b })}><Pencil size={16} aria-hidden /></button>
              </div>
              {(b.fromPlace || b.toPlace) && <p className="mt-2 text-base font-semibold break-words">{[b.fromPlace, b.toPlace].filter(Boolean).join(' → ')}</p>}
              <p className="text-sm text-muted">{fmtDateTime(b.startAt)}{b.endAt ? ` → ${fmtDateTime(b.endAt)}` : ''}</p>
              <div className="mt-2 border-t border-dashed border-line pt-2 text-sm">
                <p>{label}{b.ref ? <> · Ref <span className="font-mono font-semibold break-all">{b.ref}</span></> : ''}</p>
                {b.notes && <p className="break-words whitespace-pre-wrap text-muted">{b.notes}</p>}
              </div>
            </li>
          )
        })}
      </ul>
      <button className="btn btn-primary mt-3 w-full" onClick={() => setEditing({})}>Add booking</button>
      {editing && <BookingSheet trip={trip} booking={editing.booking} onClose={() => setEditing(null)} />}
    </>
  )
}

function BookingSheet({ trip, booking, onClose }: { trip: Trip; booking?: Booking; onClose(): void }) {
  const [form, setForm] = useState({
    kind: booking?.kind ?? ('train' as BookingKind), provider: booking?.provider ?? '', ref: booking?.ref ?? '',
    fromPlace: booking?.fromPlace ?? '', toPlace: booking?.toPlace ?? '', start: booking ? at(booking.startAt) : `${trip.startDate}T09:00`,
    end: at(booking?.endAt), notes: booking?.notes ?? '',
  })
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const startAt = parse(form.start)
    if (!form.provider.trim()) return setError('Say who the booking is with.')
    if (startAt === undefined) return setError('Choose the start date and time.')
    const ok = await save('bookings', {
      ...booking,
      id: booking?.id ?? newId(),
      tripId: trip.id,
      kind: form.kind,
      provider: form.provider.trim(),
      ref: form.ref.trim() || undefined,
      fromPlace: form.fromPlace.trim() || undefined,
      toPlace: form.toPlace.trim() || undefined,
      startAt,
      endAt: parse(form.end),
      notes: form.notes.trim() || undefined,
    })
    if (ok) onClose()
  }

  return (
    <Sheet title={booking ? 'Edit booking' : 'New booking'} onClose={onClose} dirty={form.provider !== (booking?.provider ?? '')} full>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Kind">
          <select className="field" value={form.kind} onChange={(e) => set({ kind: e.target.value as BookingKind })}>
            {Object.entries(KINDS).map(([v, [label]]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </Field>
        <Field label="Provider"><input className="field" data-autofocus={booking ? undefined : true} placeholder="IndiGo, IRCTC, hotel name…" value={form.provider} onChange={(e) => set({ provider: e.target.value })} /></Field>
        <Field label="Reference / PNR"><input className="field" value={form.ref} onChange={(e) => set({ ref: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="From"><input className="field" value={form.fromPlace} onChange={(e) => set({ fromPlace: e.target.value })} /></Field>
          <Field label="To"><input className="field" value={form.toPlace} onChange={(e) => set({ toPlace: e.target.value })} /></Field>
        </div>
        <Field label="Starts"><input type="datetime-local" className="field" value={form.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="Ends (optional)"><input type="datetime-local" className="field" value={form.end} onChange={(e) => set({ end: e.target.value })} /></Field>
        <Field label="Notes"><textarea className="field" rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        {error && <p role="alert" className="text-sm text-expense">{error}</p>}
        <button className="btn btn-primary w-full">Save</button>
        {booking && <button type="button" className="btn w-full text-expense" onClick={() => { void remove('bookings', 'booking', booking); onClose() }}>Delete</button>}
      </form>
    </Sheet>
  )
}
