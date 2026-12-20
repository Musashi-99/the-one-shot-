// Tasks tab: Today, Upcoming, Waiting, Someday.
import { CalendarClock, CheckSquare, History, SendHorizontal, Star, Trash2, User } from 'lucide-react'
import { useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { dayOf, fmtTime, fmtWeekday, istHour, relativeDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { parseCapture } from '../../lib/parse'
import { todayView, upcoming } from '../../lib/tasks'
import type { Task } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { remove, toast } from '../../app/overlay'
import { Checkbox, Empty, Progress, SearchButton, Segmented, TopBar, useNow } from '../../app/ui'
import { moveToDay, newTask, toggleDone } from './model'
import TaskSheet from './TaskSheet'

const VIEWS = [['today', 'Today'], ['upcoming', 'Upcoming'], ['waiting', 'Waiting'], ['someday', 'Someday']] as const
type View = (typeof VIEWS)[number][0]

/** Swipe right = done, left = reveal Tomorrow and Delete. Every action is also in the task sheet. */
function Swipe({ task, today, children }: { task: Task; today: number; children: ReactNode }) {
  const [offset, setOffset] = useState(0)
  const start = useRef<{ x: number; y: number; base: number } | null>(null)
  const moved = useRef(false)

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return
    start.current = { x: e.clientX, y: e.clientY, base: offset }
    moved.current = false
  }
  const move = (e: PointerEvent) => {
    if (!start.current) return
    const dx = e.clientX - start.current.x
    if (!moved.current && (Math.abs(dx) < 12 || Math.abs(e.clientY - start.current.y) > Math.abs(dx))) return
    moved.current = true
    setOffset(Math.max(-144, Math.min(96, start.current.base + dx)))
  }
  const up = () => {
    if (!start.current) return
    start.current = null
    if (offset > 70) void toggleDone(task)
    setOffset(offset < -70 ? -144 : 0)
  }

  return (
    <li className="relative overflow-hidden">
      {offset > 0 && <span className="absolute inset-y-0 left-0 flex w-24 items-center justify-center bg-bright text-sm font-semibold text-[#06361d]">Done</span>}
      {offset < 0 && (
        <span className="absolute inset-y-0 right-0 flex">
          <button className="flex w-18 flex-col items-center justify-center bg-[#0f7f7f] text-[11px] text-white" onClick={() => { setOffset(0); void moveToDay(task, today + 1) }}>
            <CalendarClock size={18} aria-hidden /> Tomorrow
          </button>
          <button className="flex w-18 flex-col items-center justify-center bg-[#c4352c] text-[11px] text-white" onClick={() => void remove('tasks', 'task', task)}>
            <Trash2 size={18} aria-hidden /> Delete
          </button>
        </span>
      )}
      <div
        className="relative touch-pan-y bg-bg"
        style={{ transform: `translateX(${offset}px)`, transition: start.current ? 'none' : 'transform .2s' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (moved.current) {
            e.stopPropagation()
            moved.current = false
          }
        }}
      >
        {children}
      </div>
    </li>
  )
}

function TaskRow({ task, today, open, extra }: { task: Task; today: number; open(): void; extra?: ReactNode }) {
  const done = task.status === 'done'
  const day = task.dueAt === undefined ? null : dayOf(task.dueAt)
  const late = !done && day !== null && day < today
  const checked = task.checklist.filter((c) => c.done).length
  return (
    <Swipe task={task} today={today}>
      <div className={`flex min-h-14 items-center gap-1 ${late ? 'border-l-2 border-expense bg-soft-red/40' : ''}`}>
        <Checkbox checked={done} label={`${done ? 'Not done' : 'Done'}: ${task.title}`} onChange={() => void toggleDone(task)} />
        <button className="min-h-14 min-w-0 flex-1 py-1 text-left" onClick={open}>
          <span className={`block truncate text-[15px] font-medium ${done ? 'text-muted line-through' : ''}`}>{task.title}</span>
          <span className="flex items-center gap-2 overflow-hidden text-xs whitespace-nowrap text-muted">
            {late && <span className="font-semibold text-expense">Overdue {today - day}d</span>}
            {!late && task.hasTime && <span>{fmtTime(task.dueAt!)}</span>}
            {!late && day !== null && day !== today && <span>{relativeDay(day, today)}</span>}
            {task.person && <span className="flex items-center gap-0.5"><User size={12} aria-hidden />@{task.person}</span>}
            {task.checklist.length > 0 && <span>{checked}/{task.checklist.length}</span>}
            {task.tags.slice(0, 2).map((t) => <span key={t} className="tint-tasks rounded-full px-1.5">#{t}</span>)}
          </span>
        </button>
        {task.priority > 0 && <span className={`dot p${task.priority} mr-1`} role="img" aria-label={['', 'Low', 'Medium', 'High'][task.priority] + ' priority'} />}
        {extra}
      </div>
    </Swipe>
  )
}

export default function Tasks() {
  const { data } = useStore()
  const now = useNow()
  const today = dayOf(now)
  const [params, setParams] = useSearchParams()
  const view = (VIEWS.find(([v]) => v === params.get('view'))?.[0] ?? 'today') as View
  const openId = params.get('task')
  const [quick, setQuick] = useState('')
  const [history, setHistory] = useState(false)
  const [adding, setAdding] = useState(false)

  const open = (id: string) => setParams((p) => { p.set('task', id); return p })
  const close = () => {
    setAdding(false)
    setParams((p) => { p.delete('task'); return p }, { replace: true })
  }
  const editing = data.tasks.find((t) => t.id === openId)
  const row = (task: Task, extra?: ReactNode) => <TaskRow key={task.id} task={task} today={today} open={() => open(task.id)} extra={extra} />
  const section = (title: string, list: Task[], className = 'text-muted', icon?: ReactNode) =>
    list.length > 0 && (
      <section className="mt-4">
        <h2 className={`caps mb-1 flex items-center gap-1 ${className}`}>{icon}{title}</h2>
        <ul className="divide-y divide-line">{list.map((t) => row(t))}</ul>
      </section>
    )

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!quick.trim()) return
    // a leading number is a count here, not money
    const p = parseCapture(/^[\d₹]/.test(quick.trim()) ? `do ${quick}` : quick)
    const task = newTask({
      id: newId(),
      title: (p.kind === 'task' ? p.text : quick.trim()).replace(/^do (?=[\d₹])/, ''),
      dueAt: p.dueAt ?? (view === 'someday' || view === 'waiting' ? undefined : now),
      hasTime: p.hasTime,
      priority: p.priority,
      person: p.person,
      tags: p.tags,
      status: view === 'someday' ? 'someday' : view === 'waiting' ? 'waiting' : 'todo',
      waitingSince: view === 'waiting' ? now : undefined,
    })
    if (await save('tasks', task)) {
      setQuick('')
      if (p.dueAt !== undefined && dayOf(p.dueAt) > today && view === 'today') toast(`Added for ${fmtWeekday(dayOf(p.dueAt))}`)
    }
  }

  const t = todayView(data.tasks, now)
  const next = upcoming(data.tasks, now)
  const waiting = data.tasks.filter((x) => x.status === 'waiting').sort((a, b) => (a.waitingSince ?? 0) - (b.waitingSince ?? 0))
  const someday = data.tasks.filter((x) => x.status === 'someday')
  const done = data.tasks.filter((x) => x.status === 'done' && (x.doneAt ?? 0) > now - 30 * 86_400_000).sort((a, b) => b.doneAt! - a.doneAt!)
  const unfinished = [...t.overdue, ...t.top, ...t.schedule, ...t.anytime]

  return (
    <>
      <TopBar title="Tasks">
        <SearchButton />
        <button className="round press" aria-pressed={history} aria-label="Done history" onClick={() => setHistory(!history)}>
          <History size={20} strokeWidth={1.5} aria-hidden />
        </button>
      </TopBar>
      <Segmented label="Task view" value={view} options={VIEWS} onChange={(v) => setParams(v === 'today' ? {} : { view: v }, { replace: true })} />

      {view === 'today' && (
        <>
          {t.total > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-sm font-medium">{t.doneToday.length} of {t.total} done today</p>
              <Progress value={t.doneToday.length} max={t.total} label="Done today" />
            </div>
          )}
          {istHour(now) >= 18 && unfinished.length > 0 && (
            <div className="tint-tasks mt-3 rounded-2xl p-3">
              <p className="mb-2 text-sm font-medium">{unfinished.length} {unfinished.length === 1 ? 'task' : 'tasks'} unfinished</p>
              <button className="btn btn-primary w-full" onClick={() => void Promise.all(unfinished.map((x) => moveToDay(x, today + 1)))}>Carry over to tomorrow</button>
            </div>
          )}
          {section('Overdue', t.overdue, 'text-expense')}
          {section('Top 3', t.top, 'text-[#0f7f7f]', <Star size={12} aria-hidden />)}
          {section('Today', t.anytime)}
          {section('Schedule', t.schedule)}
          {t.left === 0 && (
            <Empty icon={CheckSquare} module="tasks" title="Nothing planned for today" hint={t.doneToday.length ? 'All done. Nicely handled.' : 'Add the first thing you want to get done.'}>
              <button className="btn btn-primary" onClick={() => setAdding(true)}>Add a task</button>
            </Empty>
          )}
          {section('Done today', t.doneToday)}
        </>
      )}

      {view === 'upcoming' &&
        (next.length ? (
          next.map(({ day, tasks }) => (
            <div key={day}>{section(day === today + 1 ? `Tomorrow · ${fmtWeekday(day)}` : fmtWeekday(day), tasks)}</div>
          ))
        ) : (
          <Empty icon={CalendarClock} module="tasks" title="Nothing in the next 14 days" hint="Tasks with a future date show up here." />
        ))}

      {view === 'waiting' &&
        (waiting.length ? (
          <ul className="mt-4 divide-y divide-line">
            {waiting.map((x) => {
              const days = today - dayOf(x.waitingSince ?? x.createdAt ?? now)
              return row(
                x,
                <div className="flex flex-none flex-col items-end">
                  <span className="text-[11px] text-muted">Waiting since {days} {days === 1 ? 'day' : 'days'}</span>
                  <button
                    className="btn btn-secondary !min-h-11 !px-3 !text-xs"
                    onClick={async () => {
                      const follow = newTask({ id: newId(), title: `Follow up: ${x.title}`, person: x.person, dueAt: now, links: [{ type: 'task', id: x.id }] })
                      if (await save('tasks', follow)) open(follow.id)
                    }}
                  >
                    Follow up
                  </button>
                </div>,
              )
            })}
          </ul>
        ) : (
          <Empty icon={User} module="tasks" title="Not waiting on anyone" hint="Set a task to Waiting and add a person to track it here." />
        ))}

      {view === 'someday' &&
        (someday.length ? <ul className="mt-4 divide-y divide-line">{someday.map((x) => row(x))}</ul> : <Empty icon={Star} module="tasks" title="No someday ideas" hint="Park things here for later." />)}

      {history && (
        <section className="mt-6">
          <h2 className="section-title">Done, last 30 days</h2>
          {done.length ? <ul className="divide-y divide-line">{done.slice(0, 100).map((x) => row(x))}</ul> : <p className="text-sm text-muted">Nothing completed yet.</p>}
        </section>
      )}

      <div className="h-14" />
      <form onSubmit={add} className="quickadd">
        <input className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none" aria-label="Add a task" enterKeyHint="send" placeholder="Add a task… (try: email Ravi fri !)" value={quick} onChange={(e) => setQuick(e.target.value)} />
        <button className="grid size-11 flex-none place-items-center rounded-full bg-accent text-on-accent" aria-label="Add" onPointerDown={(e) => e.preventDefault()}>
          <SendHorizontal size={18} aria-hidden />
        </button>
      </form>

      {editing && <TaskSheet key={editing.id} task={editing} onClose={close} />}
      {adding && <TaskSheet onClose={close} />}
    </>
  )
}
