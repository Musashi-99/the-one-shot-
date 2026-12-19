// Smart capture: guesses what a line of text is. It only suggests; the user decides.
import { dayFromISO, dayOf, fmtWeekday, isoDay, startOfDay, weekday } from './dates'
import { toPaise } from './money'

export type CaptureKind = 'inbox' | 'note' | 'task' | 'expense'

export interface Parsed {
  kind: CaptureKind
  /** expense amount */
  paise?: number
  /** text with the amount / date / markers removed */
  text: string
  dueAt?: number
  hasTime: boolean
  tags: string[]
  person?: string
  priority: 0 | 1 | 2 | 3
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WD = '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)'
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'

const nextWeekday = (today: number, target: number) => today + (((target - weekday(today) + 7) % 7) || 7)

function monthDay(today: number, month: number, date: number): number | null {
  const year = Number(isoDay(today).slice(0, 4))
  for (const y of [year, year + 1]) {
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`
    const day = dayFromISO(iso)
    if (isoDay(day) === iso && day >= today) return day
  }
  return null
}

const DATE_RULES: [RegExp, (m: RegExpMatchArray, today: number) => number | null][] = [
  [/\btoday\b/i, (_, t) => t],
  [/\b(tomorrow|tmrw|tmr)\b/i, (_, t) => t + 1],
  [/\bin (\d{1,3}) days?\b/i, (m, t) => t + Number(m[1])],
  [/\bnext week\b/i, (_, t) => nextWeekday(t, 1)],
  [/\b(?:this )?weekend\b/i, (_, t) => (weekday(t) === 6 ? t : nextWeekday(t, 6))],
  [new RegExp(`\\b(?:next |on |this )?${WD}\\b`, 'i'), (m, t) => nextWeekday(t, WEEKDAYS.indexOf(m[1].slice(0, 3).toLowerCase()))],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MON}\\b`, 'i'), (m, t) => monthDay(t, MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]))],
  [new RegExp(`\\b${MON} (\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'), (m, t) => monthDay(t, MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]))],
]

const TIME = /\b(?:at )?(?:(\d{1,2})(?::(\d{2}))?\s?(am|pm)|([01]?\d|2[0-3]):([0-5]\d))\b/i
// a leading number is an amount unless it is clearly a time ("6pm", "6:30")
const AMOUNT = /^(?:₹|rs\.?\s?)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\s?(?:am|pm)\b)(?=\s|$)/i

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

export function parseCapture(input: string, now = Date.now()): Parsed {
  const today = dayOf(now)
  let text = input.trim()
  const tags = [...text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map((m) => m[1].toLowerCase())
  const person = /(?:^|\s)@([\p{L}\p{N}_.-]+)/u.exec(text)?.[1]
  const marks = /(?:^|\s)(!{1,3})(?=\s|$)/.exec(text)?.[1].length ?? 0
  const base = { hasTime: false, tags: [...new Set(tags)], person, priority: marks as Parsed['priority'] }

  if (/^(-|\*|\[\s?x?\])\s/i.test(text) || text.includes('\n')) return { ...base, kind: 'note', text }

  const amount = AMOUNT.exec(text)
  if (amount) {
    const paise = toPaise(amount[1])
    if (paise) return { ...base, kind: 'expense', paise, text: tidy(text.slice(amount[0].length)) }
  }

  let due: number | null = null
  for (const [pattern, toDay] of DATE_RULES) {
    const m = pattern.exec(text)
    if (!m) continue
    due = toDay(m, today)
    if (due !== null) {
      text = text.replace(m[0], ' ')
      break
    }
  }
  let minutes: number | null = null
  const time = TIME.exec(text)
  if (time) {
    const [all, h12, m12, ampm, h24, m24] = time
    if (ampm && Number(h12) >= 1 && Number(h12) <= 12)
      minutes = ((Number(h12) % 12) + (ampm.toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(m12 ?? 0)
    else if (h24) minutes = Number(h24) * 60 + Number(m24)
    if (minutes !== null) {
      text = text.replace(all, ' ')
      due ??= today
    }
  }

  const clean = tidy(text.replace(/(^|\s)(#[\p{L}\p{N}_-]+|@[\p{L}\p{N}_.-]+|!{1,3})(?=\s|$)/gu, ' '))
  if (due !== null)
    return { ...base, kind: 'task', text: clean || tidy(input), dueAt: startOfDay(due) + (minutes ?? 0) * 60_000, hasTime: minutes !== null }
  if (marks || person) return { ...base, kind: 'task', text: clean || tidy(input) }
  return { ...base, kind: 'inbox', text: tidy(input) }
}

/** The line shown in the suggestion chip, or null when there is nothing to suggest. */
export function suggestion(p: Parsed, rupees: (paise: number) => string, now = Date.now()): string | null {
  if (p.kind === 'expense') return `Looks like an expense · ${rupees(p.paise!)}${p.text ? ` · ${p.text}` : ''}`
  if (p.kind === 'task') {
    if (p.dueAt === undefined) return 'Looks like a task'
    const day = dayOf(p.dueAt)
    const today = dayOf(now)
    return `Looks like a task · due ${day === today ? 'today' : day === today + 1 ? 'tomorrow' : fmtWeekday(day)}`
  }
  if (p.kind === 'note') return 'Looks like a note'
  return null
}
