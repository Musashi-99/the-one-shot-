// Full-screen search across every module.
import { CheckSquare, Plane, Search, StickyNote, Wallet, X } from 'lucide-react'
import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { search, terms, type Group } from '../lib/search'
import { useStore } from '../db/store'
import { closeSearch } from './overlay'
import { Empty, Tile, type Module } from './ui'

const GROUPS: Record<Group, [Module, typeof Wallet]> = {
  Notes: ['notes', StickyNote], Tasks: ['tasks', CheckSquare], Trips: ['trips', Plane], Money: ['money', Wallet],
}
const RECENT = 'lh-searches'
const recent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT) ?? '[]')
  } catch {
    return []
  }
}

function Marked({ text, query }: { text: string; query: string }) {
  const words = terms(query).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!words.length) return text
  return text.split(new RegExp(`(${words.join('|')})`, 'ig')).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

export default function SearchOverlay() {
  const { data } = useStore()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Group | 'All'>('All')
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
    input.current!.focus()
    return () => el.close()
  }, [])

  const slow = useDeferredValue(query)
  const hits = search(data, slow).filter((h) => filter === 'All' || h.group === filter)
  const tags = [...new Set([...data.notes, ...data.tasks].flatMap((x) => x.tags))].slice(0, 12)

  function open(to: string) {
    const q = query.trim()
    if (q) localStorage.setItem(RECENT, JSON.stringify([q, ...recent().filter((r) => r !== q)].slice(0, 5)))
    closeSearch()
    void navigate(to)
  }

  return (
    <dialog ref={dialog} className="overlay" aria-label="Search" onCancel={closeSearch}>
      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search everything</span>
          <Search size={18} className="absolute top-[15px] left-3 text-muted" aria-hidden />
          <input ref={input} type="search" className="field !pl-10" placeholder="Search notes, tasks, trips, money" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button className="round press" onClick={closeSearch} aria-label="Close search">
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter">
        {(['All', 'Notes', 'Tasks', 'Trips', 'Money'] as const).map((f) => (
          <button key={f} className="chip filter flex-none" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>

      {!slow.trim() ? (
        <>
          {recent().length > 0 && <Chips title="Recent searches" items={recent()} pick={setQuery} />}
          {tags.length > 0 && <Chips title="Search by tag" items={tags.map((t) => `#${t}`)} pick={setQuery} />}
          <p className="mt-8 text-center text-sm text-muted">Try searching a tag, a place or an amount</p>
        </>
      ) : hits.length === 0 ? (
        <Empty icon={Search} title="Nothing found" hint="Try another word." />
      ) : (
        (Object.keys(GROUPS) as Group[]).map((group) => {
          const list = hits.filter((h) => h.group === group)
          const [module, Icon] = GROUPS[group]
          return (
            list.length > 0 && (
              <section key={group} className="mt-4">
                <h2 className="caps mb-1 text-muted">{group}</h2>
                <ul>
                  {list.map((h) => (
                    <li key={h.id}>
                      <button className="press flex min-h-14 w-full items-center gap-3 py-1 text-left" onClick={() => open(h.to)}>
                        <Tile module={module} icon={Icon} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium"><Marked text={h.title} query={slow} /></span>
                          <span className="block truncate text-xs text-muted"><Marked text={h.sub} query={slow} /></span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        })
      )}
    </dialog>
  )
}

function Chips({ title, items, pick }: { title: string; items: string[]; pick(v: string): void }) {
  return (
    <section className="mt-4">
      <h2 className="caps mb-2 text-muted">{title}</h2>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button key={item} className="chip" onClick={() => pick(item)}>{item}</button>
        ))}
      </div>
    </section>
  )
}
