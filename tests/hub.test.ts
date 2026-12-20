import { describe, expect, it } from 'vitest'
import { exportBackup, mergeTables, moduleCSV, parseBackup } from '../src/db/backup'
import { dayOf, fmtWeekday, isoDate, makeTs, time24 } from '../src/lib/dates'
import { taskICS } from '../src/lib/ics'
import { exportCSV, guessMapping, guessOptions, parseRows, planImport, readTable } from '../src/lib/importer'
import { toggleCheck } from '../src/lib/markdown'
import { buildTree, summarize } from '../src/lib/money'
import { parseCapture } from '../src/lib/parse'
import { search } from '../src/lib/search'
import { completeTask, dueCount, nextDay, todayView, upcoming } from '../src/lib/tasks'
import { countdown, fromForeign, tripBudget, tripStatus } from '../src/lib/trips'
import { mapLink, readMapPaste } from '../src/lib/places'
import { fingerprint, mergeCopies } from '../src/db/merge'
import { emptyTables, type Rec, type Settings, type Task, type Trip } from '../src/lib/types'

const NOW = makeTs(2026, 12, 20, 10) // a Sunday
const day = (y: number, m: number, d: number) => dayOf(makeTs(y, m, d))
const show = (ts?: number) => (ts === undefined ? '' : `${isoDate(ts)} ${time24(ts)}`)

const task = (patch: Partial<Task>): Task => ({
  id: 't', title: 'T', notes: '', status: 'todo', priority: 0, hasTime: false, checklist: [], tags: [], links: [], order: 0, ...patch,
})
const P = { start: '2026-12-15', end: '2027-01-09' }
const trip: Trip = {
  id: 'trip', name: 'Goa', destination: 'Goa', emoji: '🏖️', color: 'blue', startDate: '2026-12-25', endDate: '2026-12-30',
  budgetPaise: 2_000_000, notesText: '', countsInPlan: true,
}
const spend = (id: string, rupees: number, patch: Partial<Rec> = {}): Rec => ({
  id, type: 'expense', ts: NOW, paise: rupees * 100, note: id, ...patch,
})

describe('smart capture', () => {
  it('reads an amount as an expense', () => {
    expect(parseCapture('250 lunch', NOW)).toMatchObject({ kind: 'expense', paise: 25000, text: 'lunch' })
    expect(parseCapture('₹250 auto', NOW)).toMatchObject({ kind: 'expense', paise: 25000, text: 'auto' })
    expect(parseCapture('Rs. 1,200.50 shoes', NOW)).toMatchObject({ kind: 'expense', paise: 120050, text: 'shoes' })
  })
  it('reads a date word as a task', () => {
    const p = parseCapture('call Ravi tomorrow', NOW)
    expect(p).toMatchObject({ kind: 'task', text: 'call Ravi' })
    expect(show(p.dueAt)).toBe('2026-12-21 00:00:00')
  })
  it('reads person, priority and weekday', () => {
    const p = parseCapture('email Priya fri @priya !!', NOW)
    expect(p).toMatchObject({ kind: 'task', person: 'priya', priority: 2, text: 'email Priya' })
    expect(show(p.dueAt)).toBe('2026-12-25 00:00:00')
  })
  it('reads dates, offsets and times', () => {
    expect(show(parseCapture('pay rent 5 jan', NOW).dueAt)).toBe('2027-01-05 00:00:00')
    expect(show(parseCapture('visit in 3 days', NOW).dueAt)).toBe('2026-12-23 00:00:00')
    expect(show(parseCapture('next monday standup', NOW).dueAt)).toBe('2026-12-21 00:00:00')
    const p = parseCapture('gym today 6pm', NOW)
    expect([show(p.dueAt), p.hasTime, p.text]).toEqual(['2026-12-20 18:00:00', true, 'gym'])
    expect(parseCapture('6pm call mom', NOW).kind).toBe('task')
  })
  it('keeps tags and falls back to the inbox', () => {
    expect(parseCapture('#idea buy a tripod', NOW)).toMatchObject({ kind: 'inbox', tags: ['idea'] })
    expect(parseCapture('nice quote about rivers', NOW).kind).toBe('inbox')
    expect(parseCapture('- milk', NOW).kind).toBe('note')
  })
})

describe('repeat logic', () => {
  it('daily, weekly, custom', () => {
    const d = day(2026, 12, 20)
    expect(nextDay({ freq: 'daily', every: 1 }, d)).toBe(d + 1)
    expect(nextDay({ freq: 'weekly', every: 1 }, d)).toBe(d + 7)
    expect(nextDay({ freq: 'custom', every: 10 }, d)).toBe(d + 10)
    expect(fmtWeekday(nextDay({ freq: 'weekly', every: 1, days: [1, 4] }, d))).toBe('Mon, 21 Dec')
    expect(fmtWeekday(nextDay({ freq: 'weekly', every: 1, days: [1, 4] }, day(2026, 12, 24)))).toBe('Mon, 28 Dec')
  })
  it('monthly keeps the day through short months', () => {
    const repeat = { freq: 'monthly' as const, every: 1, anchor: 31 }
    const feb = nextDay(repeat, day(2027, 1, 31))
    expect(feb).toBe(day(2027, 2, 28))
    expect(nextDay(repeat, feb)).toBe(day(2027, 3, 31))
  })
  it('completing a repeating task creates the next one, never in the past', () => {
    const t = task({ dueAt: makeTs(2026, 12, 10, 9), hasTime: true, repeat: { freq: 'daily', every: 1 }, checklist: [{ id: 'c', text: 'x', done: true }] })
    const { done, next } = completeTask(t, NOW, () => 'n')
    expect(done.status).toBe('done')
    expect(next).toMatchObject({ id: 'n', status: 'todo' })
    expect(show(next!.dueAt)).toBe('2026-12-20 09:00:00')
    expect(next!.checklist[0].done).toBe(false)
    expect(completeTask(task({}), NOW, () => 'n').next).toBeUndefined()
  })
  it('groups today and upcoming', () => {
    const tasks = [
      task({ id: 'late', dueAt: makeTs(2026, 12, 18) }),
      task({ id: 'now', dueAt: makeTs(2026, 12, 20) }),
      task({ id: 'soon', dueAt: makeTs(2026, 12, 22) }),
      task({ id: 'far', dueAt: makeTs(2027, 2, 1) }),
      task({ id: 'star', star: day(2026, 12, 20) }),
    ]
    const view = todayView(tasks, NOW)
    expect([view.overdue.map((t) => t.id), view.anytime.map((t) => t.id), view.top.map((t) => t.id)]).toEqual([['late'], ['now'], ['star']])
    expect(dueCount(tasks, NOW)).toBe(2)
    expect(upcoming(tasks, NOW).flatMap((g) => g.tasks.map((t) => t.id))).toEqual(['soon'])
  })
  it('makes a calendar file', () => {
    const ics = taskICS(task({ title: 'Call, Ravi', dueAt: makeTs(2026, 12, 21, 18, 30), hasTime: true }), NOW)
    expect(ics).toContain('DTSTART:20261221T130000Z')
    expect(ics).toContain('SUMMARY:Call\\, Ravi')
    expect(taskICS(task({ dueAt: makeTs(2026, 12, 31) }), NOW)).toContain('DTEND;VALUE=DATE:20270101')
  })
})

describe('places from Google Maps', () => {
  it('reads a shared link and its name', () => {
    expect(readMapPaste('Reiek Peak\nhttps://maps.app.goo.gl/AbC1')).toEqual({ url: 'https://maps.app.goo.gl/AbC1', name: 'Reiek Peak' })
    expect(readMapPaste('https://www.google.com/maps/place/Solomon%27s+Temple/@23.7,92.7,17z').name).toBe("Solomon's Temple")
    expect(readMapPaste('maps.app.goo.gl/AbC1').url).toBe('https://maps.app.goo.gl/AbC1')
    expect(readMapPaste('just a name')).toEqual({})
  })
  it('only ever opens web addresses', () => {
    expect(mapLink({ mapUrl: 'javascript:alert(1)' })).toBeUndefined()
    expect(mapLink({ place: 'Reiek' })).toContain('query=Reiek')
  })
})

describe('sync merge', () => {
  const copy = (rows: Rec[], gone = {}, sharedAt = 0, name = '') => {
    const tables = emptyTables()
    tables.money = rows
    return { tables, gone, shared: { name, sharedAt } }
  }
  const at = (id: string, updatedAt: number, extra: Partial<Rec> = {}) => ({ ...spend(id, 10), updatedAt, ...extra })
  const ids = (c: ReturnType<typeof copy>) => c.tables.money.map((r) => [r.id, r.updatedAt])

  it('keeps both sides and lets the newest change win, deletions included', () => {
    const merged = mergeCopies(copy([at('a', 5), at('mine', 1)]), copy([at('a', 9, { deletedAt: NOW }), at('theirs', 2)]), NOW)
    expect(ids(merged)).toEqual([['a', 9], ['mine', 1], ['theirs', 2]])
    expect(merged.tables.money[0].deletedAt).toBe(NOW)
  })
  it('does not bring back rows removed for good, and drops an expired Trash', () => {
    const merged = mergeCopies(copy([], { x: 50 }), copy([at('x', 40), at('old', 1, { deletedAt: 1 })]), NOW)
    expect(merged.tables.money).toEqual([])
    expect(merged.gone).toEqual({ x: 50 })
  })
  it('takes the newer name and is stable when nothing differs', () => {
    const a = copy([at('b', 1), at('a', 1)], {}, 1, 'old')
    expect(mergeCopies(a, copy([], {}, 2, 'new'), NOW).shared.name).toBe('new')
    expect(fingerprint(mergeCopies(a, a, NOW))).toBe(fingerprint(a))
  })
})

describe('trip budget and money', () => {
  const money = [spend('hotel', 8400, { tripId: 'trip' }), spend('lunch', 100)]
  it('spent, left and per day', () => {
    expect(tripBudget(trip, money, NOW)).toMatchObject({ spent: 840000, left: 1160000, remaining: 6 })
    expect(tripBudget(trip, money, makeTs(2026, 12, 30, 9))).toMatchObject({ remaining: 1, perDay: 1160000 })
    expect(tripBudget(trip, money, makeTs(2027, 1, 5))).toMatchObject({ remaining: 0, perDay: 0 })
  })
  it('status and countdown', () => {
    expect([tripStatus(trip, NOW), countdown(trip, NOW)]).toEqual(['upcoming', 'In 5 days'])
    expect(countdown(trip, makeTs(2026, 12, 27))).toBe('Day 3 of 6')
    expect(countdown(trip, makeTs(2027, 1, 2))).toBe('Ended')
    expect(fromForeign(10000, 2.4)).toBe(24000)
  })
  it('money added to a trip is spread over its days and stays out of the main money', () => {
    const top = { ...spend('top', 1000, { tripId: 'trip', countsInPlan: false }), type: 'fund' as const }
    const lunch = spend('l', 500, { tripId: 'trip', ts: makeTs(2026, 12, 25, 13) })
    const mine = { ...trip, budgetPaise: undefined }
    expect(tripBudget(mine, [top], NOW)).toMatchObject({ budget: 100000, remaining: 6 })
    const day1 = tripBudget(mine, [top, lunch], makeTs(2026, 12, 25, 20))
    expect([day1.perDay, day1.spentToday, day1.left]).toEqual([100000 / 6, 50000, 50000])
    expect(summarize([top], P, NOW).totalFunds).toBe(0)
  })
  it('"paid separately" spends never touch pocket money but stay in the trip budget', () => {
    const fund: Rec = { id: 'f', type: 'fund', ts: makeTs(2026, 12, 15, 9), paise: 500000, note: '' }
    const separate = [fund, spend('hotel', 8400, { tripId: 'trip', countsInPlan: false }), spend('lunch', 100)]
    expect(summarize(separate, P, NOW).spent).toBe(10000)
    expect(buildTree(separate, P, NOW)[0].total).toBe(10000)
    expect(tripBudget(trip, separate, NOW).spent).toBe(840000)
  })
  it('trip fields survive a money CSV round trip', () => {
    const rows = [spend('a', 10, { tripId: 'trip', countsInPlan: false, foreign: { code: 'THB', amount: 4, rate: 2.5 } }), spend('b', 5)]
    const table = readTable(exportCSV(rows))
    const map = guessMapping(table)
    const back = parseRows(table, map, guessOptions(table, map)).records
    expect(planImport(back, rows, 'add')).toMatchObject({ add: [], update: [] })
    expect(back.find((r) => r.id === 'a')).toMatchObject({ tripId: 'trip', countsInPlan: false, foreign: { code: 'THB', amount: 4, rate: 2.5 } })
  })
})

describe('backup', () => {
  const settings: Settings = {
    name: 'A', dailyPlan: P, theme: 'dark', reminders: true, hideAmounts: false, firstUse: 1, lastBackup: null, backupEveryDays: 7,
    lock: { salt: 's', hash: 'secret-hash' },
  }
  const full = () => {
    const t = emptyTables()
    t.money = [spend('e', 10, { custom: { Ref: 'x' } }), { id: 'f', type: 'fund', ts: NOW, paise: 100, note: 'mom' }]
    t.notes = [{ id: 'n', title: 'Plan', body: 'goa beach', tags: ['travel'], pinned: true, archived: false, isSnippet: false, links: [{ type: 'trip', id: 'trip' }], updatedAt: 5 }]
    t.inbox = [{ id: 'i', text: 'raw' }]
    t.tasks = [task({ title: 'Book goa train', deletedAt: 9 })]
    t.trips = [trip]
    t.tripItems = [{ id: 'ti', tripId: 'trip', dayIndex: 0, title: 'Fort', type: 'activity', booked: false, order: 0 }]
    t.packing = [{ id: 'p', tripId: 'trip', category: 'Misc', text: 'Cap', packed: false, order: 0 }]
    t.bookings = [{ id: 'b', tripId: 'trip', kind: 'train', provider: 'IRCTC', startAt: NOW }]
    return t
  }
  it('is lossless and leaves the PIN out', () => {
    const file = exportBackup(full(), settings)
    expect(file).not.toContain('secret-hash')
    const back = parseBackup(file)
    expect(back.skipped).toBe(0)
    expect(back.tables).toEqual(JSON.parse(JSON.stringify(full())))
    expect(back.settings).toMatchObject({ name: 'A', theme: 'dark', backupEveryDays: 7 })
  })
  it('merges by id, newest wins', () => {
    const newer = full()
    newer.notes[0] = { ...newer.notes[0], title: 'New', updatedAt: 9 }
    newer.inbox.push({ id: 'i2', text: 'more' })
    const merged = mergeTables(full(), newer)
    expect([merged.added, merged.updated, merged.tables.notes[0].title]).toEqual([1, 1, 'New'])
    expect(mergeTables(newer, full()).tables.notes[0].title).toBe('New')
  })
  it('rejects other files and skips damaged rows', () => {
    expect(() => parseBackup('{"x":1}')).toThrow()
    expect(parseBackup('{"app":"life-hub","tasks":[{"id":"bad"}]}').skipped).toBe(1)
  })
  it('exports module CSVs', () => {
    expect(moduleCSV('notes', full())).toContain('Plan,goa beach,travel')
    expect(moduleCSV('tasks', full()).trim()).toBe('')
    expect(moduleCSV('bookings', full())).toContain('2026-12-20 10:00:00')
  })
  it('searches every module', () => {
    const data = full()
    data.tasks = [task({ title: 'Book goa train' })]
    expect(search(data, 'goa').map((h) => h.group).sort()).toEqual(['Notes', 'Tasks', 'Trips'])
    expect(search(data, 'irctc')[0].group).toBe('Trips')
    expect(search(data, '#travel')[0].group).toBe('Notes')
    data.tasks[0].deletedAt = 1
    expect(search(data, 'train').some((h) => h.group === 'Tasks')).toBe(false)
  })
})

describe('markdown checklist', () => {
  it('toggles one line', () => {
    expect(toggleCheck('- [ ] a\n- [x] b', 0)).toBe('- [x] a\n- [x] b')
    expect(toggleCheck('- [ ] a\n- [x] b', 1)).toBe('- [ ] a\n- [ ] b')
  })
})
