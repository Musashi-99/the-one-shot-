import { Copy, Download, FileJson, FileUp, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { copyText, type App } from '../context'
import { PageHeader } from '../components/ui'
import { DAY_MS, dayFromISO } from '../lib/dates'
import { exportCSV } from '../lib/importer'
import { DEFAULT_PERIOD } from '../lib/types'

export default function Settings({ app }: { app: App }) {
  const { settings, records, now } = app
  const [start, setStart] = useState(settings.period.start)
  const [end, setEnd] = useState(settings.period.end)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])
  useEffect(() => {
    setStart(settings.period.start)
    setEnd(settings.period.end)
  }, [settings.period])

  const invalid = !start || !end || dayFromISO(end) < dayFromISO(start) || dayFromISO(end) - dayFromISO(start) > 730
  const changePeriod = (nextStart: string, nextEnd: string) => {
    setStart(nextStart)
    setEnd(nextEnd)
    const length = nextStart && nextEnd ? dayFromISO(nextEnd) - dayFromISO(nextStart) : -1
    if (length >= 0 && length <= 730) app.update({ period: { start: nextStart, end: nextEnd } })
  }

  const backupDays = settings.lastBackup ? Math.floor((now - settings.lastBackup) / DAY_MS) : null

  async function deleteAll() {
    if (!window.confirm(`Delete all ${records.length} entries from this device? This cannot be undone. Export a backup first if you might need them.`)) return
    if (await app.replaceAll([])) app.toast('All data deleted')
  }

  return (
    <>
      <PageHeader app={app} title={['App', 'Settings']} />

      <section className="card">
        <h2 className="section-title mb-3">You</h2>
        <label>
          <span className="label">Your name (for the greeting)</span>
          <input className="field" maxLength={30} autoComplete="given-name" value={settings.name} onChange={(e) => app.update({ name: e.target.value })} />
        </label>
      </section>

      <section className="card mt-3">
        <h2 className="section-title mb-3">Period</h2>
        <div className="grid gap-2 min-[360px]:grid-cols-2">
          <label className="min-w-0">
            <span className="label">Start date</span>
            <input type="date" className="field" value={start} onChange={(e) => changePeriod(e.target.value, end)} />
          </label>
          <label className="min-w-0">
            <span className="label">End date</span>
            <input type="date" className="field" value={end} onChange={(e) => changePeriod(start, e.target.value)} />
          </label>
        </div>
        {invalid && <p role="alert" className="mt-2 text-sm text-expense">The end date must be on or after the start date, within two years.</p>}
        <button className="mt-1 min-h-11 text-sm font-medium text-brand" onClick={() => app.update({ period: DEFAULT_PERIOD })}>
          Reset to 15 Dec 2026 – 9 Jan 2027
        </button>
      </section>

      <section className="card mt-3">
        <h2 className="section-title mb-3">Theme</h2>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Theme">
          {(['system', 'light', 'dark'] as const).map((theme) => (
            <button key={theme} className="chip justify-center capitalize" aria-pressed={settings.theme === theme} onClick={() => app.update({ theme })}>
              {theme}
            </button>
          ))}
        </div>
        <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm">
          Remind me in the app when nothing is logged today
          <input type="checkbox" className="size-6 flex-none accent-[#1b6b45]" checked={settings.reminders} onChange={(e) => app.update({ reminders: e.target.checked })} />
        </label>
      </section>

      <section className="card mt-3">
        <h2 className="section-title">Data</h2>
        <p className="mb-3 text-sm text-muted">
          Last backup: {backupDays === null ? 'never' : backupDays === 0 ? 'today' : `${backupDays} ${backupDays === 1 ? 'day' : 'days'} ago`} · {records.length} entries
        </p>
        <div className="grid gap-2">
          <button className="btn btn-primary" onClick={() => void app.exportFile('csv')}>
            <Download size={18} aria-hidden /> Download CSV
          </button>
          <button className="btn btn-secondary" onClick={() => void app.exportFile('json')}>
            <FileJson size={18} aria-hidden /> Download JSON backup
          </button>
          <button className="btn btn-secondary" onClick={async () => app.toast((await copyText(exportCSV(records))) ? 'Copied!' : 'Copy blocked')}>
            <Copy size={18} aria-hidden /> Copy as CSV
          </button>
          <button className="btn btn-secondary" onClick={() => app.go('import')}>
            <FileUp size={18} aria-hidden /> Import
          </button>
          <button className="btn btn-danger" onClick={() => void deleteAll()} disabled={!records.length}>
            <Trash2 size={18} aria-hidden /> Delete all data
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">
          Saved in this browser only. Download a backup often.
          {persisted !== null && (persisted ? ' The browser has agreed to keep this data.' : ' Add the app to your Home Screen so the browser is less likely to clear it.')}
        </p>
      </section>

      <section className="card mt-3 text-sm">
        <h2 className="section-title mb-2">Add to Home Screen</h2>
        <p><strong>iPhone:</strong> open in Safari → Share button → “Add to Home Screen” → Add.</p>
        <p className="mt-1"><strong>Android:</strong> open in Chrome → ⋮ menu → “Install app” or “Add to Home screen”.</p>
        <p className="mt-2 text-xs text-muted">
          On iPhone the Home Screen app keeps its own data, separate from Safari. Install first, then add or import your entries.
        </p>
      </section>
    </>
  )
}
