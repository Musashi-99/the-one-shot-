// Optional daily limit: the user picks the dates the money has to last.
import { useState, type FormEvent } from 'react'
import { dayFromISO, dayOf, isoDay } from '../lib/dates'
import { updateSettings, useStore } from '../db/store'
import { toast } from './overlay'
import { Field } from './ui'

export function PlanForm({ onDone }: { onDone?(): void }) {
  const plan = useStore().settings.dailyPlan
  const [start, setStart] = useState(plan?.start ?? '')
  const [end, setEnd] = useState(plan?.end ?? '')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!end) return setError('Choose the date your money has to last until.')
    const from = start || isoDay(dayOf(Date.now()))
    const length = dayFromISO(end) - dayFromISO(from)
    if (length < 0 || length > 730) return setError('The end date must be on or after the start date, within two years.')
    await updateSettings({ dailyPlan: { start: from, end } })
    setStart(from)
    setError('')
    toast('Daily limit set')
    onDone?.()
  }
  async function clear() {
    await updateSettings({ dailyPlan: undefined })
    setStart('')
    setEnd('')
    toast('Daily limit removed')
    onDone?.()
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-2 min-[360px]:grid-cols-2">
        <Field label="From (empty = today)"><input type="date" className="field" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Until"><input type="date" className="field" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-expense">{error}</p>}
      <button className="btn btn-primary mt-3 w-full">Save daily limit</button>
      {plan && <button type="button" className="btn mt-1 w-full text-muted" onClick={() => void clear()}>Remove daily limit</button>}
    </form>
  )
}
