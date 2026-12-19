import { Archive, ArrowUpDown, BookOpen, Copy, Inbox, Mail, MoreVertical, Pin, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { dayOf, relativeDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import type { Note } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { copyText } from '../../app/files'
import { remove, toast } from '../../app/overlay'
import { Empty, SearchButton, Sheet, TopBar, useNow, usePaged } from '../../app/ui'
import { journalTitle, newNote, noteTitle, plainText, TEMPLATES } from './model'

const FILTERS = [['all', 'All'], ['pinned', 'Pinned'], ['snippets', 'Snippets'], ['journal', 'Journal'], ['archive', 'Archive']] as const
const SORTS = { updated: 'Recently updated', created: 'Created', title: 'Title' }

export default function Notes() {
  const { data } = useStore()
  const navigate = useNavigate()
  const now = useNow()
  const today = dayOf(now)
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'all'
  const tag = params.get('tag') ?? ''
  const [sort, setSort] = useState<keyof typeof SORTS>('updated')
  const [menu, setMenu] = useState<Note | null>(null)

  const show = (next: { filter?: string; tag?: string }) =>
    setParams(Object.fromEntries(Object.entries({ filter, tag, ...next }).filter(([k, v]) => v && !(k === 'filter' && v === 'all'))), { replace: true })

  const tags = [...new Set(data.notes.flatMap((n) => n.tags))].sort()
  const list = data.notes
    .filter((n) => (filter === 'archive' ? n.archived : !n.archived))
    .filter((n) => filter !== 'pinned' || n.pinned)
    .filter((n) => filter !== 'snippets' || n.isSnippet)
    .filter((n) => filter !== 'journal' || n.tags.includes('journal'))
    .filter((n) => !tag || n.tags.includes(tag))
    .sort((a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      (sort === 'title' ? noteTitle(a).localeCompare(noteTitle(b)) : sort === 'created' ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
    )
  const [rows, more] = usePaged(list)

  async function create(patch: Partial<Note>) {
    const id = newId()
    if (await save('notes', newNote({ ...patch, id }))) void navigate(`/notes/${id}`)
  }
  function journal() {
    const title = journalTitle(now)
    const existing = data.notes.find((n) => n.title === title)
    if (existing) void navigate(`/notes/${existing.id}`)
    else void create({ title, tags: ['journal'], body: TEMPLATES.find(([n]) => n === 'Daily journal')![1] })
  }

  return (
    <>
      <TopBar title="Notes">
        <SearchButton />
        <Link className="round press relative" to="/notes/inbox" aria-label={`Inbox, ${data.inbox.length} to sort`}>
          <Inbox size={20} strokeWidth={1.5} aria-hidden />
          {data.inbox.length > 0 && <span className="badge badge-inbox absolute -top-1 -right-1">{data.inbox.length}</span>}
        </Link>
      </TopBar>

      <div className="chip-row" role="group" aria-label="Filter">
        {FILTERS.map(([id, label]) => (
          <button key={id} className="chip filter" aria-pressed={filter === id} onClick={() => show({ filter: id })}>{label}</button>
        ))}
        <Link className="chip" to="/notes/inbox">Inbox ({data.inbox.length})</Link>
      </div>
      {tags.length > 0 && (
        <div className="chip-row mt-2" role="group" aria-label="Tags">
          {tags.map((t) => (
            <button key={t} className="chip filter" aria-pressed={tag === t} onClick={() => show({ tag: tag === t ? '' : t })}>#{t}</button>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <button className="btn btn-primary !min-h-11 flex-1" onClick={() => void create(filter === 'snippets' ? { isSnippet: true } : {})}>
          <Plus size={18} aria-hidden /> {filter === 'snippets' ? 'New snippet' : 'Write a note'}
        </button>
        <button className="btn btn-secondary !min-h-11" onClick={journal}><BookOpen size={18} aria-hidden /> Journal</button>
        <span className="relative flex-none">
          <ArrowUpDown size={18} className="pointer-events-none absolute inset-0 m-auto" aria-hidden />
          <select className="field !min-h-11 !w-11 appearance-none !px-0 text-transparent" aria-label="Sort notes" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
            {Object.entries(SORTS).map(([v, label]) => <option key={v} value={v} className="text-ink">{label}</option>)}
          </select>
        </span>
      </div>

      {list.length === 0 ? (
        <Empty icon={StickyNote} module="notes" title={filter === 'all' && !tag ? 'Your notes live here' : 'Nothing here yet'} hint="Meetings, ideas, journal and reusable snippets." />
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-1">
          {rows.map((n, i) => (
            <li key={n.id}>
              {n.pinned && i === 0 && <p className="caps mb-1 text-muted">Pinned</p>}
              <div className={`card flex gap-1 !p-0 ${n.pinned ? 'border-l-4 !border-l-[#e0a100]' : ''}`}>
                <Link className="press block min-w-0 flex-1 p-3.5" to={`/notes/${n.id}`}>
                  <span className="flex items-center gap-1">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{noteTitle(n)}</span>
                    {n.pinned && <Pin size={14} className="flex-none text-muted" aria-label="Pinned" />}
                  </span>
                  <span className="line-clamp-2 text-[13px] break-words text-muted">{plainText(n.body)}</span>
                  <span className="mt-2 flex items-center gap-1 text-[11px]">
                    {n.tags.slice(0, 3).map((t) => <span key={t} className="tint-notes max-w-24 truncate rounded-full px-2 py-0.5">#{t}</span>)}
                    {n.tags.length > 3 && <span className="text-muted">+{n.tags.length - 3}</span>}
                    <span className="ml-auto flex-none text-muted">{relativeDay(dayOf(n.updatedAt ?? 0), today)}</span>
                  </span>
                </Link>
                <div className="flex flex-col justify-between">
                  <button className="grid size-11 place-items-center text-muted" aria-label={`Actions for ${noteTitle(n)}`} onClick={() => setMenu(n)}>
                    <MoreVertical size={18} aria-hidden />
                  </button>
                  {n.isSnippet && (
                    <>
                      <button className="grid size-11 place-items-center text-brand" aria-label={`Copy ${noteTitle(n)}`} onClick={async () => toast((await copyText(n.body)) ? 'Copied!' : 'Copy blocked')}>
                        <Copy size={18} aria-hidden />
                      </button>
                      <a className="grid size-11 place-items-center text-brand" aria-label={`Open ${noteTitle(n)} in mail app`} href={`mailto:?subject=${encodeURIComponent(noteTitle(n))}&body=${encodeURIComponent(n.body)}`}>
                        <Mail size={18} aria-hidden />
                      </a>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {more}

      {menu && (
        <Sheet title={noteTitle(menu)} onClose={() => setMenu(null)}>
          <div className="grid gap-2">
            {[
              [menu.pinned ? 'Unpin' : 'Pin', Pin, () => save('notes', { ...menu, pinned: !menu.pinned })],
              [menu.archived ? 'Unarchive' : 'Archive', Archive, () => save('notes', { ...menu, archived: !menu.archived })],
              ['Duplicate', Copy, () => save('notes', { ...menu, id: newId(), createdAt: undefined, pinned: false, title: `${noteTitle(menu)} (copy)` })],
              ['Delete', Trash2, () => remove('notes', 'note', menu)],
            ].map(([label, Icon, run]) => {
              const I = Icon as typeof Pin
              return (
                <button key={label as string} className={`btn ${label === 'Delete' ? 'btn-danger' : 'btn-secondary'}`} onClick={() => { void (run as () => unknown)(); setMenu(null) }}>
                  <I size={18} aria-hidden /> {label as string}
                </button>
              )
            })}
          </div>
        </Sheet>
      )}
    </>
  )
}
