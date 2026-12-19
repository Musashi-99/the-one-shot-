import {
  ArrowDownToLine, ArrowLeft, Car, Gamepad2, Receipt, ReceiptText, ShoppingBag, Utensils, X, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { App } from '../context'
import { fmtDateTime, fmtTime } from '../lib/dates'
import { inrExact } from '../lib/money'
import type { Rec } from '../lib/types'

export const CATEGORIES: { name: string; icon: LucideIcon; color: string; match: RegExp }[] = [
  { name: 'Food', icon: Utensils, color: '#b85c0c', match: /food|dining|lunch|dinner|breakfast|snack|tea|coffee|grocer/i },
  { name: 'Travel', icon: Car, color: '#1b6b45', match: /travel|transport|auto|cab|bus|metro|fuel|petrol/i },
  { name: 'Fun', icon: Gamepad2, color: '#d0431f', match: /fun|entertain|movie|game/i },
  { name: 'Shopping', icon: ShoppingBag, color: '#16834a', match: /shop|cloth/i },
  { name: 'Bills', icon: Zap, color: '#8f6a00', match: /bill|utilit|recharge|electric|rent/i },
  { name: 'Other', icon: Receipt, color: '#55625b', match: /other/i },
]

export const categoryStyle = (category?: string, note = '') =>
  CATEGORIES.find((c) => c.match.test(category || note)) ?? CATEGORIES[CATEGORIES.length - 1]

export function IconTile({ icon: Icon, color, size = 40 }: { icon: LucideIcon; color: string; size?: number }) {
  return (
    <span className="grid flex-none place-items-center rounded-xl text-white" style={{ background: color, width: size, height: size }}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
    </span>
  )
}

export const recordTitle = (r: Rec) => r.note || r.category || (r.type === 'fund' ? 'Money added' : 'Expense')

export function RecordRow({ app, record, compact }: { app: App; record: Rec; compact?: boolean }) {
  const style = categoryStyle(record.category, record.note)
  const fund = record.type === 'fund'
  const title = recordTitle(record)
  return (
    <li className="flex items-center gap-1">
      <button
        className="press flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left"
        onClick={() => app.openSheet({ type: record.type, editing: record })}
      >
        <span className="sr-only">Edit </span>
        <IconTile icon={fund ? ArrowDownToLine : style.icon} color={fund ? '#157a41' : style.color} size={compact ? 36 : 44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block truncate text-xs text-muted">{compact ? fmtTime(record.ts) : fmtDateTime(record.ts)}</span>
        </span>
        <span className={`flex-none text-sm font-semibold ${fund ? 'text-income' : 'text-expense'}`}>
          {fund ? '+' : '-'}
          {inrExact(record.paise)}
        </span>
      </button>
      <button className="grid size-11 flex-none place-items-center text-muted" onClick={() => void app.remove(record)} aria-label={`Delete ${title}`}>
        <X size={18} aria-hidden />
      </button>
    </li>
  )
}

export function PageHeader({ app, title, action }: { app: App; title: [string, string]; action?: ReactNode }) {
  return (
    <header className="mb-5 flex items-center gap-3">
      <button className="round press" onClick={() => app.go('home')} aria-label="Back to Home">
        <ArrowLeft size={20} aria-hidden />
      </button>
      <h1 className="flex-1 text-xl leading-tight font-medium">
        <span className="block">{title[0]} </span>
        <span className="block">{title[1]}</span>
      </h1>
      {action}
    </header>
  )
}

export function Empty({ icon: Icon = ReceiptText, title, hint }: { icon?: LucideIcon; title: string; hint: string }) {
  return (
    <div className="py-6 text-center">
      <span className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-soft text-brand">
        <Icon size={28} strokeWidth={1.5} aria-hidden />
      </span>
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted">{hint}</p>
    </div>
  )
}
