// App shell: routes, bottom tabs, the floating "+" and the global sheets.
import { House, Notebook, Plane, Plus, SquareCheck, Wallet } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import { dueCount } from '../lib/tasks'
import { getState, init, SYNC_KEY, useStore } from '../db/store'
import Home from '../modules/home/Home'
import Lock from './Lock'
import { EntrySheet } from './money-ui'
import { clearToast, closeEntry, openCapture, toast, useOverlay } from './overlay'

const QuickCapture = lazy(() => import('./QuickCapture'))
const SearchOverlay = lazy(() => import('./SearchOverlay'))
const Money = lazy(() => import('../modules/money/Money'))
const Analytics = lazy(() => import('../modules/money/Analytics'))
const Notes = lazy(() => import('../modules/notes/Notes'))
const InboxTriage = lazy(() => import('../modules/notes/Inbox'))
const Editor = lazy(() => import('../modules/notes/Editor'))
const Tasks = lazy(() => import('../modules/tasks/Tasks'))
const Trips = lazy(() => import('../modules/trips/Trips'))
const TripDetail = lazy(() => import('../modules/trips/TripDetail'))
const Settings = lazy(() => import('../modules/settings/Settings'))
const Import = lazy(() => import('../modules/settings/Import'))
const Trash = lazy(() => import('../modules/settings/Trash'))

const TABS = [['/', 'Home', House], ['/money', 'Money', Wallet], ['/notes', 'Notes', Notebook], ['/tasks', 'Tasks', SquareCheck], ['/trips', 'Trips', Plane]] as const

const scrolls = new Map<string, number>()

/** Keeps each screen's scroll position while you move around. */
function useScrollMemory(path: string) {
  useEffect(() => {
    window.scrollTo(0, scrolls.get(path) ?? 0)
    const remember = () => scrolls.set(path, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [path])
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? (
      <div role="alert" className="py-10 text-center">
        <p className="mb-3 font-semibold">This screen could not open.</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
      </div>
    ) : (
      this.props.children
    )
  }
}

export default function Shell() {
  const [ready, setReady] = useState(false)
  const { data, settings, persistent } = useStore()
  const overlay = useOverlay()
  const { pathname } = useLocation()
  const [locked, setLocked] = useState(false)
  useScrollMemory(pathname)

  useEffect(() => {
    // lock only on opening the app, not the moment a PIN is set
    void init().then(() => {
      setLocked(Boolean(getState().settings.lock))
      setReady(true)
      // the sync code is only downloaded by people who use it
      if (localStorage.getItem(SYNC_KEY)) void import('../db/sync').then((sync) => sync.startSync())
    })
    const failed = () => toast('Could not save. Please try again.')
    window.addEventListener('lh-save-failed', failed)
    // lock again when the app has been in the background for a minute
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('lh-save-failed', failed)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  // hide the tabs while the on-screen keyboard is up (it shrinks the visual viewport)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const check = () => document.body.classList.toggle('kb', window.innerHeight - viewport.height > 150)
    viewport.addEventListener('resize', check)
    return () => viewport.removeEventListener('resize', check)
  }, [])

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

  if (!ready) return <p className="shell text-muted">Loading…</p>
  if (settings.lock && locked) return <Lock lock={settings.lock} onOpen={() => setLocked(false)} />

  const editor = /^\/notes\/(?!inbox)[^/]+$/.test(pathname)
  const badges: Record<string, number> = { '/notes': data.inbox.length, '/tasks': dueCount(data.tasks, Date.now()) }

  return (
    <>
      <main className={`shell ${editor ? 'shell-editor' : ''}`}>
        {!persistent && (
          <p role="alert" className="mb-3 rounded-xl bg-soft-red p-3 text-sm">
            Storage is unavailable here, so entries last only until you close the page. <NavLink className="font-semibold underline" to="/settings">Export now</NavLink>
          </p>
        )}
        <Boundary key={pathname.split('/')[1]}>
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/money" element={<Money />} />
              <Route path="/money/analytics" element={<Analytics />} />
              <Route path="/notes" element={<Notes />} />
              <Route path="/notes/inbox" element={<InboxTriage />} />
              <Route path="/notes/:id" element={<Editor key={pathname} />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/trips" element={<Trips />} />
              <Route path="/trips/:id/:tab?" element={<TripDetail />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/import" element={<Import />} />
              <Route path="/settings/trash" element={<Trash />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </Suspense>
        </Boundary>
      </main>

      {!editor && (
        <>
          <button className="fab press" onClick={openCapture} aria-label="Quick capture">
            <Plus size={28} aria-hidden />
          </button>
          <nav aria-label="Main" className="tabbar">
            <ul className="grid grid-cols-5">
              {TABS.map(([to, label, Icon]) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={() => pathname === to && window.scrollTo({ top: 0, behavior: 'smooth' })}
                    className={({ isActive }) => `press relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] ${isActive ? 'tab-on font-semibold text-brand' : 'text-muted'}`}
                  >
                    <Icon size={24} strokeWidth={1.5} aria-hidden />
                    {label}
                    {!!badges[to] && (
                      <span className="badge absolute top-1.5 left-1/2 ml-2">
                        {badges[to] > 99 ? '99+' : badges[to]}
                        <span className="sr-only">{to === '/notes' ? ' to sort' : ' due'}</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}

      <div role="status" className={`toast-area ${editor ? '!bottom-20' : ''}`}>
        {overlay.toast && (
          <div key={overlay.toast.id} className="pointer-events-auto flex min-h-12 max-w-[440px] items-center gap-1 rounded-full bg-ink pr-2 pl-5 text-sm text-bg shadow-lg">
            <span className="min-w-0 flex-1 truncate py-2">{overlay.toast.text}</span>
            {overlay.toast.open && (
              <button className="min-h-11 flex-none px-3 font-bold underline" onClick={() => { overlay.toast!.open!(); clearToast() }}>Open</button>
            )}
            {overlay.toast.action && (
              <button className="min-h-11 flex-none px-3 font-bold underline" onClick={() => { overlay.toast!.action!.run(); clearToast() }}>
                {overlay.toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>

      <Suspense>
        {overlay.entry && <EntrySheet state={overlay.entry} onClose={closeEntry} />}
        {overlay.capture && <QuickCapture />}
        {overlay.search && <SearchOverlay />}
      </Suspense>
    </>
  )
}
