import { useState, type FormEvent } from 'react'
import { fmtDateTime } from '../../lib/dates'
import { syncIsOn, syncNow, turnOffSync, turnOnSync, useSync } from '../../db/sync'
import { toast } from '../../app/overlay'
import { Field } from '../../app/ui'

const TOKEN_PAGE = 'https://github.com/settings/tokens/new?scopes=gist&description=Life%20Hub%20sync'

export default function SyncSettings() {
  const { busy, last, error } = useSync()
  const [on, setOn] = useState(syncIsOn)
  const [token, setToken] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!token.trim()) return setProblem('Paste your GitHub token.')
    if (passphrase.length < 8) return setProblem('Use a passphrase of at least 8 characters.')
    setProblem('')
    try {
      await turnOnSync(token.trim(), passphrase)
      setOn(true)
      setToken('')
      setPassphrase('')
      toast('Sync is on')
    } catch (e) {
      setProblem((e as Error).message)
    }
  }

  if (on)
    return (
      <>
        <p className="text-sm" data-testid="sync-status">
          {busy ? 'Syncing…' : last ? `Last synced ${fmtDateTime(last)}` : 'Sync is on'}
        </p>
        {error && <p role="alert" className="mt-1 text-sm text-expense">{error}</p>}
        <button className="btn btn-primary mt-3 w-full" disabled={busy} onClick={() => void syncNow()}>Sync now</button>
        <button className="btn mt-1 w-full text-muted" onClick={() => { turnOffSync(); setOn(false); toast('Sync is off on this device') }}>Turn off on this device</button>
      </>
    )

  return (
    <form onSubmit={submit} noValidate>
      <p className="mb-2 text-sm text-muted">Keep your laptop and phone the same. Do these steps on both, with the same passphrase.</p>
      <ol className="mb-2 list-decimal pl-5 text-sm">
        <li>Create a GitHub token with only the “gist” permission.</li>
        <li>Paste it below and choose a passphrase.</li>
      </ol>
      <a className="see-all" href={TOKEN_PAGE} target="_blank" rel="noopener noreferrer">Create the token on GitHub →</a>
      <Field label="GitHub token">
        <input className="field" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
      </Field>
      <Field label="Sync passphrase" className="mt-2">
        <input className="field" type="password" autoComplete="off" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
      </Field>
      {problem && <p role="alert" className="mt-2 text-sm text-expense">{problem}</p>}
      <button className="btn btn-primary mt-3 w-full" disabled={busy}>{busy ? 'Connecting…' : 'Turn on sync'}</button>
      <p className="mt-2 text-xs text-muted">Data is encrypted on this device before upload. Without the passphrase the uploaded copy cannot be read, so do not forget it.</p>
    </form>
  )
}
