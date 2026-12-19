// Inbox triage: turn each raw capture into a note, task or expense with one tap.
import { Inbox as InboxIcon } from 'lucide-react'
import { dayOf, fmtTime, nowSeconds, relativeDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { parseCapture } from '../../lib/parse'
import type { InboxItem } from '../../lib/types'
import { destroy, restore, save, useStore } from '../../db/store'
import { categoryStyle } from '../../app/money-ui'
import { openEntry, remove, toast } from '../../app/overlay'
import { Empty, TopBar, useNow, usePaged } from '../../app/ui'
import { newTask } from '../tasks/model'
import { newNote } from './model'

async function convert(item: InboxItem, to: 'note' | 'task' | 'expense') {
  const p = parseCapture(item.text)
  const id = newId()
  let table: 'notes' | 'tasks' | 'money'
  if (to === 'expense') {
    if (!p.paise) return openEntry({ type: 'expense', note: item.text.slice(0, 80) })
    table = 'money'
    const style = categoryStyle('', p.text).name
    await save('money', { id, type: 'expense', ts: nowSeconds(), paise: p.paise, note: p.text || 'Expense', category: style === 'Other' ? undefined : style })
  } else if (to === 'task') {
    table = 'tasks'
    await save('tasks', newTask({ id, title: p.kind === 'task' ? p.text : item.text, dueAt: p.dueAt, hasTime: p.hasTime, priority: p.priority, person: p.person, tags: p.tags }))
  } else {
    table = 'notes'
    await save('notes', newNote({ id, body: item.text, tags: p.tags }))
  }
  await save('inbox', { ...item, deletedAt: Date.now() })
  toast(`Moved to ${to === 'note' ? 'Notes' : to === 'task' ? 'Tasks' : 'Money'}`, {
    label: 'Undo',
    run: () => {
      void destroy(table, id)
      void restore('inbox', item)
    },
  })
}

export default function Inbox() {
  const { data } = useStore()
  const today = dayOf(useNow())
  const items = [...data.inbox].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  const [rows, more] = usePaged(items, 30)

  return (
    <>
      <TopBar title={`Inbox${items.length ? ` (${items.length})` : ''}`} back="/notes" />
      {!items.length && <Empty icon={InboxIcon} module="inbox" title="All sorted 🎉" hint="New captures land here until you sort them." />}
      <ul className="space-y-4">
        {rows.map((item) => {
          const suggested = parseCapture(item.text).kind
          const best = suggested === 'expense' || suggested === 'task' ? suggested : 'note'
          return (
            <li key={item.id} className="slide-in">
              <div className="tint-inbox rounded-2xl p-3.5">
                <p className="line-clamp-4 break-words whitespace-pre-wrap text-ink">{item.text}</p>
                <p className="mt-1 text-xs text-muted">{relativeDay(dayOf(item.createdAt ?? 0), today)}, {fmtTime(item.createdAt ?? 0)}</p>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {(['note', 'task', 'expense'] as const).map((to) => (
                  <button key={to} className={`btn !min-h-11 !px-1 !text-[13px] capitalize ${best === to ? 'btn-primary' : 'btn-secondary'}`} onClick={() => void convert(item, to)}>
                    {to}
                  </button>
                ))}
                <button className="btn btn-danger !min-h-11 !px-1 !text-[13px]" onClick={() => void remove('inbox', 'capture', item)}>Delete</button>
              </div>
            </li>
          )
        })}
      </ul>
      {more}
    </>
  )
}
