import { inr } from '../../lib/money'
import { tripBudget, tripStatus } from '../../lib/trips'
import type { Trip } from '../../lib/types'
import { useStore } from '../../db/store'
import { categoryStyle, RecordRow } from '../../app/money-ui'
import { openEntry } from '../../app/overlay'
import { Progress, useNow, usePaged } from '../../app/ui'
import { Donut } from '../money/charts'
import { COLORS } from './TripForm'

export default function Budget({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const now = useNow()
  const b = tripBudget(trip, data.money, now)
  const entries = data.money.filter((r) => r.tripId === trip.id).sort((x, y) => y.ts - x.ts)
  const spends = entries.filter((r) => r.type === 'expense')
  const [rows, more] = usePaged(entries, 40)
  const groups = new Map<string, number>()
  for (const r of spends) groups.set(r.category || 'Other', (groups.get(r.category || 'Other') ?? 0) + r.paise)
  const slices = [...groups].map(([name, value]) => ({ name, value, color: categoryStyle(name).color })).sort((x, y) => y.value - x.value)

  const active = tripStatus(trip, now) === 'active'
  const over = b.budget > 0 && (b.left < 0 || (active && b.leftToday <= -50))
  const [label, amount] = !b.budget
    ? ['Spent on this trip', b.spent]
    : b.left < 0 ? ['Over your trip money by', -b.left]
    : active ? (b.leftToday <= -50 ? ["Over today's share by", -b.leftToday] : ['Left to spend today', Math.max(0, b.leftToday)])
    : b.remaining ? ['You can spend per day', b.perDay]
    : ['Money left over', b.left]

  return (
    <>
      <section className="rounded-[20px] p-5 text-[#10231a]" style={{ background: over ? '#ffd9d4' : (COLORS[trip.color] ?? COLORS.blue) }}>
        <p className="caps">{label}</p>
        <p className="mt-1 text-4xl font-extrabold break-all" data-testid="trip-amount">{inr(amount as number)}</p>
        {!b.budget && <p className="mt-1 text-sm">Add the money you have for this trip to see how much you can spend each day.</p>}
        {b.budget > 0 && (
          <>
            {b.remaining > 0 && b.left >= 0 && (
              <span className="my-2 inline-block rounded-full bg-white/70 px-3 py-1 text-xs font-medium" data-testid="trip-per-day">
                {active && `${inr(b.perDay)} per day · `}{b.remaining} {b.remaining === 1 ? 'day' : 'days'}{active ? '' : ' to cover'}
                {active && ` · spent ${inr(b.spentToday)} today`}
              </span>
            )}
            <div className="mt-2"><Progress value={b.spent} max={b.budget} label="Trip money used" light /></div>
          </>
        )}
      </section>
      <dl className="mt-3 grid grid-cols-3 divide-x divide-line text-center">
        {([['Trip money', b.budget ? inr(b.budget) : 'not set'], ['Spent', inr(b.spent)], ['Left', b.budget ? inr(b.left) : '–']] as const).map(([k, v]) => (
          <div key={k} className="min-w-0 px-1">
            <dd className="text-sm font-semibold break-all">{v}</dd>
            <dt className="text-[11px] text-muted">{k}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn btn-secondary" onClick={() => openEntry({ type: 'fund', tripId: trip.id })}>Add money</button>
        <button className="btn btn-primary" onClick={() => openEntry({ type: 'expense', tripId: trip.id })}>Add expense</button>
      </div>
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
      {!entries.length && <p className="mt-3 text-center text-sm text-muted">No expenses on this trip yet.</p>}
    </>
  )
}
