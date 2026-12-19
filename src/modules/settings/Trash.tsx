import { Trash2 } from 'lucide-react'
import { fmtDay, dayOf } from '../../lib/dates'
import { inrExact } from '../../lib/money'
import { TABLE_NAMES, type TableName, type Tables } from '../../lib/types'
import { destroy, restore, TRASH_DAYS, useStore, type Row } from '../../db/store'
import { recordTitle } from '../../app/money-ui'
import { Empty, TopBar, usePaged } from '../../app/ui'
import { noteTitle } from '../notes/model'

const NAMES: Record<TableName, string> = {
  money: 'Money', notes: 'Notes', inbox: 'Inbox', tasks: 'Tasks', trips: 'Trips', tripItems: 'Itinerary', packing: 'Packing', bookings: 'Bookings',
}

const label = (table: TableName, row: Row<TableName>): string => {
  const r = row as never
  switch (table) {
    case 'money': return `${recordTitle(r as Tables['money'][number])} · ${inrExact((r as Tables['money'][number]).paise)}`
    case 'notes': return noteTitle(r)
    case 'trips': return (r as Tables['trips'][number]).name
    case 'bookings': return (r as Tables['bookings'][number]).provider
    case 'inbox':
    case 'packing': return (r as { text: string }).text
    default: return (r as { title: string }).title
  }
}

export default function Trash() {
  const { trash } = useStore()
  const groups = TABLE_NAMES.filter((t) => trash[t].length)
  return (
    <>
      <TopBar title="Trash" back="/settings" />
      <p className="text-sm text-muted">Items are removed after {TRASH_DAYS} days.</p>
      {!groups.length && <Empty icon={Trash2} title="Trash is empty" hint="Deleted things wait here for a while." />}
      {groups.map((table) => <Group key={table} table={table} />)}
    </>
  )
}

function Group({ table }: { table: TableName }) {
  const { trash } = useStore()
  const [rows, more] = usePaged([...(trash[table] as Row<TableName>[])].sort((a, b) => b.deletedAt! - a.deletedAt!), 30)
  return (
    <section className="mt-4">
      <h2 className="section-title">{NAMES[table]}</h2>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="py-2">
            <p className="truncate text-sm font-medium">{label(table, row)}</p>
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs text-muted">Deleted {fmtDay(dayOf(row.deletedAt!))}</span>
              <button className="min-h-11 px-2 text-sm font-semibold text-brand" onClick={() => void restore(table, row)}>Restore</button>
              <button className="min-h-11 px-2 text-sm font-semibold text-expense" onClick={() => window.confirm('Delete this forever?') && void destroy(table, row.id)}>Delete forever</button>
            </div>
          </li>
        ))}
      </ul>
      {more}
    </section>
  )
}
