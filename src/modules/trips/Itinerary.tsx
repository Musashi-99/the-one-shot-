import { Activity, ArrowDown, ArrowUp, BedDouble, Bus, MapPin, Navigation, Pencil, Plus, Shapes, Utensils } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { dayFromISO, dayOf, fmtWeekday } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { inr, toPaise } from '../../lib/money'
import { mapLink, readMapPaste } from '../../lib/places'
import { tripDays } from '../../lib/trips'
import type { ItemType, Trip, TripItem } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { remove } from '../../app/overlay'
import { Field, Progress, Segmented, Sheet, Tile, useNow } from '../../app/ui'

const TYPES: Record<ItemType, [string, typeof Bus, string]> = {
  stay: ['Stay', BedDouble, '#8a4fc0'],
  transport: ['Transport', Bus, '#2563eb'],
  food: ['Food', Utensils, '#b85c0c'],
  activity: ['Activity', Activity, '#16834a'],
  other: ['Other', Shapes, '#6b7280'],
}

export default function Itinerary({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const [editing, setEditing] = useState<{ item?: TripItem; day: number } | null>(null)
  const items = data.tripItems.filter((i) => i.tripId === trip.id)
  const count = tripDays(trip)
  const start = dayFromISO(trip.startDate)
  const today = dayOf(useNow()) - start // which day of the trip it is
  const [show, setShow] = useState('all')
  const visited = items.filter((i) => i.visitedAt).length
  // while travelling, today and the days ahead come first
  const days = Array.from({ length: count }, (_, d) => d)
  if (today > 0 && today < count) days.push(...days.splice(0, today))
  const quickDay = today >= 0 && today < count ? today : 0
  // items left over after the trip got shorter stay visible on the last day
  const dayList = (d: number) =>
    items.filter((i) => Math.min(i.dayIndex, count - 1) === d).sort((a, b) => a.order - b.order)

  async function move(list: TripItem[], index: number, by: number) {
    const next = [...list]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    await save('tripItems', ...next.map((item, order) => ({ ...item, order })))
  }

  return (
    <>
      <button className="btn btn-primary w-full" onClick={() => setEditing({ day: quickDay })}>
        <MapPin size={18} aria-hidden /> Add a place
      </button>
      {items.length > 0 && (
        <div className="my-3 space-y-2">
          <p className="text-sm font-semibold" data-testid="visited-count">{visited} of {items.length} {items.length === 1 ? 'place' : 'places'} visited</p>
          <Progress value={visited} max={items.length} label="Places visited" />
          <Segmented label="Show places" value={show} options={[['all', 'All'], ['todo', 'To visit'], ['done', 'Visited']]} onChange={setShow} />
        </div>
      )}
      {show !== 'all' && !items.some((i) => (show === 'done') === Boolean(i.visitedAt)) && (
        <p className="py-6 text-center text-sm text-muted">{show === 'done' ? 'Nothing ticked as visited yet.' : 'You have visited every place.'}</p>
      )}
      {days.map((d) => {
        const all = dayList(d)
        const list = show === 'all' ? all : all.filter((i) => (show === 'done') === Boolean(i.visitedAt))
        if (show !== 'all' && !list.length) return null
        return (
          <section key={d} className="mb-5">
            <h3 className="sticky-day">
              {d === today ? 'Today · ' : d === today + 1 ? 'Tomorrow · ' : ''}Day {d + 1} · {fmtWeekday(start + d)} <span className="font-normal text-muted">· {list.length} {list.length === 1 ? 'item' : 'items'}</span>
            </h3>
            <ol className="ml-1.5 border-l-2 border-line">
              {list.map((item, i) => {
                const [label, Icon, color] = TYPES[item.type] ?? TYPES.other
                const link = mapLink(item)
                return (
                  <li key={item.id} className="relative mb-2 pl-4">
                    <span className="absolute top-5 -left-1.5 size-2.5 rounded-full" style={{ background: color }} aria-hidden />
                    <div className="card !p-3">
                      <div className="flex items-start gap-2">
                        <Tile module="trips" icon={Icon} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium break-words">
                            {item.time && <span className="mr-2 text-[13px] font-semibold">{item.time}</span>}
                            {item.title}
                          </p>
                          <p className="text-xs text-muted">{label}{item.costPaise ? ` · about ${inr(item.costPaise)}` : ''}</p>
                          {item.notes && <p className="text-[13px] break-words whitespace-pre-wrap text-muted">{item.notes}</p>}
                        </div>
                        {item.booked && <span className="flex-none rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-income">Booked</span>}
                      </div>
                      {item.place && (
                        <p className="mt-1 flex items-center gap-1 text-[13px] text-muted">
                          <MapPin size={14} className="flex-none" aria-hidden />
                          <span className="min-w-0 truncate">{item.place}</span>
                        </p>
                      )}
                      {link && (
                        <a className="btn btn-secondary mt-2 w-full !min-h-11" href={link} target="_blank" rel="noopener noreferrer">
                          <Navigation size={16} aria-hidden /> Go<span className="sr-only"> to {item.title} in Maps</span>
                        </a>
                      )}
                      <div className="mt-1 flex items-center justify-end">
                        <label className="mr-auto flex min-h-11 items-center gap-2 text-sm font-medium">
                          <input type="checkbox" className="check" aria-label={`Visited ${item.title}`} checked={Boolean(item.visitedAt)} onChange={(e) => void save('tripItems', { ...item, visitedAt: e.target.checked ? Date.now() : undefined })} />
                          Visited
                        </label>
                        <button className="grid size-11 place-items-center text-muted disabled:opacity-30" disabled={show !== 'all' || i === 0} aria-label={`Move ${item.title} up`} onClick={() => void move(list, i, -1)}><ArrowUp size={18} aria-hidden /></button>
                        <button className="grid size-11 place-items-center text-muted disabled:opacity-30" disabled={show !== 'all' || i === list.length - 1} aria-label={`Move ${item.title} down`} onClick={() => void move(list, i, 1)}><ArrowDown size={18} aria-hidden /></button>
                        <button className="grid size-11 place-items-center text-muted" aria-label={`Edit ${item.title}`} onClick={() => setEditing({ item, day: d })}><Pencil size={16} aria-hidden /></button>
                      </div>
                    </div>
                  </li>
                )
              })}
              <li className="pl-4">
                <button className="btn w-full border border-dashed border-line !min-h-11 text-brand" onClick={() => setEditing({ day: d })}>
                  <Plus size={16} aria-hidden /> Add item<span className="sr-only"> to day {d + 1}</span>
                </button>
              </li>
            </ol>
          </section>
        )
      })}
      {editing && <ItemSheet trip={trip} item={editing.item} day={editing.day} next={dayList(editing.day).length} onClose={() => setEditing(null)} />}
    </>
  )
}

function ItemSheet({ trip, item, day, next, onClose }: { trip: Trip; item?: TripItem; day: number; next: number; onClose(): void }) {
  const [form, setForm] = useState({
    title: item?.title ?? '', time: item?.time ?? '', type: item?.type ?? ('activity' as ItemType), place: item?.place ?? '',
    notes: item?.notes ?? '', cost: item?.costPaise ? String(item.costPaise / 100) : '', booked: item?.booked ?? false, day,
    link: item?.mapUrl ?? '',
  })
  const [error, setError] = useState('')
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const pasted = readMapPaste(form.link)
    if (form.link.trim() && !pasted.url) return setError('That does not look like a map link. In Google Maps tap Share, then copy the link.')
    const title = form.title.trim() || pasted.name
    if (!title) return setError('Give the place a name.')
    const ok = await save('tripItems', {
      ...item,
      id: item?.id ?? newId(),
      tripId: trip.id,
      dayIndex: form.day,
      order: item && form.day === day ? item.order : form.day === day ? next : Date.now(),
      title,
      mapUrl: pasted.url,
      time: form.time || undefined,
      type: form.type,
      place: form.place.trim() || undefined,
      notes: form.notes.trim() || undefined,
      costPaise: toPaise(form.cost) ?? undefined,
      booked: form.booked,
    })
    if (ok) onClose()
  }

  return (
    <Sheet title={item ? 'Edit item' : 'Add to plan'} onClose={onClose} dirty={form.title !== (item?.title ?? '') || form.link !== (item?.mapUrl ?? '')}>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Google Maps link">
          <input className="field" data-autofocus={item ? undefined : true} autoComplete="off" placeholder="Paste from Maps → Share" value={form.link}
            onPaste={(e) => {
              const { url, name } = readMapPaste(e.clipboardData.getData('text'))
              if (!url) return
              e.preventDefault()
              set({ link: url, ...(name && !form.title.trim() ? { title: name } : {}) })
            }}
            onChange={(e) => {
              const { url, name } = readMapPaste(e.target.value)
              // a shared message often carries the name too: move it to the title
              set({ link: url && name ? url : e.target.value, ...(name && !form.title.trim() ? { title: name } : {}) })
            }} />
        </Field>
        <Field label="Title"><input className="field" value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Time (optional)"><input type="time" className="field" value={form.time} onChange={(e) => set({ time: e.target.value })} /></Field>
          <Field label="Type">
            <select className="field" value={form.type} onChange={(e) => set({ type: e.target.value as ItemType })}>
              {Object.entries(TYPES).map(([v, [label]]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Place"><input className="field" value={form.place} onChange={(e) => set({ place: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Estimated cost (₹)"><input className="field" inputMode="decimal" value={form.cost} onChange={(e) => set({ cost: e.target.value })} /></Field>
          <Field label="Day">
            <select className="field" value={form.day} onChange={(e) => set({ day: Number(e.target.value) })}>
              {Array.from({ length: tripDays(trip) }, (_, i) => <option key={i} value={i}>Day {i + 1}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Notes"><textarea className="field" rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        <label className="flex min-h-11 items-center justify-between text-sm">
          Booked
          <input type="checkbox" className="check" checked={form.booked} onChange={(e) => set({ booked: e.target.checked })} />
        </label>
        {error && <p role="alert" className="text-sm text-expense">{error}</p>}
        <button className="btn btn-primary w-full">Save</button>
        {item && <button type="button" className="btn w-full text-expense" onClick={() => { void remove('tripItems', 'item', item); onClose() }}>Delete</button>}
      </form>
    </Sheet>
  )
}
