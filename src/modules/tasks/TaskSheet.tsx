import { CalendarPlus, Mail, Star, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { dayFromISO, dayOf, inputTime, isoDate, isoDay, fromInputs, weekday } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { taskICS } from '../../lib/ics'
import type { Repeat, Task, TaskStatus } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { copyText, downloadFile } from '../../app/files'
import { remove, toast } from '../../app/overlay'
import { Field, Sheet, toTags } from '../../app/ui'
import { noteTitle } from '../notes/model'
import { newTask, toggleDone } from './model'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function TaskSheet({ task, onClose }: { task?: Task; onClose(): void }) {
  const { data } = useStore()
  const today = dayOf(Date.now())
  const [title, setTitle] = useState(task?.title ?? '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'todo')
  const [date, setDate] = useState(task ? (task.dueAt === undefined ? '' : isoDate(task.dueAt)) : isoDay(today))
  const [time, setTime] = useState(task?.hasTime ? inputTime(task.dueAt!) : '')
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 0)
  const [person, setPerson] = useState(task?.person ?? '')
  const [repeat, setRepeat] = useState<Repeat | undefined>(task?.repeat)
  const [checklist, setChecklist] = useState(task?.checklist ?? [])
  const [item, setItem] = useState('')
  const [tags, setTags] = useState(task?.tags.join(' ') ?? '')
  const [links, setLinks] = useState(task?.links ?? [])
  const [starred, setStarred] = useState(task?.star === today)
  const [mail, setMail] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)

  const people = [...new Set(data.tasks.flatMap((t) => (t.person ? [t.person] : [])))]
  const snippets = data.notes.filter((n) => n.isSnippet)
  const topCount = data.tasks.filter((t) => t.star === today && t.status === 'todo' && t.id !== task?.id).length

  function build(): Task {
    const name = person.trim().replace(/^@/, '')
    const extra = item.trim() ? [{ id: newId(), text: item.trim(), done: false }] : []
    return {
      ...(task ?? newTask({ id: newId(), title: '' })),
      title: title.trim(),
      notes,
      status,
      doneAt: status === 'done' ? (task?.doneAt ?? Date.now()) : undefined,
      dueAt: date ? fromInputs(date, time || '00:00') : undefined,
      hasTime: Boolean(date && time),
      priority,
      person: name || undefined,
      waitingSince: status === 'waiting' ? (task?.waitingSince ?? Date.now()) : undefined,
      repeat,
      checklist: [...checklist, ...extra],
      tags: toTags(tags),
      links,
      star: starred ? today : undefined,
    }
  }

  async function submit() {
    if (!title.trim()) return setError('Give the task a title.')
    if (await save('tasks', build())) onClose()
  }
  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setTouched(true)
  }

  const due: [string, number][] = [
    ['Today', today],
    ['Tomorrow', today + 1],
    ['Weekend', today + (((6 - weekday(today) + 7) % 7) || 7)],
    ['Next week', today + (((1 - weekday(today) + 7) % 7) || 7)],
  ]
  const chip = (label: string, on: boolean, run: () => void) => (
    <button type="button" key={label} className="chip" aria-pressed={on} onClick={() => { run(); setTouched(true) }}>{label}</button>
  )

  return (
    <Sheet title={task ? 'Task' : 'New task'} onClose={onClose} dirty={touched} full>
      <div className="flex items-start gap-2">
        {task && (
          <input type="checkbox" className="check mt-3" aria-label="Done" checked={task.status === 'done'} onChange={() => { void toggleDone(build()); onClose() }} />
        )}
        <textarea className="field !min-h-12 resize-none !text-lg font-semibold" rows={2} aria-label="Title" data-autofocus={task ? undefined : true} placeholder="What needs doing?" value={title} onChange={(e) => change(setTitle)(e.target.value)} />
      </div>

      <div className="divide-y divide-line">
        <section className="py-3">
          <p className="label">Due</p>
          <div className="flex flex-wrap gap-2">
            {due.map(([label, day]) => chip(label, date === isoDay(day), () => setDate(date === isoDay(day) ? '' : isoDay(day))))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <input type="date" className="field" aria-label="Pick date" value={date} onChange={(e) => change(setDate)(e.target.value)} />
            <input type="time" className="field" aria-label="Time" value={time} onChange={(e) => change(setTime)(e.target.value)} />
          </div>
        </section>

        <section className="py-3">
          <p className="label">Status</p>
          <div className="flex flex-wrap gap-2">
            {(['todo', 'waiting', 'someday'] as const).map((s) => chip(s === 'todo' ? 'To do' : s === 'waiting' ? 'Waiting' : 'Someday', status === s, () => setStatus(s)))}
          </div>
        </section>

        <section className="py-3">
          <p className="label">Priority</p>
          <div className="flex gap-2">
            {(['None', 'Low', 'Med', 'High'] as const).map((label, i) => (
              <button type="button" key={label} className="chip flex-1 justify-center !px-1" aria-pressed={priority === i} onClick={() => change(setPriority)(i as Task['priority'])}>
                {i > 0 && <span className={`dot p${i}`} aria-hidden />}{label}
              </button>
            ))}
          </div>
          <button type="button" className="chip mt-2" aria-pressed={starred} disabled={!starred && topCount >= 3} onClick={() => change(setStarred)(!starred)}>
            <Star size={16} fill={starred ? 'currentColor' : 'none'} aria-hidden />
            {!starred && topCount >= 3 ? 'Top 3 is full' : 'Top 3 for today'}
          </button>
        </section>

        <section className="py-3">
          <Field label="Person">
            <input className="field" list="people" placeholder="Who is this with?" value={person} onChange={(e) => change(setPerson)(e.target.value)} />
          </Field>
          <datalist id="people">{people.map((p) => <option key={p} value={p} />)}</datalist>
        </section>

        <section className="py-3">
          <Field label="Repeat">
            <select className="field" value={repeat?.freq ?? ''} onChange={(e) => change(setRepeat)(e.target.value ? { freq: e.target.value as Repeat['freq'], every: e.target.value === 'custom' ? 2 : 1 } : undefined)}>
              <option value="">None</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom (every N days)</option>
            </select>
          </Field>
          {repeat?.freq === 'custom' && (
            <Field label="Every how many days" className="mt-2">
              <input type="number" min={1} className="field" value={repeat.every} onChange={(e) => change(setRepeat)({ ...repeat, every: Math.max(1, Number(e.target.value) || 1) })} />
            </Field>
          )}
          {repeat?.freq === 'weekly' && (
            <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Repeat on">
              {DAYS.map((d, i) => {
                const on = repeat.days?.includes(i) ?? (date ? weekday(dayFromISO(date)) === i : false)
                return (
                  <button type="button" key={d} className="chip justify-center !px-0 !text-xs" aria-pressed={on} onClick={() => change(setRepeat)({ ...repeat, days: repeat.days?.includes(i) ? repeat.days.filter((x) => x !== i) : [...(repeat.days ?? []), i] })}>
                    {d}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="py-3">
          <p className="label">Checklist</p>
          {checklist.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" className="check" checked={c.done} onChange={() => change(setChecklist)(checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))} />
                <span className={`min-w-0 break-words ${c.done ? 'text-muted line-through' : ''}`}>{c.text}</span>
              </label>
              <button type="button" className="grid size-11 place-items-center text-muted" aria-label={`Remove ${c.text}`} onClick={() => change(setChecklist)(checklist.filter((x) => x.id !== c.id))}>
                <X size={16} aria-hidden />
              </button>
            </div>
          ))}
          <input
            className="field"
            aria-label="Add checklist item"
            placeholder="+ Add item"
            value={item}
            onChange={(e) => change(setItem)(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && item.trim()) {
                e.preventDefault()
                setChecklist([...checklist, { id: newId(), text: item.trim(), done: false }])
                setItem('')
              }
            }}
          />
        </section>

        <section className="space-y-3 py-3">
          <Field label="Notes">
            <textarea className="field" rows={3} value={notes} onChange={(e) => change(setNotes)(e.target.value)} />
          </Field>
          <Field label="Tags">
            <input className="field" placeholder="work home" value={tags} onChange={(e) => change(setTags)(e.target.value)} />
          </Field>
          <Field label="Link a note or trip">
            <select className="field" value="" onChange={(e) => { const [type, id] = e.target.value.split(':'); if (id) change(setLinks)([...links, { type: type as 'note' | 'trip', id }]) }}>
              <option value="">Choose…</option>
              {data.trips.map((t) => <option key={t.id} value={`trip:${t.id}`}>{t.emoji} {t.name}</option>)}
              {data.notes.slice(0, 40).map((n) => <option key={n.id} value={`note:${n.id}`}>{noteTitle(n)}</option>)}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            {links.map((l) => {
              const found = l.type === 'trip' ? data.trips.find((t) => t.id === l.id)?.name : l.type === 'note' ? data.notes.filter((n) => n.id === l.id).map(noteTitle)[0] : data.tasks.find((t) => t.id === l.id)?.title
              return (
                <span key={l.id} className="chip !border-line !bg-transparent !pr-0">
                  <Link className="max-w-40 truncate" to={l.type === 'trip' ? `/trips/${l.id}` : l.type === 'note' ? `/notes/${l.id}` : `/tasks?task=${l.id}`}>{found ?? '(deleted)'}</Link>
                  <button type="button" className="grid size-11 place-items-center" aria-label="Remove link" onClick={() => change(setLinks)(links.filter((x) => x !== l))}>
                    <X size={14} aria-hidden />
                  </button>
                </span>
              )
            })}
          </div>
        </section>
      </div>

      <div className="grid gap-2">
        {date && title.trim() && (
          <button type="button" className="btn btn-secondary" onClick={() => void downloadFile('task.ics', taskICS(build()), 'text/calendar')}>
            <CalendarPlus size={18} aria-hidden /> Add to calendar (.ics)
          </button>
        )}
        {person.trim() && (
          <button type="button" className="btn btn-secondary" aria-expanded={mail} onClick={() => setMail(!mail)}>
            <Mail size={18} aria-hidden /> Draft email
          </button>
        )}
        {mail && person.trim() && (
          <div className="rounded-2xl bg-surface p-3">
            {snippets.length === 0 && <p className="text-sm text-muted">Save an email template as a snippet in Notes to reuse it here.</p>}
            {[...snippets.map((n) => ({ id: n.id, subject: noteTitle(n), body: n.body })), { id: 'plain', subject: title, body: 'Hi {name},\n\nJust following up.\n\nThanks' }].map((s) => {
              const body = s.body.replace(/\{name\}/gi, person.trim().replace(/^@/, ''))
              return (
                <div key={s.id} className="mt-2 border-t border-line pt-2 first:mt-0 first:border-0 first:pt-0">
                  <p className="text-sm font-semibold">{s.subject}</p>
                  <p className="line-clamp-4 text-sm whitespace-pre-wrap text-muted">{body}</p>
                  <div className="mt-1 flex gap-2">
                    <button type="button" className="btn btn-secondary !min-h-11 flex-1" onClick={async () => toast((await copyText(body)) ? 'Copied!' : 'Copy blocked')}>Copy</button>
                    <a className="btn btn-primary !min-h-11 flex-1" href={`mailto:?subject=${encodeURIComponent(s.subject)}&body=${encodeURIComponent(body)}`}>Open in mail app</a>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {task && (
          <button type="button" className="btn text-expense" onClick={() => { void remove('tasks', 'task', task); onClose() }}>Delete task</button>
        )}
      </div>

      <div className="sticky-save">
        {error && <p role="alert" className="mb-1 text-sm text-expense">{error}</p>}
        <button className="btn btn-primary w-full" onClick={() => void submit()}>Save</button>
      </div>
    </Sheet>
  )
}
