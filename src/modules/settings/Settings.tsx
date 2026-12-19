import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { DAY_MS, dayFromISO, isoDate } from '../../lib/dates'
import { APP_NAME, DEFAULT_PERIOD, type Settings as Prefs } from '../../lib/types'
import { exportBackup, moduleCSV, type CsvKind } from '../../db/backup'
import { allTables, resetApp, TRASH_DAYS, updateSettings, useStore } from '../../db/store'
import { downloadFile } from '../../app/files'
import { hashPin } from '../../app/Lock'
import { toast } from '../../app/overlay'
import { Field, TopBar } from '../../app/ui'

const CSVS: [CsvKind, string][] = [
  ['money', 'Money'], ['notes', 'Notes'], ['tasks', 'Tasks'], ['trips', 'Trips'],
  ['tripItems', 'Itinerary'], ['packing', 'Packing'], ['bookings', 'Bookings'],
]

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card mt-3">
    <h2 className="section-title mb-3">{title}</h2>
    {children}
  </section>
)

export default function Settings() {
  const { settings, trash } = useStore()
  const trashCount = Object.values(trash).reduce((n, rows) => n + rows.length, 0)
  const days = settings.lastBackup ? Math.floor((Date.now() - settings.lastBackup) / DAY_MS) : null
  const due = days === null || days >= settings.backupEveryDays

  async function backup() {
    const name = `life-hub-backup-${isoDate(Date.now())}.json`
    if (await downloadFile(name, exportBackup(allTables(), settings), 'application/json')) {
      await updateSettings({ lastBackup: Date.now() })
      toast(`Saved ${name}`)
    }
  }
  async function csv(kind: CsvKind, label: string) {
    const name = `life-hub-${label.toLowerCase()}-${isoDate(Date.now())}.csv`
    if (await downloadFile(name, '\uFEFF' + moduleCSV(kind, allTables()), 'text/csv')) toast(`Saved ${name}`)
  }
  async function reset() {
    if (window.prompt('This deletes everything on this phone and cannot be undone. Export a backup first. Type DELETE to continue.') !== 'DELETE') return
    await resetApp()
    toast('All data deleted')
  }

  return (
    <>
      <TopBar title="Settings" back="/" />

      <section className="tint-inbox rounded-2xl p-4">
        <p className="mb-2 text-sm text-ink">Your data is saved only on this phone. Export a backup now and then.</p>
        <p className={`mb-2 text-xs font-semibold ${due ? '' : 'text-muted'}`}>
          Last backup: {days === null ? 'never' : days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'} ago`}
        </p>
        <button className="btn btn-primary w-full" onClick={() => void backup()}>Back up now</button>
      </section>

      <Group title="Appearance">
        <div className="segmented" role="group" aria-label="Theme">
          {(['system', 'light', 'dark'] as const).map((theme) => (
            <button key={theme} className="capitalize" aria-pressed={settings.theme === theme} onClick={() => void updateSettings({ theme })}>{theme}</button>
          ))}
        </div>
        <Field label="Your name (for the greeting)" className="mt-3">
          <input className="field" maxLength={30} autoComplete="given-name" value={settings.name} onChange={(e) => void updateSettings({ name: e.target.value })} />
        </Field>
        <label className="mt-2 flex min-h-11 items-center justify-between gap-3 text-sm">
          Remind me in the evening if nothing is logged
          <input type="checkbox" className="check" checked={settings.reminders} onChange={(e) => void updateSettings({ reminders: e.target.checked })} />
        </label>
      </Group>

      <PeriodGroup settings={settings} />

      <Group title="Data">
        <div className="grid gap-2">
          <button className="btn btn-primary" onClick={() => void backup()}>Export everything (JSON)</button>
          <Link className="btn btn-secondary" to="/settings/import">Import backup or CSV</Link>
        </div>
        <p className="label mt-3">Export CSV</p>
        <div className="flex flex-wrap gap-2">
          {CSVS.map(([kind, label]) => <button key={kind} className="chip" onClick={() => void csv(kind, label)}>{label}</button>)}
        </div>
        <Field label="Remind me to back up every (days)" className="mt-3">
          <select className="field" value={settings.backupEveryDays} onChange={(e) => void updateSettings({ backupEveryDays: Number(e.target.value) })}>
            {[...new Set([3, 5, 7, 14, 30, settings.backupEveryDays])].sort((a, b) => a - b).map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
      </Group>

      <Storage />
      <Privacy settings={settings} />

      <Group title="More">
        <Link className="flex min-h-14 items-center justify-between" to="/settings/trash">
          <span>Trash</span>
          <span className="text-sm text-muted">{trashCount} · kept {TRASH_DAYS} days ›</span>
        </Link>
        <details className="border-t border-line">
          <summary className="flex min-h-14 items-center">Add to Home Screen</summary>
          <p className="text-sm"><strong>iPhone:</strong> open in Safari → Share → “Add to Home Screen” → Add.</p>
          <p className="text-sm"><strong>Android:</strong> open in Chrome → ⋮ → “Install app”.</p>
          <p className="mt-1 mb-2 text-xs text-muted">Add this app to your Home Screen for safer storage. On iPhone, install first, then add data.</p>
        </details>
        <details className="border-t border-line">
          <summary className="flex min-h-14 items-center">About</summary>
          <p className="mb-2 text-sm text-muted">{APP_NAME}: money, notes, tasks and trips in one offline app. No account, no server, no tracking.</p>
        </details>
        <button className="btn w-full border-t border-line text-expense" onClick={() => void reset()}>Reset app</button>
      </Group>
    </>
  )
}

function PeriodGroup({ settings }: { settings: Prefs }) {
  const [start, setStart] = useState(settings.period.start)
  const [end, setEnd] = useState(settings.period.end)
  useEffect(() => {
    setStart(settings.period.start)
    setEnd(settings.period.end)
  }, [settings.period])
  const valid = (s: string, e: string) => Boolean(s && e) && dayFromISO(e) >= dayFromISO(s) && dayFromISO(e) - dayFromISO(s) <= 730
  const change = (s: string, e: string) => {
    setStart(s)
    setEnd(e)
    if (valid(s, e)) void updateSettings({ period: { start: s, end: e } })
  }
  return (
    <Group title="Money period">
      <div className="grid gap-2 min-[360px]:grid-cols-2">
        <Field label="Start date"><input type="date" className="field" value={start} onChange={(e) => change(e.target.value, end)} /></Field>
        <Field label="End date"><input type="date" className="field" value={end} onChange={(e) => change(start, e.target.value)} /></Field>
      </div>
      {!valid(start, end) && <p role="alert" className="mt-2 text-sm text-expense">The end date must be on or after the start date, within two years.</p>}
      <button className="mt-1 min-h-11 text-sm font-medium text-brand" onClick={() => void updateSettings({ period: DEFAULT_PERIOD })}>Reset to 15 Dec 2026 – 9 Jan 2027</button>
      <p className="text-xs text-muted">All amounts are in Indian rupees (₹).</p>
    </Group>
  )
}

function Storage() {
  const [used, setUsed] = useState<{ usage: number; quota: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsed({ usage: e.usage ?? 0, quota: e.quota ?? 0 }))
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])
  const mb = (n: number) => (n < 1e6 ? `${Math.ceil(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`)
  return (
    <Group title="Storage">
      {used ? (
        <>
          <div className="h-2 rounded-full bg-line"><div className="bar bg-bright" style={{ width: `${Math.max(1, Math.min(100, (used.usage / (used.quota || 1)) * 100))}%` }} /></div>
          <p className="mt-1 text-sm">{mb(used.usage)} of about {mb(used.quota)}</p>
        </>
      ) : (
        <p className="text-sm text-muted">The browser does not report storage use.</p>
      )}
      <p className="mt-2 text-sm text-muted">
        Keep my data safe: {persisted === null ? 'unknown' : persisted ? 'on' : 'not yet granted'}
      </p>
      {persisted === false && (
        <button className="btn btn-secondary mt-2 w-full" onClick={async () => { const ok = await navigator.storage.persist(); setPersisted(ok); if (!ok) toast('Add the app to your Home Screen, then try again') }}>
          Ask the browser to keep it
        </button>
      )}
    </Group>
  )
}

function Privacy({ settings }: { settings: Prefs }) {
  const [pin, setPin] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{4,8}$/.test(pin)) return toast('Use 4 to 8 digits')
    await updateSettings({ lock: await hashPin(pin) })
    setPin('')
    toast('App lock is on')
  }
  return (
    <Group title="Privacy">
      {settings.lock ? (
        <button className="btn btn-secondary w-full" onClick={() => { void updateSettings({ lock: undefined }); toast('App lock is off') }}>Turn off app lock</button>
      ) : (
        <form onSubmit={submit} className="flex items-end gap-2">
          <Field label="App lock PIN" className="flex-1">
            <input className="field" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
          </Field>
          <button className="btn btn-secondary">Set PIN</button>
        </form>
      )}
      <p className="mt-2 text-xs text-muted">Keeps casual snoopers out. It is not strong encryption. If you forget the PIN you must clear the site data.</p>
    </Group>
  )
}
