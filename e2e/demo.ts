// Sample data for screenshots and layout tests only. Nothing here is part of the app.
const at = (date: string, time = '10:00') => Date.parse(`${date}T${time}:00+05:30`)
const stamp = { createdAt: at('2026-12-18'), updatedAt: at('2026-12-19') }

const spend = (id: string, date: string, time: string, rupees: number, note: string, category?: string, extra = {}) => ({
  id, ts: at(date, time), paise: rupees * 100, note, category, ...stamp, ...extra,
})
const task = (id: string, title: string, date: string | null, extra = {}) => ({
  id, title, notes: '', status: 'todo', priority: 0, dueAt: date ? at(date, '00:00') : undefined, hasTime: false,
  checklist: [], tags: [], links: [], order: 0, ...stamp, ...extra,
})
const note = (id: string, title: string, body: string, tags: string[], extra = {}) => ({
  id, title, body, tags, pinned: false, archived: false, isSnippet: false, links: [], ...stamp, ...extra,
})

export const demo = {
  app: 'life-hub',
  version: 1,
  settings: { name: 'Asha', dailyPlan: { start: '2026-12-15', end: '2027-01-09' } },
  funds: [spend('f1', '2026-12-15', '09:00', 12000, 'Starting money'), spend('f2', '2026-12-18', '18:00', 2000, 'From home')],
  expenses: [
    spend('e1', '2026-12-15', '13:10', 180, 'Lunch', 'Food'),
    spend('e2', '2026-12-16', '09:20', 80, 'Auto', 'Travel'),
    spend('e3', '2026-12-17', '20:00', 640, 'Groceries', 'Food'),
    spend('e4', '2026-12-18', '21:00', 350, 'Movie', 'Fun'),
    spend('e5', '2026-12-19', '16:30', 899, 'T-shirt', 'Shopping'),
    spend('e6', '2026-12-20', '08:45', 40, 'Tea', 'Food'),
    spend('e7', '2026-12-20', '09:30', 120, 'Auto', 'Travel'),
    spend('e8', '2026-12-19', '10:00', 4200, 'Train tickets', 'Travel', { tripId: 'goa', countsInPlan: false }),
  ],
  notes: [
    note('n1', 'Goa packing ideas', 'Sunscreen, light shirts\n- [ ] Waterproof pouch\n- [x] Power bank', ['travel'], { pinned: true }),
    note('n2', 'Project meeting', '## Agenda\n- Timeline\n\n## Actions\n- [ ] Send the draft', ['work']),
    note('n3', 'Email: leave request', 'Hi {name},\n\nI will be away from 25 to 30 December.\n\nThanks', ['email'], { isSnippet: true }),
  ],
  inbox: [{ id: 'i1', text: '250 birthday gift', ...stamp }, { id: 'i2', text: 'book dentist friday', ...stamp }],
  tasks: [
    task('t1', 'Submit the report', '2026-12-19', { priority: 3 }),
    task('t2', 'Email Priya the photos', '2026-12-20', { person: 'priya', priority: 2 }),
    task('t3', 'Pay phone recharge', '2026-12-20', { tags: ['bills'] }),
    task('t4', 'Gym', '2026-12-20', { dueAt: at('2026-12-20', '18:00'), hasTime: true }),
    task('t5', 'Renew library books', '2026-12-22'),
    task('t6', 'Refund from the hostel', null, { status: 'waiting', person: 'warden', waitingSince: at('2026-12-16') }),
  ],
  trips: [
    { id: 'goa', name: 'Goa with friends', destination: 'Goa', emoji: '🏖️', color: 'blue', startDate: '2026-12-25', endDate: '2026-12-29', budgetPaise: 2000000, notesText: '', countsInPlan: false, ...stamp },
  ],
  tripItems: [
    { id: 'ti1', tripId: 'goa', dayIndex: 0, time: '11:00', title: 'Check in', type: 'stay', place: 'Calangute Beach, Goa', booked: true, order: 0, ...stamp },
    { id: 'ti2', tripId: 'goa', dayIndex: 0, time: '17:00', title: 'Sunset at the fort', type: 'activity', place: 'Aguada Fort', mapUrl: 'https://maps.app.goo.gl/example', booked: false, order: 1, ...stamp },
    { id: 'ti3', tripId: 'goa', dayIndex: 1, title: 'Beach day', type: 'activity', booked: false, order: 0, ...stamp },
  ],
  packing: [
    { id: 'p1', tripId: 'goa', category: 'Documents', text: 'ID card', packed: true, order: 0, ...stamp },
    { id: 'p2', tripId: 'goa', category: 'Clothes', text: 'Swimwear', packed: false, order: 1, ...stamp },
    { id: 'p3', tripId: 'goa', category: 'Electronics', text: 'Phone charger', packed: false, order: 2, ...stamp },
  ],
  bookings: [
    { id: 'b1', tripId: 'goa', kind: 'train', provider: 'Konkan Express', ref: 'PNR 4521', fromPlace: 'Mumbai', toPlace: 'Madgaon', startAt: at('2026-12-25', '06:40'), endAt: at('2026-12-25', '15:20'), ...stamp },
  ],
}
