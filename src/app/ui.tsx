// Shared components: top bar, bottom sheet, segmented control, checkbox, progress, empty state.
import { ArrowLeft, Check, Search, Settings, X, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { openSearch } from './overlay'

export type Module = 'money' | 'notes' | 'tasks' | 'trips' | 'inbox'

/** The current time, refreshed so "today" moves on without a reload. */
export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return Math.max(now, Date.now() - 1000)
}

export function SearchButton() {
  return (
    <button className="round press" onClick={openSearch} aria-label="Search">
      <Search size={20} strokeWidth={1.5} aria-hidden />
    </button>
  )
}
export const SettingsButton = () => (
  <Link className="round press" to="/settings" aria-label="Settings">
    <Settings size={20} strokeWidth={1.5} aria-hidden />
  </Link>
)

/** Module title bar. With `back` it is the inner-screen bar. */
export function TopBar({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="topbar">
      {back !== undefined && (
        <button className="round press" aria-label="Back" onClick={() => (history.state?.idx > 0 ? void navigate(-1) : void navigate(back, { replace: true }))}>
          <ArrowLeft size={20} aria-hidden />
        </button>
      )}
      {title ? (
        <h1 className="min-w-0 flex-1 truncate text-[22px] font-medium">{title}</h1>
      ) : (
        <div className="flex-1">
          <h1 className="sr-only">Note</h1>
        </div>
      )}
      {children}
    </header>
  )
}

export function Sheet({ title, onClose, dirty, full, children }: {
  title: string
  onClose(): void
  /** ask before throwing away what was typed */
  dirty?: boolean
  full?: boolean
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => {
    if (!dirty || window.confirm('Discard your changes?')) onClose()
  }

  // layout effect so focus stays inside the tap gesture and the keypad opens
  useLayoutEffect(() => {
    const el = dialog.current!
    const opener = document.activeElement as HTMLElement | null
    if (!el.open) el.showModal()
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      el.close()
      opener?.focus?.()
    }
  }, [])

  // keep the sheet above the on-screen keyboard
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const fit = () => {
      const keyboard = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      if (dialog.current) dialog.current.style.marginBottom = `${keyboard}px`
    }
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])

  return (
    <dialog
      ref={dialog}
      className={`sheet ${full ? 'sheet-full' : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === dialog.current && e.clientY < dialog.current.getBoundingClientRect().top && close()}
    >
      <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-line" aria-hidden />
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="section-title min-w-0 truncate">{title}</h2>
        <button type="button" className="round press" onClick={close} aria-label="Close">
          <X size={18} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange(value: T): void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Checkbox({ checked, label, onChange }: { checked: boolean; label: string; onChange(): void }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} className="grid size-11 flex-none place-items-center" onClick={onChange}>
      <span className={`grid size-6 place-items-center rounded-full border-[1.5px] transition-transform ${checked ? 'scale-105 border-bright bg-bright text-[#06361d]' : 'border-muted'}`}>
        {checked && <Check size={15} strokeWidth={3} aria-hidden />}
      </span>
    </button>
  )
}

export function Progress({ value, max, label, over, light }: { value: number; max: number; label: string; over?: boolean; light?: boolean }) {
  const ratio = max > 0 ? Math.min(1, value / max) : value > 0 ? 1 : 0
  return (
    <div className={`h-2 overflow-hidden rounded-full ${light ? 'bg-black/10' : 'bg-line'}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
      <div className={`bar ${over ? 'bg-expense' : light ? 'bg-current' : 'bg-bright'}`} style={{ width: `${ratio * 100}%` }} />
    </div>
  )
}

export function Tile({ module, icon: Icon, size = 40 }: { module: Module; icon: LucideIcon; size?: number }) {
  return (
    <span className={`tint-${module} grid flex-none place-items-center rounded-xl`} style={{ width: size, height: size }}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
    </span>
  )
}

export function Empty({ icon: Icon, module = 'money', title, hint, children }: {
  icon: LucideIcon
  module?: Module
  title: string
  hint: string
  children?: ReactNode
}) {
  return (
    <div className="py-8 text-center">
      <span className={`tint-${module} mx-auto mb-3 grid size-16 place-items-center rounded-2xl`}>
        <Icon size={32} strokeWidth={1.5} aria-hidden />
      </span>
      <p className="font-semibold">{title}</p>
      <p className="mx-auto mb-4 max-w-64 text-[13px] text-muted">{hint}</p>
      {children}
    </div>
  )
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

/** Show long lists a page at a time, so the phone never renders thousands of rows. */
export function usePaged<T>(items: T[], size = 60) {
  const [limit, setLimit] = useState(size)
  const more = items.length > limit ? (
    <button className="btn mt-2 w-full text-brand" onClick={() => setLimit(limit + size)}>
      Show more ({items.length - limit})
    </button>
  ) : null
  return [items.slice(0, limit), more] as const
}

/** Comma or space separated words to lowercase tags. */
export const toTags = (text: string) => [...new Set(text.toLowerCase().split(/[\s,]+/).map((t) => t.replace(/^#+/, '')).filter(Boolean))]
