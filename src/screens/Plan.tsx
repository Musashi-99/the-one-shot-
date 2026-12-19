import { ChevronDown, ChevronRight, Copy, Search, Send, Share2 } from 'lucide-react'
import { useState } from 'react'
import { copyText, type App } from '../context'
import { CATEGORIES, Empty, PageHeader, RecordRow } from '../components/ui'
import { dayOf, fmtDay, fmtWeekday } from '../lib/dates'
import { buildTree, inr, sum } from '../lib/money'
import { buildReport, whatsappLink } from '../lib/report'

// remembered until the page is reloaded
const opened = new Map<string, boolean>()

export default function Plan({ app }: { app: App }) {
  const { records, settings, now } = app
  const [, rerender] = useState(0)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [copied, setCopied] = useState('')
  const weeks = buildTree(records, settings.period, now)
  const report = buildReport(records, settings.period, now)
  const firstFundDay = Math.min(...records.filter((r) => r.type === 'fund').map((r) => dayOf(r.ts)))
  const searching = Boolean(query.trim() || category)
  const needle = query.trim().toLowerCase()

  const matches = (r: (typeof records)[number]) =>
    (!category || r.category === category) &&
    (!needle || [r.note, r.category ?? '', ...Object.values(r.custom ?? {})].some((v) => v.toLowerCase().includes(needle)))

  const isOpen = (key: string, fallback: boolean) => searching || (opened.get(key) ?? fallback)
  const toggle = (key: string, fallback: boolean) => {
    opened.set(key, !(opened.get(key) ?? fallback))
    rerender((n) => n + 1)
  }

  const categories = [...new Set([...CATEGORIES.map((c) => c.name), ...records.flatMap((r) => (r.type === 'expense' && r.category ? [r.category] : []))])]
  const found = records.filter((r) => r.type === 'expense' && matches(r))

  async function copy() {
    setCopied((await copyText(report)) ? 'Copied!' : 'Copy blocked')
    setTimeout(() => setCopied(''), 2500)
  }

  return (
    <>
      <PageHeader
        app={app}
        title={['Report', 'Card']}
        action={
          <a className="round press" href={whatsappLink(report)} target="_blank" rel="noopener noreferrer" aria-label="Share report on WhatsApp">
            <Share2 size={20} aria-hidden />
          </a>
        }
      />

      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search spends</span>
          <Search size={18} className="absolute top-3.5 left-3 text-muted" aria-hidden />
          <input type="search" className="field !pl-10" placeholder="Search spends…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className="field !w-32 flex-none" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {searching && (
        <p className="mt-2 text-sm text-muted" role="status">
          {found.length} {found.length === 1 ? 'spend' : 'spends'} · {inr(sum(found))}
        </p>
      )}

      <section className="mt-4">
        <h2 className="section-title">Week → Day → Spends</h2>
        <p className="mb-2 text-xs text-muted">Tap a week or day to open it. Each day shows what you spent and what was left of that day's limit.</p>

        {searching && found.length === 0 && <Empty icon={Search} title="Nothing found" hint="Try another word or category." />}

        {weeks.map((week) => {
          const days = searching ? week.days.filter((d) => d.items.some(matches)) : week.days
          if (searching && !days.length) return null
          const weekKey = `w${week.from}`
          const open = isOpen(weekKey, week.current)
          return (
            <div key={week.n} className="border-b border-line" data-testid={`week-${week.n}`}>
              <button className="flex min-h-14 w-full items-center gap-2 py-2 text-left" aria-expanded={open} onClick={() => toggle(weekKey, week.current)}>
                {open ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">Week {week.n}</span>
                  {week.current && <span className="ml-2 rounded-full bg-soft px-2 py-0.5 text-[11px] font-medium text-brand">this week</span>}
                  <span className="block text-xs text-muted">{fmtDay(week.from)} – {fmtDay(week.to)}</span>
                </span>
                <span className="flex-none text-right">
                  <span className="block font-semibold">{week.started ? inr(week.total) : '–'}</span>
                  <span className="block text-xs text-muted">{week.started ? 'spent' : `starts ${fmtDay(week.from)}`}</span>
                </span>
              </button>

              {open && (
                <div className="mb-2 ml-2 border-l border-line pl-3">
                  {!days.length && <p className="py-2 text-sm text-muted">Not started yet</p>}
                  {days.map((day) => {
                    const dayKey = `d${day.day}`
                    const today = day.day === dayOf(now)
                    const dayOpen = isOpen(dayKey, today)
                    const items = searching ? day.items.filter(matches) : day.items
                    return (
                      <div key={day.day}>
                        <button className="flex min-h-12 w-full items-center gap-2 py-1 text-left" aria-expanded={dayOpen} onClick={() => toggle(dayKey, today)}>
                          {dayOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
                          <span className="min-w-0 flex-1 text-sm font-medium">{fmtWeekday(day.day)}</span>
                          <span className="flex-none text-right">
                            <span className="block text-sm font-semibold">{inr(day.total)}</span>
                            {day.day >= firstFundDay && (
                              <span className={`block text-xs ${day.left < -50 ? 'text-expense' : 'text-income'}`}>
                                {day.left < -50 ? `over by ${inr(-day.left)}` : `left ${inr(Math.max(0, day.left))}`}
                              </span>
                            )}
                          </span>
                        </button>
                        {dayOpen && (
                          <div className="ml-2 border-l border-line pl-3">
                            {items.length ? (
                              <ul className="space-y-1">{items.map((r) => <RecordRow key={r.id} app={app} record={r} compact />)}</ul>
                            ) : (
                              <p className="py-2 text-sm text-muted">No spending</p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </section>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-secondary" onClick={copy}>
          <Copy size={18} aria-hidden /> <span aria-live="polite">{copied || 'Copy report'}</span>
        </button>
        <a className="btn btn-primary" href={whatsappLink(report)} target="_blank" rel="noopener noreferrer">
          <Send size={18} aria-hidden /> Send on WhatsApp
        </a>
      </div>
    </>
  )
}
