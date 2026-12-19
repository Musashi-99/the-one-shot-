import { ArrowUpRight, Bell, Eye, EyeOff, FileUp, PiggyBank, Plus, Search, Share2, User, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { App } from '../context'
import { BarChart } from '../components/charts'
import { MoneyForm, quickNotes } from '../components/forms'
import { Empty, RecordRow } from '../components/ui'
import { DAY_MS, dayOf, fmtDay, istHour } from '../lib/dates'
import { inr, sum, summarize } from '../lib/money'
import { buildReport, whatsappLink } from '../lib/report'

export default function Home({ app }: { app: App }) {
  const { records, settings, now } = app
  const s = summarize(records, settings.period, now)
  const [dismissed, setDismissed] = useState<string[]>([])

  const expenses = records.filter((r) => r.type === 'expense')
  const todays = expenses.filter((r) => dayOf(r.ts) === s.today).sort((a, b) => b.ts - a.ts)
  const over = s.hasFunds && s.leftToday <= -50 // 50 paise, so it never reads "over by ₹0"
  const ratio = s.allowance > 0 ? Math.min(1, s.spentToday / s.allowance) : s.spentToday > 0 ? 1 : 0

  const daysToGo = s.phase === 'after' ? 'Period over' : `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} to go`
  const hour = istHour(now)
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'

  const backupDays = Math.floor((now - (settings.lastBackup ?? settings.firstUse)) / DAY_MS)
  const nudge = settings.reminders && s.hasFunds && s.phase === 'during' && todays.length === 0 && !dismissed.includes('log')
  const backupDue = records.length > 0 && backupDays >= 3 && !dismissed.includes('backup')

  const amountOn = (from: number, to: number) => sum(expenses.filter((e) => dayOf(e.ts) >= from && dayOf(e.ts) <= to))
  const week = Array.from({ length: 7 }, (_, i) => ({ day: s.today - 6 + i, value: amountOn(s.today - 6 + i, s.today - 6 + i) }))
  const yesterday = amountOn(s.today - 1, s.today - 1)
  const lastWeek = amountOn(s.today - 13, s.today - 7)
  const thisWeek = amountOn(s.today - 6, s.today)
  const funds = records.filter((r) => r.type === 'fund')
  const hidden = settings.hideAmounts
  const money = (p: number) => (hidden ? '••••' : inr(p))

  const actions = [
    { label: 'Add money', icon: Wallet, run: () => app.openSheet({ type: 'fund' }) },
    { label: 'Import', icon: FileUp, run: () => app.go('import') },
    { label: 'Expense', icon: Plus, run: () => app.openSheet({ type: 'expense' }), featured: true },
    { label: 'Report', icon: Share2, href: whatsappLink(buildReport(records, settings.period, now)) },
    { label: 'Search', icon: Search, run: () => app.go('plan') },
  ]

  return (
    <>
      <header className="flex items-center gap-2">
        <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-[#0f3d2a] text-white">
          <PiggyBank size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">Expense Tracker</h1>
          <p className="truncate text-[11px] text-muted">
            {fmtDay(s.startDay)} – {fmtDay(s.endDay)} · Day {s.dayNumber} of {s.totalDays}
          </p>
        </div>
        <button className="round press relative" aria-label={nudge ? 'Reminder: nothing logged today' : 'Reminders'} onClick={() => app.toast(nudge ? "You haven't logged anything today" : 'No reminders right now')}>
          <Bell size={20} strokeWidth={1.5} aria-hidden />
          {nudge && <span className="absolute top-2 right-2.5 size-2 rounded-full bg-bright" />}
        </button>
        <button className="round press bg-soft font-bold text-brand" aria-label="Your profile and settings" onClick={() => app.go('settings')}>
          {settings.name ? settings.name.trim().charAt(0).toUpperCase() : <User size={20} aria-hidden />}
        </button>
      </header>

      <div className="mt-4">
        <p className="text-base">{greeting}{settings.name ? ',' : ' 👋'}</p>
        {settings.name && <p className="truncate text-[28px] leading-tight font-bold">{settings.name} 👋</p>}
      </div>

      {app.mode === 'memory' && (
        <p role="alert" className="mt-3 rounded-xl bg-soft-red p-3 text-sm">Storage is unavailable here, so entries last only until you close the page.</p>
      )}
      {nudge && (
        <Banner text="You haven't logged anything today" action="Add one" onAction={() => app.openSheet({ type: 'expense' })} onClose={() => setDismissed([...dismissed, 'log'])} />
      )}
      {backupDue && (
        <Banner
          text={settings.lastBackup ? `Last backup: ${backupDays} days ago` : 'You have not backed up your data yet'}
          action="Back up now"
          onAction={() => void app.exportFile('csv')}
          onClose={() => setDismissed([...dismissed, 'backup'])}
        />
      )}

      <section className={`hero mt-4 ${over ? 'over' : ''}`} aria-live="polite" data-testid="hero">
        <Wallet className="pointer-events-none absolute -right-5 -bottom-4 size-32 rotate-[-12deg] text-white/10" strokeWidth={1.25} aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <h2 className="caps">{!s.hasFunds ? 'Get started' : over ? "Over today's limit by" : 'Left to spend today'}</h2>
            {s.hasFunds && (
              <button className="-my-2 -mr-2 grid size-11 place-items-center" onClick={() => app.update({ hideAmounts: !hidden })} aria-label={hidden ? 'Show amounts' : 'Hide amounts'}>
                {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            )}
          </div>
          {s.hasFunds ? (
            <>
              <p className="mt-1 text-[42px] leading-tight font-extrabold break-all" data-testid="hero-amount">{money(over ? -s.leftToday : Math.max(0, s.leftToday))}</p>
              <p className="mt-1 text-sm">
                Spent {money(s.spentToday)} of {money(s.allowance)} today
              </p>
              <span className="mt-2 inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-medium">{daysToGo}</span>
              <div className="mt-3 h-2 rounded-full bg-white/25" role="progressbar" aria-label="Spent of today's limit" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
                <div className="bar bg-white" style={{ width: `${ratio * 100}%` }} />
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-3xl font-extrabold">Add your money</p>
              <p className="mt-1 text-sm">Open 'Money I have' below and enter what you have to spend.</p>
            </>
          )}
        </div>
      </section>

      {!s.hasFunds && (
        <section className="card mt-3">
          <h2 className="section-title mb-3">Money I have</h2>
          <MoneyForm app={app} />
        </section>
      )}

      <div className="mt-4 grid grid-cols-5">
        {actions.map(({ label, icon: Icon, run, href, featured }) => {
          const inner = (
            <>
              <span className={`grid size-12 place-items-center rounded-full ${featured ? 'bg-bright text-white shadow-[0_0_0_6px_var(--soft),0_8px_24px_rgb(15_61_42/0.25)]' : 'bg-surface'}`}>
                <Icon size={24} strokeWidth={1.5} aria-hidden />
              </span>
              <span className="text-[10px] whitespace-nowrap min-[360px]:text-[11px]">{label}</span>
            </>
          )
          const cls = 'press flex min-w-0 flex-col items-center gap-2 py-1'
          return href ? (
            <a key={label} className={cls} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>
          ) : (
            <button key={label} className={cls} onClick={run}>{inner}</button>
          )
        })}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ['Total money', s.totalFunds],
          ['Spent', s.spent],
          ['Left overall', s.leftOverall],
        ].map(([label, value]) => (
          <div key={label} className="tile !px-2 min-[360px]:!px-2.5">
            <p className="truncate text-[11px] text-muted">{label}</p>
            <p className={`font-semibold break-all ${money(value as number).length > 7 ? 'text-[13px] sm:text-[15px]' : 'text-[15px] sm:text-[17px]'} ${label === 'Left overall' && s.leftOverall < 0 ? 'text-expense' : ''}`}>{money(value as number)}</p>
          </div>
        ))}
      </div>

      <section className="mt-3 flex items-center justify-between gap-3 rounded-[14px] bg-soft p-4">
        <div className="min-w-0">
          <h2 className="caps">You can spend per day from tomorrow</h2>
          <p className="mt-1 text-xs text-muted">
            {!s.hasFunds ? 'Add your money first' : s.rest > 0 ? `${money(s.leftOverall)} left ÷ ${s.rest} ${s.rest === 1 ? 'day' : 'days'}` : s.phase === 'after' ? 'The period has ended' : 'Last day: this is all that is left'}
          </p>
        </div>
        <p className="flex-none text-2xl font-bold text-brand" data-testid="per-day">{s.hasFunds ? money(s.perDayFromTomorrow) : '–'}</p>
      </section>

      <section className="mt-6">
        <h2 className="section-title">Add an expense</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {quickNotes(records).map((q) => (
            <button key={q.note} className="chip" onClick={() => app.openSheet({ type: 'expense', note: q.note, category: q.category })}>
              {q.note}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="section-title">Today's spends</h2>
          <button className="-my-2 min-h-11 text-xs font-medium text-brand" onClick={() => app.go('plan')}>See All →</button>
        </div>
        {todays.length ? (
          <ul className="mt-2 space-y-2">{todays.map((r) => <RecordRow key={r.id} app={app} record={r} />)}</ul>
        ) : (
          <Empty title="No spending" hint="What you add today shows up here." />
        )}
      </section>

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title">Quick Overview</h2>
          <button className="-my-2 flex min-h-11 items-center gap-1 text-xs text-muted" onClick={() => app.go('analytics')}>
            This Week <ArrowUpRight size={14} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Stat label="Today spent" value={money(s.spentToday)} now={s.spentToday} before={yesterday} versus="vs yesterday" />
          <Stat label="Last 7 days" value={money(thisWeek)} now={thisWeek} before={lastWeek} versus="vs week before" />
          <Stat label="Money added" value={money(s.totalFunds)} note={`${funds.length} ${funds.length === 1 ? 'entry' : 'entries'}`} />
          <Stat label="Days left" value={String(s.daysLeft)} note={`till ${fmtDay(s.endDay)}`} />
        </div>
      </section>

      <section className="mt-6 rounded-[20px] bg-[#0f3d2a] p-4 text-white">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Spending Analysis</h2>
          <button className="press flex min-h-11 items-center gap-2 text-xs" onClick={() => app.go('analytics')} aria-label="Last 7 days, open Spending Analytics">
            Last 7 days
            <span className="grid size-9 place-items-center rounded-full bg-white text-[#0f3d2a]"><ArrowUpRight size={18} aria-hidden /></span>
          </button>
        </div>
        <BarChart points={week} today={s.today} />
      </section>
    </>
  )
}

function Banner({ text, action, onAction, onClose }: { text: string; action: string; onAction(): void; onClose(): void }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 rounded-xl bg-soft px-3 py-1 text-sm">
      <p className="min-w-40 flex-1 py-1 font-medium">{text}</p>
      <button className="min-h-11 font-semibold text-brand" onClick={onAction}>{action}</button>
      <button className="min-h-11 min-w-11 text-muted" onClick={onClose} aria-label={`Dismiss: ${text}`}>✕</button>
    </div>
  )
}

function Stat({ label, value, now, before, versus, note }: { label: string; value: string; now?: number; before?: number; versus?: string; note?: string }) {
  const change = before && now !== undefined ? ((now - before) / before) * 100 : null
  return (
    <div className="tile">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-base font-semibold break-all">{value}</p>
      {change !== null ? (
        // spending more than before is shown in red
        <p className={`text-xs font-medium ${change > 0 ? 'text-expense' : 'text-income'}`}>
          {change > 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% <span className="font-normal text-muted">{versus}</span>
        </p>
      ) : (
        <p className="text-xs text-muted">{note ?? `– ${versus}`}</p>
      )}
    </div>
  )
}
