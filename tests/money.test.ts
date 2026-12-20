import { describe, expect, it } from 'vitest'
import { dayOf, makeTs } from '../src/lib/dates'
import { buildTree, dayLimit, inr, savedPlan, spanOf, summarize, toPaise } from '../src/lib/money'
import { buildReport } from '../src/lib/report'
import { legacyRecords } from '../src/db/legacy'
import type { Rec } from '../src/lib/types'

const P = { start: '2026-12-15', end: '2027-01-09' }
const rec = (type: Rec['type'], rupees: number, ts: number, note = 'x'): Rec => ({
  id: `${type}${ts}${rupees}`, type, ts, paise: rupees * 100, note,
})
const data = [
  rec('fund', 5000, makeTs(2026, 12, 15, 9)),
  rec('expense', 150, makeTs(2026, 12, 15, 21, 10), 'Lunch'),
  rec('expense', 80, makeTs(2026, 12, 15, 21, 40), 'Auto'),
]
const night = makeTs(2026, 12, 15, 22)

describe('spec 15.1 money tests', () => {
  it('day one', () => {
    const s = summarize(data, P, night)
    expect([s.totalFunds, s.spent, s.leftOverall]).toEqual([500000, 23000, 477000])
    expect(s.totalDays).toBe(26)
    expect(s.daysLeft).toBe(26)
    expect(s.allowance / 100).toBeCloseTo(192.31, 2)
    expect(s.leftToday / 100).toBeCloseTo(-37.69, 2)
    expect(inr(-s.leftToday)).toBe('₹38')
    expect(s.rest).toBe(25)
    expect(s.perDayFromTomorrow / 100).toBeCloseTo(190.8, 2)
    expect(inr(s.perDayFromTomorrow)).toBe('₹191')
  })
  it('next morning', () => {
    const s = summarize(data, P, makeTs(2026, 12, 16, 9))
    expect(s.daysLeft).toBe(25)
    expect(s.allowance / 100).toBeCloseTo(190.8, 2)
  })
  it('adding money raises the limit', () => {
    const more = [...data, rec('fund', 1000, makeTs(2026, 12, 16, 8))]
    expect(summarize(more, P, makeTs(2026, 12, 16, 9)).allowance / 100).toBeCloseTo(230.8, 2)
  })
  it('last day', () => {
    const s = summarize(data, P, makeTs(2027, 1, 9, 10))
    expect([s.daysLeft, s.rest, s.perDayFromTomorrow]).toEqual([1, 0, 477000])
    expect(buildReport(data, P, makeTs(2027, 1, 9, 10))).toContain('Last day')
  })
  it('before and after the period', () => {
    expect(summarize(data, P, makeTs(2026, 12, 1)).daysLeft).toBe(26)
    const after = summarize(data, P, makeTs(2027, 1, 20))
    expect(after.daysLeft).toBe(0)
    expect(Number.isFinite(after.allowance) && Number.isFinite(after.perDayFromTomorrow)).toBe(true)
  })
  it('11:59 pm IST stays on that IST day', () => {
    const late = makeTs(2026, 12, 15, 23, 59)
    expect(dayOf(late)).toBe(dayOf(makeTs(2026, 12, 15, 0, 0)))
    expect(dayOf(late + 60_000)).toBe(dayOf(late) + 1)
  })
})

describe('tree and report', () => {
  it('has four weeks, the last with 5 days', () => {
    const weeks = buildTree(data, P, makeTs(2027, 1, 9, 10))
    expect(weeks.map((w) => w.days.length)).toEqual([7, 7, 7, 5])
  })
  it('today equals the hero number', () => {
    expect(dayLimit(data, P, 0).left).toBeCloseTo(summarize(data, P, night).leftToday, 6)
  })
  it('groups out-of-period spends and never hides them', () => {
    const early = [...data, rec('expense', 10, makeTs(2026, 12, 1))]
    expect(buildTree(early, P, makeTs(2026, 12, 1, 12))[0].days[0].items).toHaveLength(3)
    const late = [...data, rec('expense', 10, makeTs(2027, 2, 1))]
    expect(buildTree(late, P, makeTs(2027, 2, 2))[3].days.at(-1)!.items).toHaveLength(1)
  })
  it('lists only days up to today', () => {
    const weeks = buildTree(data, P, makeTs(2026, 12, 17))
    expect(weeks[0].days).toHaveLength(3)
    expect(weeks[1].started).toBe(false)
  })
  it('report text', () => {
    const text = buildReport(data, P, night)
    for (const line of [
      '💰 Expense report – 15 Dec 2026', 'Total money: ₹5,000', 'Spent so far: ₹230', 'Left overall: ₹4,770',
      'Today: spent ₹230 of ₹192 → over by ₹38', '• Auto ₹80.00', 'Days to go (till 9 Jan): 25',
      'From tomorrow: ₹191/day (₹4,770 ÷ 25 days)', 'Week 1 (15 Dec–21 Dec): ₹230',
    ]) expect(text).toContain(line)
  })
  it('handles no data and amount input', () => {
    expect(summarize([], P, night).leftToday).toBe(0)
    expect(toPaise('1,250.50')).toBe(125050)
    expect(toPaise('1,00,000')).toBe(10000000)
    expect(toPaise('1,5')).toBeNull()
    expect(toPaise('0')).toBeNull()
    expect(toPaise('-5')).toBeNull()
    expect(toPaise('abc')).toBeNull()
    expect(inr(12500000)).toBe('₹1,25,000')
  })
  it('has no preset dates: the old saved default is dropped, chosen dates stay', () => {
    expect(savedPlan({})).toBeUndefined()
    expect(savedPlan({ period: P })).toBeUndefined()
    const chosen = { start: '2027-02-01', end: '2027-02-10' }
    expect(savedPlan({ period: chosen })).toEqual(chosen)
    expect(savedPlan({ dailyPlan: P })).toEqual(P)
    expect(spanOf(data, makeTs(2026, 12, 17))).toEqual({ start: '2026-12-15', end: '2026-12-17' })
    expect(buildReport(data, undefined, night)).not.toContain('Days to go')
  })
  it('converts old localStorage data', () => {
    const out = legacyRecords([{ id: 1, ts: night, what: 'Tea', amt: 12.5 }], [{ id: 2, ts: night, amt: 100, note: 'Mom' }])
    expect(out.map((r) => [r.type, r.paise, r.note])).toEqual([['expense', 1250, 'Tea'], ['fund', 10000, 'Mom']])
  })
})
