// ALL allowance math lives here (spec section 8). Pure functions, amounts in paise.
import { dayFromISO, dayOf, isoDay } from './dates'
import type { Period, Rec } from './types'

/** Trip spends marked "Paid separately" never touch the pocket money. */
export const inPlan = (recs: Rec[]) => recs.filter((r) => r.countsInPlan !== false && !r.deletedAt)

export const sum = (recs: Rec[]) => recs.reduce((total, r) => total + r.paise, 0)

export function periodInfo(period: Period) {
  const startDay = dayFromISO(period.start)
  const totalDays = Math.max(1, dayFromISO(period.end) - startDay + 1)
  return { startDay, totalDays, endDay: startDay + totalDays - 1 }
}

/** Without a daily limit: the dates the entries themselves cover, up to today. */
export function spanOf(recs: Rec[], now: number): Period {
  let from = dayOf(now)
  let to = from
  for (const r of inPlan(recs)) {
    const day = dayOf(r.ts)
    from = Math.min(from, day)
    to = Math.max(to, day)
  }
  return { start: isoDay(from), end: isoDay(to) }
}

/** Versions up to 1.0 saved a preset `period` on every phone; drop it, keep dates the user chose. */
export function savedPlan(settings: { dailyPlan?: Period; period?: Period }): Period | undefined {
  const old = settings.period
  return settings.dailyPlan ?? (old && !(old.start === '2026-12-15' && old.end === '2027-01-09') ? old : undefined)
}

export function summarize(all: Rec[], period: Period, now: number) {
  const records = inPlan(all)
  const { startDay, totalDays, endDay } = periodInfo(period)
  const today = dayOf(now)
  const todayIdx = today - startDay // 8.2: 0 on the first day, negative before it

  const funds = records.filter((r) => r.type === 'fund')
  const expenses = records.filter((r) => r.type === 'expense')

  // 8.3 totals
  const totalFunds = sum(funds)
  const spent = sum(expenses)
  const leftOverall = totalFunds - spent

  // 8.4 today's limit
  const daysLeft = todayIdx < 0 ? totalDays : Math.max(0, totalDays - todayIdx) // includes today
  const spentBeforeToday = sum(expenses.filter((e) => dayOf(e.ts) < today))
  const spentToday = sum(expenses.filter((e) => dayOf(e.ts) === today))
  const availToday = totalFunds - spentBeforeToday
  const allowance = daysLeft === 0 ? availToday : availToday / daysLeft
  const leftToday = allowance - spentToday // negative = over the limit

  // 8.6 per day from tomorrow
  const rest = todayIdx < 0 ? daysLeft : Math.max(0, daysLeft - 1)
  const perDayFromTomorrow = rest > 0 ? leftOverall / rest : leftOverall

  const phase: 'before' | 'during' | 'after' = todayIdx < 0 ? 'before' : todayIdx >= totalDays ? 'after' : 'during'

  return {
    totalFunds, spent, leftOverall, todayIdx, daysLeft, spentToday, allowance, leftToday,
    rest, perDayFromTomorrow, startDay, totalDays, endDay, today, phase,
    dayNumber: Math.min(totalDays, Math.max(1, todayIdx + 1)),
    hasFunds: funds.length > 0,
  }
}

/** 8.5: what was left of day `d`'s limit. For today this equals the hero number. */
export function dayLimit(all: Rec[], period: Period, d: number) {
  const records = inPlan(all)
  const { startDay, totalDays } = periodInfo(period)
  let fundsToEnd = 0
  let spentBefore = 0
  let spentOn = 0
  for (const r of records) {
    const idx = dayOf(r.ts) - startDay
    if (r.type === 'fund') {
      if (idx <= d) fundsToEnd += r.paise // money added later the same day counts
    } else if (idx < d) spentBefore += r.paise
    else if (idx === d) spentOn += r.paise
  }
  const limit = (fundsToEnd - spentBefore) / Math.max(1, totalDays - d)
  return { limit, spentOn, left: limit - spentOn }
}

export interface DayNode {
  idx: number
  day: number
  items: Rec[]
  total: number
  left: number
}
export interface WeekNode {
  n: number
  from: number // day numbers
  to: number
  total: number
  started: boolean
  current: boolean
  days: DayNode[]
}

/** 8.7 + 8.8: Week -> Day -> Spends. Out-of-period spends go to the first / last day. */
export function buildTree(all: Rec[], period: Period, now: number): WeekNode[] {
  const records = inPlan(all)
  const { startDay, totalDays } = periodInfo(period)
  const todayIdx = dayOf(now) - startDay
  const byDay = new Map<number, Rec[]>()
  for (const r of records) {
    if (r.type !== 'expense') continue
    const idx = Math.min(totalDays - 1, Math.max(0, dayOf(r.ts) - startDay))
    const list = byDay.get(idx)
    if (list) list.push(r)
    else byDay.set(idx, [r])
  }

  const weeks: WeekNode[] = []
  for (let first = 0, n = 1; first < totalDays; first += 7, n++) {
    const last = Math.min(first + 6, totalDays - 1)
    const days: DayNode[] = []
    let total = 0
    for (let idx = first; idx <= last; idx++) {
      const items = (byDay.get(idx) ?? []).sort((a, b) => b.ts - a.ts)
      // only days up to today, but never hide a day that already has spends
      if (idx > todayIdx && items.length === 0) continue
      const dayTotal = sum(items)
      total += dayTotal
      days.push({ idx, day: startDay + idx, items, total: dayTotal, left: dayLimit(records, period, idx).left })
    }
    weeks.push({
      n,
      from: startDay + first,
      to: startDay + last,
      total,
      started: todayIdx >= first || days.length > 0,
      current: todayIdx >= first && todayIdx <= last,
      days,
    })
  }
  return weeks
}

// ---- formatting (7.5) ----
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const precise = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
const fixed = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rupee = (f: Intl.NumberFormat, paise: number) => {
  const text = f.format(Math.abs(paise) / 100)
  return `${paise < 0 && /[1-9]/.test(text) ? '-' : ''}₹${text}`
}
/** Whole rupees, for hero, stats and limits. */
export const inr = (paise: number) => rupee(whole, paise)
/** Up to 2 decimals, for lists. */
export const inrExact = (paise: number) => rupee(precise, paise)
export const inrFixed = (paise: number) => rupee(fixed, paise)

/** Parse what the user typed into paise; null unless it is a positive amount. */
export function toPaise(input: string): number | null {
  const text = input.replace(/[\s₹]/g, '').replace(/,(?=\d{3}\b|\d{2},)/g, '')
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return null
  const paise = Math.round(Number(text) * 100)
  return paise > 0 && Number.isSafeInteger(paise) ? paise : null
}
