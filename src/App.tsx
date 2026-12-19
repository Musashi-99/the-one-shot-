import { ChartColumn, House, ListTree, Plus, Settings as Cog, Wallet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { downloadFile, type App as AppApi, type SheetState, type Tab } from './context'
import { EntrySheet } from './components/forms'
import { recordTitle } from './components/ui'
import { isoDate } from './lib/dates'
import { exportCSV, exportJSON } from './lib/importer'
import { loadSettings, saveSettings, type Settings as SettingsData } from './lib/settings'
import { openStore, type Store } from './lib/store'
import type { Rec } from './lib/types'
import Analytics from './screens/Analytics'
import Home from './screens/Home'
import Import from './screens/Import'
import Money from './screens/Money'
import Plan from './screens/Plan'
import Settings from './screens/Settings'

const NAV = [
  ['home', 'Home', House],
  ['plan', 'Plan', ListTree],
  ['money', 'Money', Wallet],
  ['analytics', 'Analytics', ChartColumn],
  ['settings', 'Settings', Cog],
] as const

const SCREENS = { home: Home, plan: Plan, money: Money, analytics: Analytics, settings: Settings, import: Import }

const tabFromHash = (): Tab => {
  const name = location.hash.slice(2)
  return Object.hasOwn(SCREENS, name) ? (name as Tab) : 'home'
}

// one store for the life of the page (also survives StrictMode's double effects)
let storePromise: Promise<Store> | null = null

export default function App() {
  const storeRef = useRef<Store | null>(null)
  const [records, setRecords] = useState<Rec[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [settings, setSettings] = useState(loadSettings)
  const [now, setNow] = useState(Date.now)
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const [toast, setToast] = useState<{ text: string; undo?: Rec } | null>(null)
  const toastTimer = useRef(0)

  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => false)
    storePromise ??= openStore()
    storePromise
      .then(async (store) => {
        storeRef.current = store
        setRecords(await store.all())
      })
      .catch(() => setFailed(true))

    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, 20_000)
    const onHash = () => {
      setTab(tabFromHash())
      window.scrollTo(0, 0)
    }
    // another tab may have changed the data while this one was in the background
    const onVisible = () => {
      tick()
      if (!document.hidden) void storeRef.current?.all().then(setRecords)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('hashchange', onHash)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])

  useEffect(() => saveSettings(settings), [settings])

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121211' : '#ffffff')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings.theme])

  function showToast(text: string, undo?: Rec) {
    clearTimeout(toastTimer.current)
    setToast({ text, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 6000 : 3000)
  }

  /** Run a write, then re-read so the screen shows exactly what is stored. */
  async function write(action: (store: Store) => Promise<void>) {
    try {
      await action(storeRef.current!)
      setRecords(await storeRef.current!.all())
      setNow(Date.now())
      return true
    } catch (error) {
      console.error(error)
      showToast('Could not save. Please try again.')
      return false
    }
  }

  if (failed) return <p className="shell" role="alert">Your data could not be opened. Close other tabs of this app and reload.</p>
  if (!records) return <p className="shell text-muted">Loading…</p>

  const update = (patch: Partial<SettingsData>) => setSettings((s) => ({ ...s, ...patch }))

  const app: AppApi = {
    records,
    settings,
    now,
    mode: storeRef.current!.mode,
    save: (list) => write((store) => store.put(list)),
    remove: async (record) => {
      if (await write((store) => store.remove(record.id))) showToast(`Deleted ${recordTitle(record)}`, record)
    },
    replaceAll: (list) => write((store) => store.replaceAll(list)),
    update,
    openSheet: (state) => flushSync(() => setSheet(state)), // stays in the tap, so the keypad opens
    go: (next) => {
      location.hash = next === 'home' ? '/' : `/${next}`
    },
    toast: showToast,
    exportFile: async (format) => {
      const name = `expense-tracker-${isoDate(Date.now())}.${format}`
      const ok =
        format === 'csv'
          ? await downloadFile(name, '\uFEFF' + exportCSV(records), 'text/csv')
          : await downloadFile(name, exportJSON(records, { period: settings.period, name: settings.name }), 'application/json')
      if (ok) {
        update({ lastBackup: Date.now() })
        showToast(`Saved ${name}`)
      }
    },
  }

  const Screen = SCREENS[tab]

  return (
    <>
      <main className="shell">
        <Screen app={app} />
      </main>

      {tab !== 'import' && (
        <button
          className="press fixed right-[max(16px,calc(50vw-224px))] bottom-[calc(env(safe-area-inset-bottom)+84px)] z-20 grid size-14 place-items-center rounded-full bg-bright text-white shadow-[0_8px_24px_rgb(15_61_42/0.35)]"
          onClick={() => app.openSheet({ type: 'expense' })}
          aria-label="Add expense"
        >
          <Plus size={28} aria-hidden />
        </button>
      )}

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-[480px] rounded-t-[20px] border-t border-line bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(15_61_42/0.07)]">
        <ul className="grid grid-cols-5">
          {NAV.map(([id, label, Icon]) => (
            <li key={id}>
              <a
                href={id === 'home' ? '#/' : `#/${id}`}
                aria-current={tab === id ? 'page' : undefined}
                className={`press flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] ${tab === id ? 'font-semibold text-brand' : 'text-muted'}`}
              >
                <Icon size={24} strokeWidth={1.5} aria-hidden />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+152px)] z-30 flex justify-center px-4">
        {toast && (
          <div className="pointer-events-auto flex min-h-12 max-w-[440px] items-center gap-3 rounded-xl bg-ink px-4 text-sm text-bg shadow-lg">
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.undo && (
              <button
                className="min-h-11 flex-none px-2 font-bold underline"
                onClick={async () => {
                  const record = toast.undo!
                  setToast(null)
                  await app.save([record])
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>

      {sheet && <EntrySheet app={app} state={sheet} onClose={() => setSheet(null)} />}
    </>
  )
}
