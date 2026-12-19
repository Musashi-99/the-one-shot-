// Search across everything. Personal data is small, so a plain scan is instant and needs no index.
import { dayOf, fmtDay } from './dates'
import { inrExact } from './money'
import type { Tables } from './types'

export type Group = 'Notes' | 'Tasks' | 'Trips' | 'Money'
export interface Hit {
  group: Group
  id: string
  to: string
  title: string
  sub: string
}

export const terms = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

export function search(data: Tables, query: string): Hit[] {
  const words = terms(query)
  if (!words.length) return []
  const hits: (Hit & { score: number })[] = []
  const add = (hit: Hit, ...rest: (string | undefined)[]) => {
    const title = hit.title.toLowerCase()
    const all = [title, hit.sub, ...rest].join(' \n ').toLowerCase()
    if (words.every((w) => all.includes(w))) hits.push({ ...hit, score: words.filter((w) => title.includes(w)).length })
  }
  const tags = (list: string[]) => list.map((t) => `#${t}`).join(' ')

  for (const n of data.notes)
    if (!n.deletedAt)
      add({ group: 'Notes', id: n.id, to: `/notes/${n.id}`, title: n.title || n.body.split('\n')[0] || 'Untitled', sub: n.body.slice(0, 80) }, n.body, tags(n.tags))
  for (const i of data.inbox)
    if (!i.deletedAt) add({ group: 'Notes', id: i.id, to: '/notes/inbox', title: i.text.slice(0, 80), sub: 'Inbox' })
  for (const t of data.tasks)
    if (!t.deletedAt)
      add(
        { group: 'Tasks', id: t.id, to: `/tasks?task=${t.id}`, title: t.title, sub: t.dueAt === undefined ? t.status : `Due ${fmtDay(dayOf(t.dueAt))}` },
        t.notes, t.person && `@${t.person}`, tags(t.tags),
      )
  for (const trip of data.trips) {
    if (trip.deletedAt) continue
    const inside = [
      ...data.tripItems.filter((i) => i.tripId === trip.id && !i.deletedAt).map((i) => `${i.title} ${i.place ?? ''} ${i.notes ?? ''}`),
      ...data.bookings.filter((b) => b.tripId === trip.id && !b.deletedAt).map((b) => `${b.provider} ${b.ref ?? ''} ${b.fromPlace ?? ''} ${b.toPlace ?? ''}`),
    ]
    add({ group: 'Trips', id: trip.id, to: `/trips/${trip.id}`, title: `${trip.emoji} ${trip.name}`, sub: trip.destination }, trip.notesText, ...inside)
  }
  for (const r of data.money)
    if (!r.deletedAt)
      add(
        { group: 'Money', id: r.id, to: `/money?entry=${r.id}`, title: r.note || r.category || (r.type === 'fund' ? 'Money added' : 'Expense'), sub: `${r.type === 'fund' ? '+' : '-'}${inrExact(r.paise)} · ${fmtDay(dayOf(r.ts))}` },
        r.category, String(r.paise / 100), ...Object.values(r.custom ?? {}),
      )
  return hits.sort((a, b) => b.score - a.score).slice(0, 60)
}
