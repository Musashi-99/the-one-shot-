export type RecordType = 'expense' | 'fund'

/** Every stored row. Times are epoch ms. */
export interface Base {
  id: string
  createdAt?: number
  updatedAt?: number
  /** soft delete: the row sits in the Trash until purged */
  deletedAt?: number
}

/** A money entry: an expense or money added. */
export interface Rec extends Base {
  type: RecordType
  /** epoch milliseconds, whole seconds */
  ts: number
  /** money as integer paise */
  paise: number
  note: string
  category?: string
  /** extra CSV columns, never thrown away */
  custom?: Record<string, string>
  tripId?: string
  /** false = "Paid separately": shown in the trip budget, ignored by pocket money */
  countsInPlan?: boolean
  foreign?: { code: string; amount: number; rate: number }
}

export type LinkType = 'note' | 'task' | 'trip'
export interface Link {
  type: LinkType
  id: string
}

export interface Note extends Base {
  title: string
  body: string
  tags: string[]
  pinned: boolean
  archived: boolean
  isSnippet: boolean
  links: Link[]
}

export interface InboxItem extends Base {
  text: string
}

export type TaskStatus = 'todo' | 'done' | 'waiting' | 'someday'
export interface Repeat {
  freq: 'daily' | 'weekly' | 'monthly' | 'custom'
  every: number
  /** weekly: 0 = Sunday */
  days?: number[]
  /** monthly: the day of month to aim for, so 31 Jan -> 28 Feb -> 31 Mar */
  anchor?: number
}
export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}
export interface Task extends Base {
  title: string
  notes: string
  status: TaskStatus
  priority: 0 | 1 | 2 | 3
  dueAt?: number
  hasTime: boolean
  person?: string
  waitingSince?: number
  repeat?: Repeat
  checklist: ChecklistItem[]
  tags: string[]
  links: Link[]
  doneAt?: number
  /** day number on which this task was starred as one of the Top 3 */
  star?: number
  order: number
}

export interface Trip extends Base {
  name: string
  destination: string
  emoji: string
  color: string
  startDate: string // YYYY-MM-DD
  endDate: string
  budgetPaise?: number
  foreign?: { code: string; rate: number }
  notesText: string
  countsInPlan: boolean
}

export type ItemType = 'stay' | 'transport' | 'food' | 'activity' | 'other'
export interface TripItem extends Base {
  tripId: string
  dayIndex: number
  time?: string // HH:mm
  title: string
  type: ItemType
  place?: string
  /** link pasted from Google Maps */
  mapUrl?: string
  visitedAt?: number
  notes?: string
  costPaise?: number
  booked: boolean
  order: number
}

export interface PackItem extends Base {
  tripId: string
  category: string
  text: string
  packed: boolean
  order: number
}

export type BookingKind = 'flight' | 'train' | 'bus' | 'hotel' | 'other'
export interface Booking extends Base {
  tripId: string
  kind: BookingKind
  provider: string
  ref?: string
  fromPlace?: string
  toPlace?: string
  startAt: number
  endAt?: number
  notes?: string
}

export interface Tables {
  money: Rec[]
  notes: Note[]
  inbox: InboxItem[]
  tasks: Task[]
  trips: Trip[]
  tripItems: TripItem[]
  packing: PackItem[]
  bookings: Booking[]
}
export type TableName = keyof Tables
export const TABLE_NAMES: TableName[] = ['money', 'notes', 'inbox', 'tasks', 'trips', 'tripItems', 'packing', 'bookings']
export const emptyTables = (): Tables => ({
  money: [], notes: [], inbox: [], tasks: [], trips: [], tripItems: [], packing: [], bookings: [],
})

export interface Period {
  start: string // YYYY-MM-DD
  end: string
}

export interface Settings {
  name: string
  /** optional daily limit: spread the money over these dates */
  dailyPlan?: Period
  theme: 'system' | 'light' | 'dark'
  /** when the name or daily limit last changed, for sync */
  sharedAt?: number
  /** set once the switch to the light look has been applied */
  lightLook?: boolean
  reminders: boolean
  hideAmounts: boolean
  firstUse: number
  lastBackup: number | null
  backupEveryDays: number
  /** app lock: PBKDF2 hash of the PIN */
  lock?: { salt: string; hash: string }
}
export const APP_NAME = 'Life Hub'
