import { ChartPie, Share2 } from 'lucide-react'
import { useState } from 'react'
import { AreaChart, Donut } from './charts'
import { dayOf } from '../../lib/dates'
import { buildTree, inPlan, inr, spanOf, sum, summarize } from '../../lib/money'
import { buildReport, whatsappLink } from '../../lib/report'
import type { Rec } from '../../lib/types'
import { useStore } from '../../db/store'
import { categoryStyle } from '../../app/money-ui'
import { Empty, TopBar, useNow } from '../../app/ui'

export default function Analytics() {
  const { data, settings } = useStore()
  const now = useNow()
  const records = data.money
  const plan = settings.dailyPlan
  const period = plan ?? spanOf(records, now)
  const s = summarize(records, period, now)
  const weeks = buildTree(records, period, now)
  const current = weeks.find((w) => w.current) ?? (s.phase === 'after' ? weeks[weeks.length - 1] : weeks[0])
  const [range, setRange] = useState<string>(String(current.n))
  const [all, setAll] = useState(false)

  const week = range === 'all' ? null : weeks.find((w) => String(w.n) === range) ?? current
  const from = week ? week.from : s.startDay
  const to = week ? week.to : s.endDay
  // out-of-period spends count towards the first / last day, like the report tree
  const clamp = (r: Rec) => Math.min(s.endDay, Math.max(s.startDay, dayOf(r.ts)))
  const expenses = inPlan(records).filter((r) => r.type === 'expense')
  const within = expenses.filter((r) => clamp(r) >= from && clamp(r) <= to)
  const total = sum(within)
  const previous = week && week.n > 1 ? weeks[week.n - 2].total : 0
  const change = previous ? ((total - previous) / previous) * 100 : null

  const lastDay = Math.max(from, Math.min(to, Math.max(s.today, ...within.map(clamp))))
  const points = Array.from({ length: lastDay - from + 1 }, (_, i) => ({ day: from + i, value: sum(within.filter((r) => clamp(r) === from + i)) }))

  const groups = new Map<string, number>()
  for (const r of within) {
    const name = r.category || 'Other'
    groups.set(name, (groups.get(name) ?? 0) + r.paise)
  }
  const categories = [...groups].sort((a, b) => b[1] - a[1]).map(([name, value], i) => {
    const style = categoryStyle(name)
    // custom categories get their own colour so slices stay distinct
    const custom = style.name === 'Other' && name !== 'Other'
    return { name, value, icon: style.icon, color: custom ? ['#3b6fd4', '#8a4fc0', '#b0306a', '#0f7f8c'][i % 4] : style.color }
  })

  return (
    <>
      <TopBar title="Spending Analytics" back="/money">
        <a className="round press" href={whatsappLink(buildReport(records, plan, now))} target="_blank" rel="noopener noreferrer" aria-label="Share report">
          <Share2 size={20} aria-hidden />
        </a>
      </TopBar>
      <select className="min-h-11 rounded-lg bg-bg pr-2 text-sm font-medium" aria-label="Choose period" value={range} onChange={(e) => setRange(e.target.value)}>
        {weeks.map((w) => <option key={w.n} value={w.n}>{w.current ? 'This week' : `Week ${w.n}`}</option>)}
        <option value="all">{plan ? 'Whole period' : 'All time'}</option>
      </select>

      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-[32px] leading-tight font-bold break-all">{inr(total)}</p>
          <p className="text-sm text-muted">Total Expenses</p>
        </div>
        {change !== null && (
          <p className={`rounded-full px-3 py-1 text-xs font-medium ${change > 0 ? 'bg-soft-red text-expense' : 'bg-soft text-income'}`}>
            {change > 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% <span className="text-muted">vs last week</span>
          </p>
        )}
      </div>

      <div className="mt-4">
        <AreaChart points={points} today={s.today} />
      </div>

      <div className="mt-6 flex items-center justify-between">
        <h2 className="section-title">Top Categories</h2>
        {categories.length > 5 && (
          <button className="-my-2 min-h-11 text-xs font-medium text-brand" onClick={() => setAll(!all)}>{all ? 'Show top 5' : 'See All →'}</button>
        )}
      </div>
      {categories.length === 0 ? (
        <Empty icon={ChartPie} title="No reports yet" hint="Add a spend to see where your money goes." />
      ) : (
        <>
          <div className="my-3"><Donut slices={categories} total={total} /></div>
          <ul className="space-y-4">
            {(all ? categories : categories.slice(0, 5)).map((c) => (
              <li key={c.name} className="flex items-center gap-3">
                <span className="grid size-9 flex-none place-items-center rounded-xl text-white" style={{ background: c.color }}><c.icon size={20} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <div className="mt-1.5 h-1 rounded-full bg-line">
                    <div className="bar bg-bright" style={{ width: `${(c.value / total) * 100}%` }} />
                  </div>
                </div>
                <div className="flex-none text-right">
                  <p className="text-sm font-semibold">{inr(c.value)}</p>
                  <p className="text-xs text-muted">{Math.round((c.value / total) * 100)}%</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
