// Money tab: hero, totals, per-day card, actions, Week → Day → Spends and Money I have.
import { ChartColumn, ChevronDown, ChevronRight, Copy, Plus, Search, Send, Share2, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { dayOf, fmtDay, fmtWeekday, nowSeconds } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { buildTree, inr, inrExact, spanOf, sum, summarize, toPaise } from '../../lib/money'
import { buildReport, whatsappLink } from '../../lib/report'
import type { Rec } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { copyText } from '../../app/files'
import { CATEGORIES, fundNote, RecordRow } from '../../app/money-ui'
import { openEntry, toast } from '../../app/overlay'
import { PlanForm } from '../../app/PlanForm'
import { Empty, Field, Progress, SearchButton, SettingsButton, Sheet, TopBar, useNow, usePaged } from '../../app/ui'

// remembered until the page is reloaded
const opened = new Map<string, boolean>()

export default function Money() {
  const { data, settings } = useStore()
  const now = useNow()
  const [params] = useSearchParams()
  const entry = params.get('entry')
  const records = data.money
  const plan = settings.dailyPlan
  const period = plan ?? spanOf(records, now)
  const s = summarize(records, period, now)
  const weeks = buildTree(records, period, now)
  const report = buildReport(records, plan, now)
  const [planning, setPlanning] = useState(false)
  const hidden = settings.hideAmounts
  const money = (p: number) => (hidden ? '••••' : inr(p))
  const over = s.hasFunds && (plan ? s.leftToday <= -50 : s.leftOverall < 0)
  const funds = records.filter((r) => r.type === 'fund' && !r.tripId) // trip money lives on the trip.sort((a, b) => b.ts - a.ts)
  const [fundRows, moreFunds] = usePaged(funds, 30)

  const [, rerender] = useState(0)
  const [query, setQuery] = useState(() => {
    const found = entry ? records.find((r) => r.id === entry) : undefined
    return found?.type === 'expense' ? found.note : ''
  })
  const [category, setCategory] = useState('')
  const [fundsOpen, setFundsOpen] = useState<boolean | null>(null)
  const searching = Boolean(query.trim() || category)
  const needle = query.trim().toLowerCase()
  const firstFundDay = Math.min(...funds.map((r) => dayOf(r.ts)))

  const matches = (r: Rec) =>
    (!category || r.category === category) &&
    (!needle || [r.note, r.category ?? '', ...Object.values(r.custom ?? {})].some((v) => v.toLowerCase().includes(needle)))
  const isOpen = (key: string, fallback: boolean) => searching || (opened.get(key) ?? fallback)
  const toggle = (key: string, fallback: boolean) => {
    opened.set(key, !(opened.get(key) ?? fallback))
    rerender((n) => n + 1)
  }
  const categories = [...new Set([...CATEGORIES.map((c) => c.name), ...records.flatMap((r) => (r.type === 'expense' && r.category ? [r.category] : []))])]
  const found = records.filter((r) => r.type === 'expense' && matches(r))
  const separate = records.filter((r) => r.type === 'expense' && r.countsInPlan === false)

  return (
    <>
      <TopBar title="Money">
        <SearchButton />
        <SettingsButton />
      </TopBar>

      <section className={`hero ${over ? 'over' : ''}`} data-testid="hero">
        <Wallet className="pointer-events-none absolute -right-5 -bottom-4 size-32 rotate-[-12deg] text-current opacity-10" strokeWidth={1.25} aria-hidden />
        <div className="relative">
          <h2 className="caps">{!s.hasFunds ? 'Get started' : !plan ? (over ? 'Spent more than you had by' : 'Money left') : over ? "Over today's limit by" : 'Left to spend today'}</h2>
          {s.hasFunds && !plan ? (
            <>
              <p className="mt-1 text-[42px] leading-tight font-extrabold break-all" data-testid="hero-amount">{money(Math.abs(s.leftOverall))}</p>
              <p className="mt-1 text-sm">Spent {money(s.spentToday)} today</p>
            </>
          ) : s.hasFunds ? (
            <>
              <p className="mt-1 text-[42px] leading-tight font-extrabold break-all" data-testid="hero-amount">{money(over ? -s.leftToday : Math.max(0, s.leftToday))}</p>
              <p className="mt-1 mb-3 text-sm">
                Spent {money(s.spentToday)} of {money(s.allowance)} today · {s.phase === 'after' ? 'period over' : `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} to go`}
              </p>
              <Progress value={s.spentToday} max={s.allowance} label="Spent of today's limit" light />
            </>
          ) : (
            <>
              <p className="mt-1 text-3xl font-extrabold">Add your money</p>
              <p className="mt-1 text-sm">Open 'Money I have' below and enter what you have to spend.</p>
            </>
          )}
        </div>
      </section>

      <dl className="mt-4 grid grid-cols-3 divide-x divide-line text-center">
        {([['Total money', s.totalFunds], ['Spent', s.spent], ['Left overall', s.leftOverall]] as const).map(([label, value]) => (
          <div key={label} className="min-w-0 px-1">
            <dd className={`text-sm font-semibold break-all ${label === 'Left overall' && value < 0 ? 'text-expense' : ''}`}>{money(value)}</dd>
            <dt className="text-[11px] text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      {plan ? (
        <section className="mt-4 flex items-center justify-between gap-3 rounded-[14px] bg-soft p-4">
          <div className="min-w-0">
            <h2 className="caps">You can spend per day from tomorrow</h2>
            <p className="mt-1 text-xs text-muted">
              {!s.hasFunds ? 'Add your money first' : s.rest > 0 ? `${money(s.leftOverall)} left ÷ ${s.rest} ${s.rest === 1 ? 'day' : 'days'}` : s.phase === 'after' ? 'The period has ended' : 'Last day: this is all that is left'}
            </p>
            <button className="min-h-11 text-xs font-semibold text-brand" onClick={() => setPlanning(true)}>Change dates</button>
          </div>
          <p className="flex-none text-2xl font-bold text-brand" data-testid="per-day">{s.hasFunds ? money(s.perDayFromTomorrow) : '–'}</p>
        </section>
      ) : (
        <section className="mt-4 rounded-[14px] bg-soft p-4">
          <h2 className="section-title">Want a daily limit?</h2>
          <p className="mt-1 mb-3 text-sm text-muted">Pick how long this money has to last and see what you can spend each day.</p>
          <button className="btn btn-secondary w-full" onClick={() => setPlanning(true)}>Set a daily limit</button>
        </section>
      )}
      {planning && (
        <Sheet title="Daily limit" onClose={() => setPlanning(false)}>
          <PlanForm onDone={() => setPlanning(false)} />
        </Sheet>
      )}

      <div className="mt-4 grid grid-cols-4">
        <button className="action press" onClick={() => openEntry({ type: 'expense' })}>
          <span className="bg-bright text-[#06361d] shadow-[0_0_0_6px_var(--soft),0_8px_24px_rgb(34_197_94/0.25)]"><Plus size={24} aria-hidden /></span>
          Add expense
        </button>
        <button className="action press" onClick={() => openEntry({ type: 'fund' })}>
          <span><Wallet size={24} strokeWidth={1.5} aria-hidden /></span>
          Add money
        </button>
        <a className="action press" href={whatsappLink(report)} target="_blank" rel="noopener noreferrer">
          <span><Share2 size={24} strokeWidth={1.5} aria-hidden /></span>
          Report
        </a>
        <Link className="action press" to="/money/analytics">
          <span><ChartColumn size={24} strokeWidth={1.5} aria-hidden /></span>
          Analytics
        </Link>
      </div>

      <section className="card mt-5">
        <button className="flex min-h-11 w-full items-center justify-between gap-2 text-left" aria-expanded={fundsOpen ?? !funds.length} onClick={() => setFundsOpen(!(fundsOpen ?? !funds.length))}>
          <span className="section-title">Money I have</span>
          <span className="flex items-center gap-1 text-sm text-muted">
            {funds.length ? `${money(sum(funds))} total` : 'not set'}
            {(fundsOpen ?? !funds.length) ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
          </span>
        </button>
        {(fundsOpen ?? !funds.length) && (
          <>
            <FundForm />
            <ul className="mt-2 space-y-1">{fundRows.map((r) => <RecordRow key={r.id} record={r} />)}</ul>
            {moreFunds}
          </>
        )}
      </section>

      <section className="mt-5">
        <h2 className="section-title">Week → Day → Spends</h2>
        <p className="mb-2 text-xs text-muted">Tap a week or day to open it.{plan && " Each day shows what you spent and what was left of that day's limit."}</p>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search spends</span>
            <Search size={18} className="absolute top-[15px] left-3 text-muted" aria-hidden />
            <input type="search" className="field !pl-10" placeholder="Search spends…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="field !w-28 flex-none" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {searching && <p className="mt-2 text-sm text-muted" role="status">{found.length} {found.length === 1 ? 'spend' : 'spends'} · {inr(sum(found))}</p>}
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
                  <span className="block font-semibold">{week.started ? money(week.total) : '–'}</span>
                  <span className="block text-xs text-muted">{week.started ? 'spent' : `starts ${fmtDay(week.from)}`}</span>
                </span>
              </button>
              {open && (
                <div className="mb-2 ml-2 border-l border-line pl-3">
                  {!days.length && <p className="py-2 text-sm text-muted">Not started yet</p>}
                  {days.map((day) => {
                    const dayKey = `d${day.day}`
                    const isToday = day.day === dayOf(now)
                    const dayOpen = isOpen(dayKey, isToday)
                    const items = searching ? day.items.filter(matches) : day.items
                    return (
                      <div key={day.day}>
                        <button className="flex min-h-12 w-full items-center gap-2 py-1 text-left" aria-expanded={dayOpen} onClick={() => toggle(dayKey, isToday)}>
                          {dayOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
                          <span className="min-w-0 flex-1 text-sm font-medium">{fmtWeekday(day.day)}</span>
                          <span className="flex-none text-right">
                            <span className="block text-sm font-semibold">{money(day.total)}</span>
                            {plan && day.day >= firstFundDay && (
                              <span className={`block text-xs ${day.left < -50 ? 'text-expense' : 'text-income'}`}>
                                {day.left < -50 ? `over by ${money(-day.left)}` : `left ${money(Math.max(0, day.left))}`}
                              </span>
                            )}
                          </span>
                        </button>
                        {dayOpen && (
                          <div className="ml-2 border-l border-line pl-3">
                            {items.length ? <ul className="space-y-1">{items.map((r) => <RecordRow key={r.id} record={r} compact />)}</ul> : <p className="py-2 text-sm text-muted">No spending</p>}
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
        <button className="btn btn-secondary" onClick={async () => toast((await copyText(report)) ? 'Copied!' : 'Copy blocked')}>
          <Copy size={18} aria-hidden /> Copy report
        </button>
        <a className="btn btn-primary !px-2 !text-sm" href={whatsappLink(report)} target="_blank" rel="noopener noreferrer">
          <Send size={18} className="flex-none" aria-hidden /> Send on WhatsApp
        </a>
      </div>

      {separate.length > 0 && (
        <section className="mt-6">
          <h2 className="section-title">Paid separately</h2>
          <p className="text-xs text-muted">{inrExact(sum(separate))} of trip spends, not part of your pocket money.</p>
          <ul className="mt-2 space-y-1">{separate.sort((a, b) => b.ts - a.ts).slice(0, 20).map((r) => <RecordRow key={r.id} record={r} />)}</ul>
        </section>
      )}

      <p className="mt-6 text-center text-xs text-muted">
        Saved on this phone only. <Link className="inline-flex min-h-11 items-center font-semibold text-brand" to="/settings">Backup</Link>
      </p>
    </>
  )
}

function FundForm() {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    const paise = toPaise(amount)
    if (!paise) return setError('Enter an amount more than 0.')
    if (!(await save('money', { id: newId(), type: 'fund', ts: nowSeconds(), paise, note: note.trim() || fundNote() }))) return
    setAmount('')
    setNote('')
    setError('')
  }
  return (
    <form onSubmit={submit} noValidate className="mt-2">
      <div className="flex gap-2">
        <Field label="Amount (₹)" className="w-[110px] flex-none">
          <input className="field" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Note" className="flex-1">
          <input className="field" maxLength={80} placeholder="Starting money, from parents…" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-expense">{error}</p>}
      <button className="btn btn-primary mt-3 w-full">Add money</button>
      <p className="mt-2 text-xs text-muted">Each time you get more money, add it here. Totals and any daily limit update automatically.</p>
    </form>
  )
}
