import { BookOpen, ListChecks, Map, NotebookPen, Ticket, Wallet } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { dayFromISO, dayOf, fmtDateTime, fmtDay, fmtWeekday, relativeDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { inr } from '../../lib/money'
import { tripBudget, tripStatus } from '../../lib/trips'
import type { Trip } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { openEntry } from '../../app/overlay'
import { Empty, Progress, Tile, useNow } from '../../app/ui'
import { newNote, noteTitle, TEMPLATES } from '../notes/model'

/** Open today's journal note for this trip, creating it from the day-log template. */
function useWriteToday(trip: Trip) {
  const { data } = useStore()
  const navigate = useNavigate()
  return async () => {
    const today = dayOf(Date.now())
    const title = `${trip.name} – ${fmtWeekday(today).replace(',', '')}`
    const existing = data.notes.find((n) => n.title === title)
    if (existing) return void navigate(`/notes/${existing.id}`)
    const id = newId()
    const body = TEMPLATES.find(([n]) => n === 'Trip day log')![1]
    if (await save('notes', newNote({ id, title, body, tags: ['journal'], links: [{ type: 'trip', id: trip.id }] }))) void navigate(`/notes/${id}`)
  }
}

export function Overview({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const now = useNow()
  const write = useWriteToday(trip)
  const booking = data.bookings.filter((b) => b.tripId === trip.id && b.startAt >= now).sort((a, b) => a.startAt - b.startAt)[0]
  const active = tripStatus(trip, now) === 'active'
  const day = dayOf(now) - dayFromISO(trip.startDate)
  const plan = data.tripItems.filter((i) => i.tripId === trip.id && i.dayIndex === day).sort((a, b) => a.order - b.order)
  const packing = data.packing.filter((p) => p.tripId === trip.id)
  const packed = packing.filter((p) => p.packed).length
  const b = tripBudget(trip, data.money, now)
  const card = 'card press flex items-center gap-3'

  return (
    <div className="space-y-3">
      <Link className={card} to={`/trips/${trip.id}/bookings`}>
        <Tile module="trips" icon={Ticket} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Next booking</span>
          <span className="block truncate text-sm font-semibold">{booking ? `${booking.provider} · ${fmtDateTime(booking.startAt)}` : 'No upcoming bookings'}</span>
        </span>
      </Link>
      {active && (
        <Link className={card} to={`/trips/${trip.id}/itinerary`}>
          <Tile module="trips" icon={Map} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">Today's plan</span>
            {plan.length ? plan.slice(0, 4).map((i) => <span key={i.id} className="block truncate text-sm font-semibold">{i.time ? `${i.time} · ` : ''}{i.title}</span>) : <span className="block text-sm font-semibold">Nothing planned today</span>}
          </span>
        </Link>
      )}
      <Link className={card} to={`/trips/${trip.id}/packing`}>
        <Tile module="trips" icon={ListChecks} />
        <span className="min-w-0 flex-1">
          <span className="mb-1 flex justify-between gap-2 text-sm font-semibold"><span>Packing</span><span>{packed} / {packing.length}</span></span>
          <Progress value={packed} max={packing.length} label="Packing progress" />
        </span>
      </Link>
      <Link className={card} to={`/trips/${trip.id}/budget`}>
        <Tile module="trips" icon={Wallet} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Trip money</span>
          <span className={`mb-1 block text-sm font-semibold ${b.budget && b.left < 0 ? 'text-expense' : ''}`}>
            {!b.budget ? (b.spent ? `${inr(b.spent)} spent` : 'Add money to see your per-day amount') : b.left < 0 ? `Over by ${inr(-b.left)}` : b.remaining ? `${inr(b.left)} left · ${inr(b.perDay)} per day` : `${inr(b.left)} left`}
          </span>
          {b.budget > 0 && <Progress value={b.spent} max={b.budget} over={b.left < 0} label="Budget used" />}
        </span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-secondary" onClick={() => openEntry({ type: 'expense', tripId: trip.id })}><Wallet size={18} aria-hidden /> Add expense</button>
        <button className="btn btn-secondary" onClick={() => void write()}><NotebookPen size={18} aria-hidden /> Write journal</button>
      </div>
      {trip.notesText && <p className="card text-sm break-words whitespace-pre-wrap">{trip.notesText}</p>}
    </div>
  )
}

export function Journal({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const today = dayOf(useNow())
  const write = useWriteToday(trip)
  const notes = data.notes
    .filter((n) => n.tags.includes('journal') && n.links.some((l) => l.type === 'trip' && l.id === trip.id))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))

  return (
    <>
      <button className="btn btn-primary w-full" onClick={() => void write()}>Write today's entry</button>
      {notes.length === 0 ? (
        <Empty icon={BookOpen} module="trips" title="No entries yet" hint="One page per day of the trip." />
      ) : (
        <ul className="mt-3 space-y-2">
          {notes.map((n) => (
            <li key={n.id}>
              <Link className="card press flex items-center gap-3 !p-3" to={`/notes/${n.id}`}>
                <span className="w-14 flex-none text-center">
                  <span className="block text-lg font-bold">{fmtDay(dayOf(n.createdAt ?? 0)).split(' ')[0]}</span>
                  <span className="block text-xs text-muted">{fmtDay(dayOf(n.createdAt ?? 0)).split(' ')[1]}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{noteTitle(n)}</span>
                  <span className="line-clamp-2 text-xs break-words text-muted">{n.body.replace(/\*/g, '')}</span>
                </span>
                <span className="sr-only">{relativeDay(dayOf(n.createdAt ?? 0), today)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
