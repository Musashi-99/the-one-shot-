// The "+" sheet: one box, a suggestion, four types. Nothing is guessed silently.
import { CheckSquare, Inbox, Mic, Sparkles, StickyNote, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { dayOf, fromInputs, isoDate, nowSeconds, startOfDay } from '../lib/dates'
import { newId } from '../lib/ids'
import { inrExact, toPaise } from '../lib/money'
import { parseCapture, suggestion, type CaptureKind } from '../lib/parse'
import { tripStatus } from '../lib/trips'
import { destroy, getState, save } from '../db/store'
import { canDictate, dictate } from './files'
import { CATEGORIES, categoryStyle } from './money-ui'
import { closeCapture, toast } from './overlay'
import { newNote } from '../modules/notes/model'
import { newTask } from '../modules/tasks/model'
import { Sheet } from './ui'

const TYPES = [['inbox', 'Inbox', Inbox], ['note', 'Note', StickyNote], ['task', 'Task', CheckSquare], ['expense', 'Expense', Wallet]] as const
const SAVE = { inbox: 'Save to Inbox', note: 'Save note', task: 'Add task', expense: 'Add expense' }

export default function QuickCapture() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<CaptureKind | null>(null)
  const [amount, setAmount] = useState<string | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [due, setDue] = useState<string | null>(null)
  const [priority, setPriority] = useState<number | null>(null)
  const [error, setError] = useState('')

  const parsed = parseCapture(text)
  const kind = picked ?? 'inbox'
  const hint = suggestion(parsed, inrExact)
  const paise = amount === null ? parsed.paise : toPaise(amount)
  const today = dayOf(Date.now())
  const dueDate = due ?? (parsed.dueAt === undefined ? '' : isoDate(parsed.dueAt))
  const note = parsed.kind === 'expense' ? parsed.text : text.trim()
  const chosenCategory = category ?? (kind === 'expense' && note && categoryStyle('', note).name !== 'Other' ? categoryStyle('', note).name : '')

  async function submit(event?: FormEvent, as: CaptureKind = kind) {
    event?.preventDefault()
    const raw = text.trim()
    if (!raw && !(as === 'expense' && paise)) return setError('Type something first.')
    const id = newId()
    let table: 'inbox' | 'notes' | 'tasks' | 'money' = 'inbox'
    let to = '/notes/inbox'
    let ok: boolean
    if (as === 'expense') {
      if (!paise) return setError('Enter an amount more than 0.')
      table = 'money'
      to = '/money'
      const trip = getState().data.trips.find((t) => tripStatus(t, Date.now()) === 'active')
      ok = await save('money', {
        id, type: 'expense', ts: nowSeconds(), paise,
        note: note || chosenCategory || 'Expense',
        category: chosenCategory || undefined,
        tripId: trip?.id,
        countsInPlan: trip && !trip.countsInPlan ? false : undefined,
      })
    } else if (as === 'task') {
      table = 'tasks'
      to = `/tasks?task=${id}`
      const dueAt = dueDate ? (due === null && parsed.dueAt !== undefined ? parsed.dueAt : fromInputs(dueDate)) : undefined
      ok = await save('tasks', newTask({
        id,
        title: parsed.kind === 'task' ? parsed.text : raw,
        dueAt,
        hasTime: due === null && parsed.hasTime,
        priority: (priority ?? parsed.priority) as 0 | 1 | 2 | 3,
        person: parsed.person,
        tags: parsed.tags,
      }))
    } else if (as === 'note') {
      table = 'notes'
      to = `/notes/${id}`
      ok = await save('notes', newNote({ id, body: raw, tags: parsed.tags }))
    } else ok = await save('inbox', { id, text: raw })

    if (!ok) return setError('Could not save. Your text is still here.')
    closeCapture()
    toast(as === 'expense' ? 'Expense added' : as === 'task' ? 'Task added' : as === 'note' ? 'Note saved' : 'Saved to Inbox', {
      label: 'Undo',
      run: () => void destroy(table, id),
    }, () => void navigate(to))
  }

  return (
    <Sheet title="Quick capture" onClose={closeCapture} dirty={false}>
      <form onSubmit={submit} noValidate>
        <div className="relative">
          <textarea
            data-autofocus
            className="field !min-h-24 resize-none !py-3 !pr-12 !text-lg"
            rows={3}
            aria-label="Capture"
            placeholder="Type anything… e.g. 250 lunch, call Ravi tomorrow"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !/^(-|\*|\[)/.test(text)) {
                e.preventDefault()
                void submit()
              }
            }}
          />
          {canDictate && (
            <button type="button" className="absolute right-1 bottom-2 grid size-11 place-items-center text-muted" aria-label="Dictate" onClick={() => dictate((t) => setText((v) => `${v} ${t}`.trim()), () => toast('Voice typing is not available right now'))}>
              <Mic size={20} aria-hidden />
            </button>
          )}
        </div>

        {hint && picked !== parsed.kind && (
          <button type="button" className={`tint-${parsed.kind === 'expense' ? 'inbox' : parsed.kind === 'task' ? 'tasks' : 'notes'} mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium`} onClick={() => setPicked(parsed.kind)}>
            <Sparkles size={16} className="flex-none" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{hint}</span>
            <span className="flex-none underline">Use</span>
          </button>
        )}

        <div className="segmented mt-3" role="group" aria-label="Save as">
          {TYPES.map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={kind === id} className="!gap-1" onClick={() => setPicked(id)}>
              <Icon size={16} className="max-[339px]:hidden" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {kind === 'expense' && (
          <div className="mt-3">
            <label className="block w-36">
              <span className="label">Amount (₹)</span>
              <input className="field" inputMode="decimal" value={amount ?? (parsed.paise ? String(parsed.paise / 100) : '')} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Category">
              {CATEGORIES.map((c) => (
                <button type="button" key={c.name} className="chip flex-none" aria-pressed={chosenCategory === c.name} onClick={() => setCategory(chosenCategory === c.name ? '' : c.name)}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {kind === 'task' && (
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Due">
              {[['Today', today], ['Tomorrow', today + 1]].map(([label, day]) => {
                const iso = isoDate(startOfDay(day as number))
                return (
                  <button type="button" key={label} className="chip" aria-pressed={dueDate === iso} onClick={() => setDue(dueDate === iso ? '' : iso)}>
                    {label}
                  </button>
                )
              })}
              <input type="date" className="field !w-auto flex-1" aria-label="Pick due date" value={dueDate} onChange={(e) => setDue(e.target.value)} />
            </div>
            <div className="mt-2 flex gap-2" role="group" aria-label="Priority">
              {['None', 'Low', 'Med', 'High'].map((label, i) => (
                <button type="button" key={label} className="chip flex-1 justify-center !px-1" aria-pressed={(priority ?? parsed.priority) === i} onClick={() => setPriority(i)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <p role="alert" className="mt-2 text-sm text-expense">{error}</p>}
        <button className="btn btn-primary mt-4 w-full">{SAVE[kind]}</button>
      </form>
    </Sheet>
  )
}
