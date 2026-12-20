// Home overview (design 5.1): money left, today's tasks, next trip, inbox, recent notes.
import { ChevronRight, Copy, Eye, EyeOff, Inbox, Mic, MoreHorizontal, Plane, Sparkles, StickyNote, Ticket, Wallet, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { DAY_MS, dayFromISO, dayOf, fmtTime, istHour, relativeDay, weekday } from '../../lib/dates'
import { inr, spanOf, sum, summarize, inPlan } from '../../lib/money'
import { mapLink } from '../../lib/places'
import { todayView } from '../../lib/tasks'
import { countdown, tripBudget, tripStatus } from '../../lib/trips'
import { APP_NAME } from '../../lib/types'
import { save, updateSettings, useStore } from '../../db/store'
import { canDictate, copyText } from '../../app/files'
import { openCapture, toast } from '../../app/overlay'
import { Checkbox, Progress, SearchButton, SettingsButton, Tile, useNow } from '../../app/ui'
import { noteTitle } from '../notes/model'
import { toggleDone } from '../tasks/model'

export default function Home() {
  const { data, settings } = useStore()
  const now = useNow()
  const today = dayOf(now)
  const plan = settings.dailyPlan
  const s = summarize(data.money, plan ?? spanOf(data.money, now), now)
  const tasks = todayView(data.tasks, now)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('lh-dismissed') ?? '')
  const hidden = settings.hideAmounts
  const money = (p: number) => (hidden ? '••••' : inr(p))
  const over = s.hasFunds && (plan ? s.leftToday <= -50 : s.leftOverall < 0) // 50 paise, so it never reads "over by ₹0"
  const hour = istHour(now)
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'

  // next booking or trip
  const trips = data.trips.filter((t) => tripStatus(t, now) !== 'past').sort((a, b) => a.startDate.localeCompare(b.startDate))
  const active = trips.find((t) => tripStatus(t, now) === 'active')
  const trip = active ?? trips[0]
  const booking = data.bookings
    .filter((b) => b.startAt >= now && trips.some((t) => t.id === b.tripId))
    .sort((a, b) => a.startAt - b.startAt)[0]
  const todaysPlan = active
    ? data.tripItems.filter((i) => i.tripId === active.id && i.dayIndex === today - dayFromISO(active.startDate)).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
    : []
  const budget = active ? tripBudget(active, data.money, now) : null
  // today's places while travelling; once they are all ticked, tomorrow's
  const placesOn = (offset: number) => (active ? data.tripItems.filter((i) => i.tripId === active.id && i.dayIndex === today + offset - dayFromISO(active.startDate)).sort((a, b) => a.order - b.order) : [])
  const offset = placesOn(0).some((i) => !i.visitedAt) || !placesOn(1).length ? 0 : 1
  const places = placesOn(offset)

  const notes = data.notes.filter((n) => !n.archived).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, 3)

  // reminder banner: the most urgent thing only
  const overdue = tasks.overdue.length
  const due = tasks.anytime.length + tasks.schedule.length
  const followUps = data.tasks.filter((t) => t.status === 'waiting' && t.waitingSince && today - dayOf(t.waitingSince) >= 3).length
  const backupDays = Math.floor((now - (settings.lastBackup ?? settings.firstUse)) / DAY_MS)
  const hasData = data.money.length + data.notes.length + data.tasks.length + data.trips.length > 0
  const loggedToday = data.money.some((r) => r.type === 'expense' && dayOf(r.ts) === today)
  const reminder = overdue
    ? { tone: 'bg-soft-red', to: '/tasks', text: `${overdue} ${overdue === 1 ? 'task' : 'tasks'} overdue${due ? ` · ${due} due today` : ''}` }
    : due
      ? { tone: 'tint-tasks', to: '/tasks', text: `${due} ${due === 1 ? 'task' : 'tasks'} due today` }
      : followUps
        ? { tone: 'tint-tasks', to: '/tasks?view=waiting', text: `${followUps} to follow up` }
        : trip && !active && dayFromISO(trip.startDate) - today <= 3
          ? { tone: 'tint-trips', to: `/trips/${trip.id}`, text: `${trip.name} starts ${relativeDay(dayFromISO(trip.startDate), today).toLowerCase()}` }
          : settings.reminders && hour >= 18 && s.hasFunds && s.phase === 'during' && !loggedToday
            ? { tone: 'tint-inbox', to: '/money', text: "You haven't logged anything today" }
            : hasData && backupDays >= settings.backupEveryDays
              ? { tone: 'tint-inbox', to: '/settings', text: settings.lastBackup ? `Backup is ${backupDays} days old · Back up now` : 'You have not backed up your data yet' }
              : null
  const reminderKey = reminder ? `${today}:${reminder.text}` : ''

  // weekly review, Sundays
  const spentBetween = (from: number, to: number) => sum(inPlan(data.money).filter((r) => r.type === 'expense' && dayOf(r.ts) >= from && dayOf(r.ts) <= to))
  const week = {
    spent: spentBetween(today - 6, today),
    before: spentBetween(today - 13, today - 7),
    done: data.tasks.filter((t) => t.doneAt && dayOf(t.doneAt) > today - 7).length,
    notes: data.notes.filter((n) => dayOf(n.createdAt ?? 0) > today - 7).length,
  }
  const summary = [
    'My week',
    `Spent: ${inr(week.spent)} (week before: ${inr(week.before)})`,
    `Tasks done: ${week.done}`,
    `Notes written: ${week.notes}`,
    ...trips.map((t) => `${t.name}: ${countdown(t, now)}`),
  ].join('\n')

  return (
    <>
      <header className="topbar">
        <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-[#bbf7d0] text-[#0b3b22]">
          <Wallet size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{APP_NAME}</h1>
          <p className="truncate text-[11px] text-muted">Capture, plan, spend wisely</p>
        </div>
        <SearchButton />
        <SettingsButton />
      </header>

      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-base">{greeting}{settings.name ? ',' : ' 👋'}</p>
          {settings.name && <p className="truncate text-[28px] leading-tight font-bold">{settings.name} 👋</p>}
        </div>
        <Link className="round press" to="/settings" aria-label="More">
          <MoreHorizontal size={20} aria-hidden />
        </Link>
      </div>

      <button className="press mt-4 flex h-13 w-full items-center gap-3 rounded-full bg-surface pr-2 pl-4 text-left text-muted" onClick={openCapture}>
        <Sparkles size={18} aria-hidden />
        <span className="min-w-0 flex-1 truncate">Capture anything…</span>
        {canDictate && <span className="grid size-9 place-items-center rounded-full bg-card text-ink"><Mic size={18} aria-hidden /></span>}
      </button>

      {reminder && dismissed !== reminderKey && (
        <div className={`${reminder.tone} mt-3 flex items-center gap-1 rounded-2xl pl-4 text-sm`}>
          <Link className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2 font-medium" to={reminder.to}>
            <span className="min-w-0 flex-1">{reminder.text}</span>
            <ChevronRight size={16} aria-hidden />
          </Link>
          <button className="grid size-11 flex-none place-items-center" aria-label={`Dismiss: ${reminder.text}`} onClick={() => { localStorage.setItem('lh-dismissed', reminderKey); setDismissed(reminderKey) }}>
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      <section className={`hero mt-4 ${over ? 'over' : ''}`} data-testid="hero">
        <Wallet className="pointer-events-none absolute -right-5 -bottom-4 size-32 rotate-[-12deg] text-current opacity-10" strokeWidth={1.25} aria-hidden />
        <Link to="/money" className="absolute inset-0 z-0" aria-label="Open Money" />
        <div className="pointer-events-none relative">
          <div className="flex items-center justify-between gap-2">
            <h2 className="caps">{!s.hasFunds ? 'Get started' : !plan ? (over ? 'Spent more than you had by' : 'Money left') : over ? "Over today's limit by" : 'Left to spend today'}</h2>
            {s.hasFunds && (
              <button className="pointer-events-auto -my-2 -mr-2 grid size-11 place-items-center" onClick={() => void updateSettings({ hideAmounts: !hidden })} aria-label={hidden ? 'Show amounts' : 'Hide amounts'}>
                {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            )}
          </div>
          {s.hasFunds && !plan ? (
            <>
              <p className="mt-1 text-[42px] leading-tight font-extrabold break-all" data-testid="hero-amount">{money(Math.abs(s.leftOverall))}</p>
              <p className="mt-1 text-sm">Spent {money(s.spentToday)} today</p>
            </>
          ) : s.hasFunds ? (
            <>
              <p className="mt-1 text-[42px] leading-tight font-extrabold break-all" data-testid="hero-amount">{money(over ? -s.leftToday : Math.max(0, s.leftToday))}</p>
              <p className="mt-1 text-sm">Spent {money(s.spentToday)} of {money(s.allowance)} today</p>
              <span className="mt-2 mb-3 inline-block rounded-full bg-white/70 px-3 py-1 text-xs font-medium">
                {s.phase === 'after' ? 'Period over' : `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} to go`}
              </span>
              <Progress value={s.spentToday} max={s.allowance} label="Spent of today's limit" light />
            </>
          ) : (
            <>
              <p className="mt-1 text-3xl font-extrabold">Add your money</p>
              <p className="mt-1 text-sm">Tap here and enter what you have to spend.</p>
            </>
          )}
        </div>
      </section>

      <section className="card mt-3">
        <div className="flex items-center justify-between">
          <h2 className="section-title">Today</h2>
          <Link className="see-all" to="/tasks">See all →</Link>
        </div>
        {tasks.left === 0 ? (
          <p className="py-2 text-sm text-muted">Nothing due today. Enjoy it, or add a task.</p>
        ) : (
          <ul>
            {[...tasks.overdue, ...tasks.top, ...tasks.schedule, ...tasks.anytime].slice(0, 3).map((t) => (
              <li key={t.id} className="flex items-center gap-1">
                <Checkbox checked={false} label={`Done: ${t.title}`} onChange={() => void toggleDone(t)} />
                <Link to={`/tasks?task=${t.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
                  {t.priority > 0 && <span className={`dot p${t.priority}`} role="img" aria-label={`Priority ${t.priority}`} />}
                  <span className={`flex-none text-xs ${t.dueAt !== undefined && dayOf(t.dueAt) < today ? 'text-expense' : 'text-muted'}`}>
                    {t.dueAt !== undefined && dayOf(t.dueAt) < today ? 'Overdue' : t.hasTime ? fmtTime(t.dueAt!) : t.person ? `@${t.person}` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(booking || trip) && (
        <Link className="card press mt-3 block" to={active || !booking ? `/trips/${trip!.id}` : `/trips/${booking.tripId}/bookings`}>
          <div className="flex items-center gap-3">
            <Tile module="trips" icon={booking && !active ? Ticket : Plane} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">
                {active
                  ? `${active.emoji} ${active.name} · ${countdown(active, now)}`
                  : booking
                    ? `${booking.provider} ${fmtTime(booking.startAt)} · ${relativeDay(dayOf(booking.startAt), today)}`
                    : `${trip!.emoji} ${trip!.name} · starts ${countdown(trip!, now).toLowerCase()}`}
              </p>
              <p className="truncate text-xs text-muted">
                {active
                  ? todaysPlan.length ? `${todaysPlan[0].time ?? 'Today'} · ${todaysPlan[0].title}` : 'Nothing planned today'
                  : booking ? [booking.fromPlace, booking.toPlace].filter(Boolean).join(' → ') || booking.kind : trip!.destination}
              </p>
            </div>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </div>
          {budget && budget.budget > 0 && (
            <div className="mt-3">
              <Progress value={budget.spent} max={budget.budget} over={budget.left < 0} label="Trip budget used" />
              <p className="mt-1 text-xs text-muted">{budget.left < 0 ? `Trip over by ${money(-budget.left)}` : `${money(budget.left)} trip money left · ${money(budget.perDay)} per day`}</p>
            </div>
          )}
        </Link>
      )}

      {active && places.length > 0 && (
        <section className="card mt-3">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{offset ? "Tomorrow's places" : "Today's places"}</h2>
            <Link className="see-all" to={`/trips/${active.id}/itinerary`}>See all →</Link>
          </div>
          <ul>
            {places.map((place) => {
              const link = mapLink(place)
              return (
                <li key={place.id} className="flex items-center gap-1">
                  <Checkbox checked={Boolean(place.visitedAt)} label={`Visited ${place.title}`} onChange={() => void save('tripItems', { ...place, visitedAt: place.visitedAt ? undefined : Date.now() })} />
                  <span className={`min-w-0 flex-1 truncate text-sm font-medium ${place.visitedAt ? 'text-muted line-through' : ''}`}>{place.title}</span>
                  {link && (
                    <a className="flex min-h-11 min-w-11 items-center justify-center text-sm font-semibold text-brand" href={link} target="_blank" rel="noopener noreferrer">
                      Go<span className="sr-only"> to {place.title} in Maps</span>
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {data.inbox.length > 0 && (
        <section className="card mt-3 flex items-center gap-3">
          <Tile module="inbox" icon={Inbox} />
          <p className="min-w-0 flex-1 text-sm font-semibold">{data.inbox.length} {data.inbox.length === 1 ? 'thing' : 'things'} to sort</p>
          <Link className="btn btn-primary !min-h-11" to="/notes/inbox">Sort now</Link>
        </section>
      )}

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="section-title">Recent notes</h2>
          <Link className="see-all" to="/notes">See all →</Link>
        </div>
        {notes.length ? (
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {notes.map((n) => (
              <li key={n.id} className="w-40 flex-none">
                <Link className="press flex h-28 flex-col rounded-2xl bg-surface p-3" to={`/notes/${n.id}`}>
                  <span className="line-clamp-2 text-sm font-semibold break-words">{noteTitle(n)}</span>
                  <span className="mt-auto flex items-center justify-between gap-1 text-[11px] text-muted">
                    <span className="truncate">{n.tags[0] && `#${n.tags[0]}`}</span>
                    <span className="flex-none">{relativeDay(dayOf(n.updatedAt ?? 0), today)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <button className="card press flex w-full items-center gap-3 text-left" onClick={() => void openCapture()}>
            <Tile module="notes" icon={StickyNote} />
            <span className="text-sm text-muted">Your notes live here. Write your first one.</span>
          </button>
        )}
      </section>

      {weekday(today) === 0 && hasData && (
        <section className="mt-6 rounded-[20px] bg-[#dcfce7] p-4 text-[#0b3b22]">
          <h2 className="section-title mb-3">Weekly review</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[['Spent', money(week.spent)], ['Tasks done', String(week.done)], ['Notes', String(week.notes)]].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dd className="text-lg font-bold break-all">{v}</dd>
                <dt className="text-[11px]">{k}</dt>
              </div>
            ))}
          </dl>
          <button className="btn mt-3 w-full bg-white text-[#0b3b22]" onClick={async () => toast((await copyText(summary)) ? 'Copied!' : 'Copy blocked')}>
            <Copy size={18} aria-hidden /> Copy summary
          </button>
        </section>
      )}
    </>
  )
}
