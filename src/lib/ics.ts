// Calendar file, so the phone itself can ring for a task.
import { dayOf, isoDay } from './dates'
import type { Task } from './types'

const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')
const stamp = (ts: number) => new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

export function taskICS(task: Task, now = Date.now()): string {
  if (task.dueAt === undefined) throw new Error('Set a due date first')
  const day = dayOf(task.dueAt)
  const when = task.hasTime
    ? [`DTSTART:${stamp(task.dueAt)}`, `DTEND:${stamp(task.dueAt + 30 * 60_000)}`]
    : [`DTSTART;VALUE=DATE:${isoDay(day).replace(/-/g, '')}`, `DTEND;VALUE=DATE:${isoDay(day + 1).replace(/-/g, '')}`]
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Life Hub//EN',
    'BEGIN:VEVENT',
    `UID:${task.id}@lifehub`,
    `DTSTAMP:${stamp(now)}`,
    ...when,
    `SUMMARY:${escape(task.title)}`,
    ...(task.notes ? [`DESCRIPTION:${escape(task.notes)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(task.title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
