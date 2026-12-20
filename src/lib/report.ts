import { dayOf, fmtDay, fmtFull } from './dates'
import { buildTree, inPlan, inr, inrFixed, spanOf, summarize } from './money'
import type { Period, Rec } from './types'

/** Report text (spec 11.4), used by Copy report and Send on WhatsApp. */
export function buildReport(records: Rec[], plan: Period | undefined, now: number): string {
  const period = plan ?? spanOf(records, now)
  const s = summarize(records, period, now)
  const todays = inPlan(records)
    .filter((r) => r.type === 'expense' && dayOf(r.ts) === s.today)
    .sort((a, b) => b.ts - a.ts)
  const lines = [
    `💰 Expense report – ${fmtFull(s.today)}`,
    `Total money: ${inr(s.totalFunds)}`,
    `Spent so far: ${inr(s.spent)}`,
    `Left overall: ${inr(s.leftOverall)}`,
    '',
    plan
      ? `Today: spent ${inr(s.spentToday)} of ${inr(s.allowance)} → ${s.leftToday < 0 ? `over by ${inr(-s.leftToday)}` : `left ${inr(s.leftToday)}`}`
      : `Today: spent ${inr(s.spentToday)}`,
    ...todays.map((e) => `• ${e.note || e.category || 'Expense'} ${inrFixed(e.paise)}`),
  ]
  if (plan)
    lines.push(
      '',
      `Days to go (till ${fmtDay(s.endDay)}): ${s.rest}`,
      s.rest > 0
        ? `From tomorrow: ${inr(s.perDayFromTomorrow)}/day (${inr(s.leftOverall)} ÷ ${s.rest} days)`
        : `Last day: ${inr(s.leftOverall)} is all that is left`,
    )
  const week = buildTree(records, period, now).find((w) => w.current)
  if (week) lines.push(`Week ${week.n} (${fmtDay(week.from)}–${fmtDay(week.to)}): ${inr(week.total)}`)
  return lines.join('\n')
}

export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
