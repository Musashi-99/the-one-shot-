// Task rules: repeats and how tasks are grouped into views.
import { dayFromISO, dayOf, isoDay, startOfDay, weekday } from './dates'
import type { Repeat, Task } from './types'

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** The day number of the occurrence after `day`. */
export function nextDay(repeat: Repeat, day: number): number {
  const every = Math.max(1, Math.floor(repeat.every || 1))
  if (repeat.freq === 'daily' || repeat.freq === 'custom') return day + every
  if (repeat.freq === 'weekly') {
    const days = [...(repeat.days ?? [])].sort((a, b) => a - b)
    if (!days.length) return day + 7 * every
    const current = weekday(day)
    const later = days.find((d) => d > current)
    // later this week, otherwise the first chosen day `every` weeks on
    return later !== undefined ? day + later - current : day - current + 7 * every + days[0]
  }
  const [y, m, d] = isoDay(day).split('-').map(Number)
  const total = m - 1 + every
  const year = y + Math.floor(total / 12)
  const month = (total % 12) + 1
  const date = Math.min(repeat.anchor ?? d, daysInMonth(year, month))
  return dayFromISO(`${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`)
}

/** Completing a task; a repeating one also yields its next occurrence. */
export function completeTask(task: Task, now: number, id: () => string): { done: Task; next?: Task } {
  const done: Task = { ...task, status: 'done', doneAt: now, repeat: undefined }
  if (!task.repeat) return { done }
  const from = task.dueAt ?? startOfDay(dayOf(now))
  const anchor = task.repeat.anchor ?? Number(isoDay(dayOf(from)).slice(8))
  const repeat = { ...task.repeat, anchor }
  // never create an occurrence that is already in the past
  let day = nextDay(repeat, dayOf(from))
  while (day < dayOf(now)) day = nextDay(repeat, day)
  const next: Task = {
    ...task,
    id: id(),
    createdAt: undefined,
    repeat,
    status: 'todo',
    doneAt: undefined,
    star: undefined,
    dueAt: startOfDay(day) + (from - startOfDay(dayOf(from))),
    checklist: task.checklist.map((c) => ({ ...c, done: false })),
  }
  return { done, next }
}

const byUrgency = (a: Task, b: Task) =>
  b.priority - a.priority || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || a.order - b.order

export function todayView(tasks: Task[], now: number) {
  const today = dayOf(now)
  const open = tasks.filter((t) => t.status === 'todo' && !t.deletedAt)
  const top = open.filter((t) => t.star === today).sort(byUrgency)
  const rest = open.filter((t) => t.star !== today && t.dueAt !== undefined)
  const overdue = rest.filter((t) => dayOf(t.dueAt!) < today).sort(byUrgency)
  const due = rest.filter((t) => dayOf(t.dueAt!) === today)
  const schedule = due.filter((t) => t.hasTime).sort((a, b) => a.dueAt! - b.dueAt!)
  const anytime = due.filter((t) => !t.hasTime).sort(byUrgency)
  const doneToday = tasks.filter((t) => t.status === 'done' && !t.deletedAt && t.doneAt && dayOf(t.doneAt) === today)
  const left = top.length + overdue.length + due.length
  return { overdue, top, anytime, schedule, doneToday, left, total: left + doneToday.length }
}

/** Overdue + due today: the number on the Tasks tab. */
export const dueCount = (tasks: Task[], now: number) =>
  tasks.filter((t) => t.status === 'todo' && !t.deletedAt && t.dueAt !== undefined && dayOf(t.dueAt) <= dayOf(now)).length

/** The next 14 days, days without tasks skipped. */
export function upcoming(tasks: Task[], now: number) {
  const today = dayOf(now)
  const days = new Map<number, Task[]>()
  for (const t of tasks) {
    if (t.status !== 'todo' || t.deletedAt || t.dueAt === undefined) continue
    const day = dayOf(t.dueAt)
    if (day <= today || day > today + 14) continue
    days.set(day, [...(days.get(day) ?? []), t])
  }
  return [...days].sort((a, b) => a[0] - b[0]).map(([day, list]) => ({ day, tasks: list.sort(byUrgency) }))
}
