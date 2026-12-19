import { inr } from '../../lib/money'
import { tripBudget } from '../../lib/trips'
import type { Trip } from '../../lib/types'
import { useStore } from '../../db/store'
import { categoryStyle, RecordRow } from '../../app/money-ui'
import { openEntry } from '../../app/overlay'
import { Progress, useNow, usePaged } from '../../app/ui'
import { Donut } from '../money/charts'
import { COLORS } from './TripForm'

export default function Budget({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const b = tripBudget(trip, data.money, useNow())
  const spends = data.money.filter((r) => r.type === 'expense' && r.tripId === trip.id).sort((x, y) => y.ts - x.ts)
  const [rows, more] = usePaged(spends, 40)
  const groups = new Map<string, number>()
  for (const r of spends) groups.set(r.category || 'Other', (groups.get(r.category || 'Other') ?? 0) + r.paise)
  const slices = [...groups].map(([name, value]) => ({ name, value, color: categoryStyle(name).color })).sort((x, y) => y.value - x.value)

  return (
    <>
      <section className="rounded-[20px] p-5 text-white" style={{ background: b.budget && b.left < 0 ? '#9c3023' : (COLORS[trip.color] ?? COLORS.blue) }}>
        <p className="caps">{!b.budget ? 'Spent on this trip' : b.left < 0 ? 'Over budget by' : 'Left'}</p>
        <p className="mt-1 text-4xl font-extrabold break-all">{inr(b.budget ? Math.abs(b.left) : b.spent)}</p>
        {b.budget > 0 && (
          <>
            {b.remaining > 0 && b.left > 0 && <span className="my-2 inline-block rounded-full bg-black/25 px-3 py-1 text-xs font-medium">{inr(b.perDay)} per day · {b.remaining} {b.remaining === 1 ? 'day' : 'days'}</span>}
            <div className="mt-2"><Progress value={b.spent} max={b.budget} label="Budget used" light /></div>
          </>
        )}
      </section>
      <dl className="mt-3 grid grid-cols-3 divide-x divide-line text-center">
        {([['Budget', b.budget ? inr(b.budget) : 'not set'], ['Spent', inr(b.spent)], ['Left', b.budget ? inr(b.left) : '–']] as const).map(([k, v]) => (
          <div key={k} className="min-w-0 px-1">
            <dd className="text-sm font-semibold break-all">{v}</dd>
            <dt className="text-[11px] text-muted">{k}</dt>
          </div>
        ))}
      </dl>
      <button className="btn btn-primary mt-3 w-full" onClick={() => openEntry({ type: 'expense', tripId: trip.id })}>Add trip expense</button>
      {slices.length > 0 && (
        <div className="mt-4 flex items-center gap-3">
          <div className="w-32 flex-none"><Donut slices={slices} total={b.spent} /></div>
          <ul className="min-w-0 flex-1 space-y-1 text-sm">
            {slices.slice(0, 5).map((s) => (
              <li key={s.name} className="flex items-center gap-2">
                <span className="size-2.5 flex-none rounded-full" style={{ background: s.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="font-semibold">{inr(s.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-3 space-y-1">{rows.map((r) => <RecordRow key={r.id} record={r} />)}</ul>
      {more}
      {!spends.length && <p className="mt-3 text-center text-sm text-muted">No expenses on this trip yet.</p>}
    </>
  )
}
