import { Plane, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { dayFromISO, fmtDay } from '../../lib/dates'
import { inr } from '../../lib/money'
import { countdown, tripBudget, tripStatus, type TripStatus } from '../../lib/trips'
import { useStore } from '../../db/store'
import { Empty, Progress, SearchButton, Segmented, TopBar, useNow } from '../../app/ui'
import TripForm, { COLORS } from './TripForm'

export default function Trips() {
  const { data, settings } = useStore()
  const now = useNow()
  const count = (s: TripStatus) => data.trips.filter((t) => tripStatus(t, now) === s).length
  const [picked, setPicked] = useState<TripStatus | null>(null)
  const view = picked ?? (count('active') ? 'active' : 'upcoming')
  const [adding, setAdding] = useState(false)
  const trips = data.trips
    .filter((t) => tripStatus(t, now) === view)
    .sort((a, b) => (view === 'past' ? b.startDate.localeCompare(a.startDate) : a.startDate.localeCompare(b.startDate)))
  const money = (p: number) => (settings.hideAmounts ? '••••' : inr(p))

  return (
    <>
      <TopBar title="Trips">
        <SearchButton />
      </TopBar>
      <Segmented label="Trip status" value={view} options={[['upcoming', 'Upcoming'], ['active', 'Active'], ['past', 'Past']]} onChange={(v) => setPicked(v as TripStatus)} />

      {trips.length === 0 ? (
        <Empty icon={Plane} module="trips" title={data.trips.length ? `No ${view} trips` : 'Plan your first trip'} hint="Itinerary, packing, bookings and budget in one place.">
          <button className="btn btn-primary" onClick={() => setAdding(true)}>New trip</button>
        </Empty>
      ) : (
        <>
          <ul className="mt-4 space-y-3">
            {trips.map((trip) => {
              const b = tripBudget(trip, data.money, now)
              return (
                <li key={trip.id}>
                  <Link to={`/trips/${trip.id}`} className="press block rounded-[20px] p-4 text-[#10231a]" style={{ background: COLORS[trip.color] ?? COLORS.blue }}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-4xl leading-none" aria-hidden>{trip.emoji}</span>
                      <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-medium">{countdown(trip, now)}</span>
                    </span>
                    <span className="mt-2 block truncate text-lg font-bold">{trip.name}</span>
                    <span className="block truncate text-[13px]">
                      {trip.destination && `${trip.destination} · `}
                      {fmtDay(dayFromISO(trip.startDate))} – {fmtDay(dayFromISO(trip.endDate))}
                    </span>
                    <span className="mt-3 block">
                      {b.budget > 0 && <Progress value={b.spent} max={b.budget} label="Budget used" light />}
                      <span className="mt-1 block text-xs">{b.budget > 0 ? `${money(b.spent)} of ${money(b.budget)}` : `${money(b.spent)} spent`}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <button className="btn btn-primary mt-4 w-full" onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> New trip</button>
        </>
      )}
      {adding && <TripForm onClose={() => setAdding(false)} />}
    </>
  )
}
