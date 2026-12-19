// All dates are IST. India has no daylight saving, so a fixed +05:30 offset is exact.
export const IST_OFFSET = 330 * 60_000
export const DAY_MS = 86_400_000

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const pad = (n: number) => String(n).padStart(2, '0')

/** Number of the IST calendar day that contains `ts` (days since 1970-01-01). */
export const dayOf = (ts: number) => Math.floor((ts + IST_OFFSET) / DAY_MS)
/** 'YYYY-MM-DD' to day number. */
export const dayFromISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}
/** Timestamp of IST midnight that starts `day`. */
export const startOfDay = (day: number) => day * DAY_MS - IST_OFFSET

export const makeTs = (y: number, m: number, d: number, h = 0, min = 0, s = 0) =>
  Date.UTC(y, m - 1, d, h, min, s) - IST_OFFSET

const shifted = (ts: number) => new Date(ts + IST_OFFSET)
export const isoDate = (ts: number) => shifted(ts).toISOString().slice(0, 10)
export const time24 = (ts: number) => shifted(ts).toISOString().slice(11, 19)
export const istHour = (ts: number) => shifted(ts).getUTCHours()

export const fmtTime = (ts: number) => {
  const d = shifted(ts)
  const h = d.getUTCHours()
  return `${h % 12 || 12}:${pad(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'}`
}
/** "15 Dec" */
export const fmtDay = (day: number) => {
  const d = new Date(day * DAY_MS)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}
/** "Tue, 15 Dec" */
export const fmtWeekday = (day: number) => `${WEEKDAYS[new Date(day * DAY_MS).getUTCDay()]}, ${fmtDay(day)}`
/** "20 Dec 2026" */
export const fmtFull = (day: number) => `${fmtDay(day)} ${new Date(day * DAY_MS).getUTCFullYear()}`
export const fmtDateTime = (ts: number) => `${fmtDay(dayOf(ts))}, ${fmtTime(ts)}`
/** Current time floored to seconds, so exports round-trip exactly. */
export const nowSeconds = () => Math.floor(Date.now() / 1000) * 1000

export const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
/** 0 = Sunday */
export const weekday = (day: number) => new Date(day * DAY_MS).getUTCDay()
/** 'YYYY-MM-DD' + 'HH:mm' (IST) to a timestamp. */
export const fromInputs = (date: string, time = '00:00') => {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return makeTs(y, m, d, h, min)
}
export const inputTime = (ts: number) => time24(ts).slice(0, 5)
/** "Today", "Yesterday", "Tomorrow" or "12 Dec" */
export const relativeDay = (day: number, today: number) =>
  day === today ? 'Today' : day === today - 1 ? 'Yesterday' : day === today + 1 ? 'Tomorrow' : fmtDay(day)
