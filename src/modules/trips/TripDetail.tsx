// One trip: header, then Overview · Itinerary · Packing · Bookings · Budget · Journal.
import { MoreHorizontal, Plane } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { dayFromISO, fmtDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { countdown } from '../../lib/trips'
import type { Trip } from '../../lib/types'
import { restore, save, softDelete, useStore } from '../../db/store'
import { toast } from '../../app/overlay'
import { Empty, Sheet, TopBar, useNow } from '../../app/ui'
import Bookings from './Bookings'
import Budget from './Budget'
import Itinerary from './Itinerary'
import { Journal, Overview } from './Overview'
import Packing from './Packing'
import TripForm from './TripForm'

const TABS = ['overview', 'itinerary', 'packing', 'bookings', 'budget', 'journal'] as const

export default function TripDetail() {
  const { id, tab = 'overview' } = useParams()
  const { data } = useStore()
  const navigate = useNavigate()
  const now = useNow()
  const [sheet, setSheet] = useState<'menu' | 'edit' | null>(null)
  const trip = data.trips.find((t) => t.id === id)

  if (!trip)
    return (
      <>
        <TopBar title="Trip" back="/trips" />
        <Empty icon={Plane} module="trips" title="Trip not found" hint="It may have been deleted." />
      </>
    )

  /** Copy the plan (itinerary and packing) into a new trip with the same dates. */
  async function duplicate(source: Trip) {
    const copy = newId()
    await save('trips', { ...source, id: copy, createdAt: undefined, name: `${source.name} (copy)` })
    await save('tripItems', ...data.tripItems.filter((i) => i.tripId === source.id).map((i) => ({ ...i, id: newId(), tripId: copy, booked: false, visitedAt: undefined })))
    await save('packing', ...data.packing.filter((i) => i.tripId === source.id).map((i) => ({ ...i, id: newId(), tripId: copy, packed: false })))
    setSheet(null)
    void navigate(`/trips/${copy}`)
  }

  async function removeTrip(target: Trip) {
    await softDelete('trips', target)
    void navigate('/trips', { replace: true })
    toast(`Deleted ${target.name}`, { label: 'Undo', run: () => void restore('trips', target) })
  }

  return (
    <>
      <TopBar title="Trip" back="/trips">
        <button className="round press" aria-label="Trip menu" onClick={() => setSheet('menu')}>
          <MoreHorizontal size={20} aria-hidden />
        </button>
      </TopBar>
      <div className="flex items-center gap-3">
        <span className="text-4xl" aria-hidden>{trip.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl leading-tight font-bold break-words">{trip.name}</h2>
          <p className="truncate text-sm text-muted">
            {trip.destination && `${trip.destination} · `}{fmtDay(dayFromISO(trip.startDate))} – {fmtDay(dayFromISO(trip.endDate))}
          </p>
        </div>
        <span className="tint-trips flex-none rounded-full px-3 py-1 text-xs font-medium">{countdown(trip, now)}</span>
      </div>

      <nav aria-label="Trip sections" className="segmented mt-4 overflow-x-auto">
        {TABS.map((t) => (
          <Link key={t} to={`/trips/${trip.id}${t === 'overview' ? '' : `/${t}`}`} replace aria-current={tab === t ? 'page' : undefined} className="!flex-none capitalize">
            {t === 'budget' ? 'money' : t === 'itinerary' ? 'places' : t}
          </Link>
        ))}
      </nav>

      <div key={tab} className="fade-in mt-4">
        {tab === 'itinerary' ? <Itinerary trip={trip} />
          : tab === 'packing' ? <Packing trip={trip} />
          : tab === 'bookings' ? <Bookings trip={trip} />
          : tab === 'budget' ? <Budget trip={trip} />
          : tab === 'journal' ? <Journal trip={trip} />
          : <Overview trip={trip} />}
      </div>

      {sheet === 'menu' && (
        <Sheet title={trip.name} onClose={() => setSheet(null)}>
          <div className="grid gap-2">
            <button className="btn btn-secondary" onClick={() => setSheet('edit')}>Edit trip</button>
            <button className="btn btn-secondary" onClick={() => void duplicate(trip)}>Duplicate as template</button>
            <button className="btn btn-danger" onClick={() => void removeTrip(trip)}>Delete trip</button>
          </div>
        </Sheet>
      )}
      {sheet === 'edit' && <TripForm trip={trip} onClose={() => setSheet(null)} />}
    </>
  )
}
