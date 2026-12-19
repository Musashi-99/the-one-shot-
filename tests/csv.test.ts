import { describe, expect, it } from 'vitest'
import { isoDate, makeTs, time24 } from '../src/lib/dates'
import {
  contentKey, exportCSV, exportJSON, guessMapping, guessOptions, parseAmount, parseDate, parseJSON,
  parseRows, planImport, readTable,
} from '../src/lib/importer'
import { DEFAULT_PERIOD, type Rec } from '../src/lib/types'

const run = (text: string) => {
  const table = readTable(text)
  const map = guessMapping(table)
  return { table, map, ...parseRows(table, map, guessOptions(table, map)) }
}
const stamp = (r: Rec) => `${isoDate(r.ts)} ${time24(r.ts)}`

describe('messy files', () => {
  it('skips a preamble, detects ; and odd header names, keeps extra columns', () => {
    const out = run('My bank statement\n\nTxn Date;Particulars;Amt (INR);Ref No;Tag\n15/12/2026;Lunch;₹1,150.50;AB1;Food\n')
    expect(out.table.delimiter).toBe(';')
    expect(out.errors).toEqual([])
    expect(out.records[0]).toMatchObject({
      type: 'expense', paise: 115050, note: 'Lunch', category: 'Food', custom: { 'Ref No': 'AB1' },
    })
    expect(stamp(out.records[0])).toBe('2026-12-15 12:00:00')
  })
  it('works with tabs and no header row', () => {
    const out = run('2026-12-15\t80\tAuto\n2026-12-16\t20\tTea\n')
    expect(out.table.headerRow).toBe(-1)
    expect(out.records.map((r) => [r.paise, r.note])).toEqual([[8000, 'Auto'], [2000, 'Tea']])
  })
  it('handles quoted commas and newlines', () => {
    const out = run('date,note,amount\n15/12/2026,"Dinner, with\nfriends","1,200"\n')
    expect(out.records[0]).toMatchObject({ note: 'Dinner, with\nfriends', paise: 120000 })
  })
  it('reports bad rows with their row number', () => {
    const out = run('date,amount,note\n31/02/2026,10,a\n15/12/2026,abc,b\n15/12/2026,0,c\n,5,d\n15/12/2026,7,ok\n')
    expect(out.records).toHaveLength(1)
    expect(out.errors.map((e) => e.row)).toEqual([2, 3, 4, 5])
  })
})

describe('dates, times, amounts', () => {
  it.each([
    ['15/12/2026', '2026-12-15'], ['15-12-26', '2026-12-15'], ['15.12.2026', '2026-12-15'], ['15.12.26', '2026-12-15'],
    ['2026-12-15', '2026-12-15'], ['15 Dec 2026', '2026-12-15'], ['15-Dec-26', '2026-12-15'],
    ['Dec 15, 2026', '2026-12-15'], ['Tue, 15th December 2026', '2026-12-15'],
  ])('%s', (input, expected) => {
    const d = parseDate(input)!
    expect(isoDate(makeTs(d.y, d.m, d.d))).toBe(expected)
  })
  it('combined and separate times', () => {
    const out = run('when,amount,note\n15 Dec 2026 9:40 pm,10,a\n"15/12/2026, 12:05 AM",10,b\n2026-12-15T16:10:00Z,10,c\n')
    expect(out.records.map(stamp)).toEqual(['2026-12-15 21:40:00', '2026-12-15 00:05:00', '2026-12-15 21:40:00'])
    const two = run('Date,Time,What,Amount\n2026-12-15,21:40,Auto,80\n2026-12-15,9.15 am,Tea,10\n')
    expect(two.records.map(stamp)).toEqual(['2026-12-15 21:40:00', '2026-12-15 09:15:00'])
  })
  it('detects month-first files', () => {
    const out = run('date,amount\n12/15/2026,5\n12/01/2026,5\n')
    expect(out.records.map((r) => isoDate(r.ts))).toEqual(['2026-12-15', '2026-12-01'])
  })
  it('amount formats', () => {
    expect(parseAmount('₹ 1,25,000.75')?.paise).toBe(12500075)
    expect(parseAmount('Rs. 200/-')?.paise).toBe(20000)
    expect(parseAmount('(150)')?.paise).toBe(-15000)
    expect(parseAmount('-₹80')?.paise).toBe(-8000)
    expect(parseAmount('500 Cr')).toEqual({ paise: 50000, mark: 'cr' })
    expect(parseAmount('1,5')).toBeNull()
  })
})

describe('money added vs expense', () => {
  it('debit / credit columns', () => {
    const out = run(
      'Date,Narration,Withdrawal,Deposit,Balance\n15/12/2026,From dad,,5000,5000\n16/12/2026,Books,300,,4700\n17/12/2026,bad,1,2,3\n',
    )
    expect(out.records.map((r) => [r.type, r.paise])).toEqual([['fund', 500000], ['expense', 30000]])
    expect(out.records[0].custom).toEqual({ Balance: '5000' })
    expect(out.errors).toHaveLength(1)
  })
  it('type column', () => {
    const out = run('date,amount,type\n15/12/2026,100,Money added\n15/12/2026,100,income\n15/12/2026,100,Expense\n')
    expect(out.records.map((r) => r.type)).toEqual(['fund', 'fund', 'expense'])
  })
  it('signed amounts: negative is an expense', () => {
    expect(run('date,amount\n15/12/2026,-50\n15/12/2026,500\n').records.map((r) => r.type)).toEqual(['expense', 'fund'])
    expect(run('date,amount\n15/12/2026,50\n').records[0].type).toBe('expense')
  })
})

describe('duplicates and modes', () => {
  const file = 'date,amount,note\n15/12/2026,10,Tea\n15/12/2026,10,Tea\n16/12/2026,20,Auto\n'
  it('skips exact duplicates inside the file and against existing data', () => {
    const { records } = run(file)
    const first = planImport(records, [], 'add')
    expect([first.add.length, first.duplicates.length]).toEqual([2, 1])
    const again = planImport(records, first.add, 'add')
    expect([again.add.length, again.duplicates.length]).toEqual([0, 3])
    expect(planImport(records, first.add, 'replace').add).toHaveLength(2)
    expect(planImport(records, first.add, 'add', true).add).toHaveLength(3)
  })
})

describe('round trip', () => {
  const full: Rec[] = [
    { id: 'a', type: 'fund', ts: makeTs(2026, 12, 15, 9, 0, 7), paise: 500000, note: 'Starting money' },
    {
      id: 'b', type: 'expense', ts: makeTs(2026, 12, 15, 23, 59, 59), paise: 1, note: '=SUM(A1), "quoted"\nline; two ',
      category: 'Food', custom: { 'Ref No': '007', note: 'own column called note', 'weird,name': "'-x" },
    },
    { id: 'c', type: 'expense', ts: makeTs(2026, 12, 16, 1), paise: 1000, note: 'Tea' },
    { id: 'd', type: 'expense', ts: makeTs(2026, 12, 16, 1), paise: 1000, note: 'Tea' }, // two real records
  ]
  const sorted = (r: Rec[]) => [...r].sort((a, b) => (a.id < b.id ? -1 : 1)).map((x) => [x.id, contentKey(x)])

  it('CSV restores everything exactly', () => {
    const csv = exportCSV(full)
    const out = run(csv)
    expect(out.errors).toEqual([])
    const plan = planImport(out.records, [], 'replace')
    expect(sorted(plan.add)).toEqual(sorted(full))
    expect(csv).toContain("'=SUM")
    const again = planImport(out.records, full, 'add')
    expect([again.add.length, again.update.length, again.duplicates.length]).toEqual([0, 0, 4])
  })
  it('an edited row updates by id instead of doubling', () => {
    const edited = full.map((r) => (r.id === 'c' ? { ...r, paise: 1500 } : r))
    const plan = planImport(run(exportCSV(edited)).records, full, 'add')
    expect([plan.add.length, plan.update.length, plan.duplicates.length]).toEqual([0, 1, 3])
  })
  it('a copied and edited row never overwrites the original', () => {
    const copy = [...full, { ...full[2], paise: 9900 }]
    const plan = planImport(run(exportCSV(copy)).records, [], 'replace')
    expect(plan.add).toHaveLength(5)
    expect(new Set(plan.add.map((r) => r.id)).size).toBe(5)
  })
  it('foreign "id" columns are never trusted', () => {
    const out = run('id,date,amount\n1,15/12/2026,5\n')
    expect(out.records[0]).toMatchObject({ id: '', custom: { id: '1' } })
  })
  it('JSON', () => {
    const back = parseJSON(exportJSON(full, { period: DEFAULT_PERIOD, name: 'A' }))
    expect(sorted(back.records)).toEqual(sorted(full))
    expect(back.period).toEqual(DEFAULT_PERIOD)
    expect(() => parseJSON('{"x":1}')).toThrow()
  })
})
