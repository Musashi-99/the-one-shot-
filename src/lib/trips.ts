// Trip status and budget math (hub spec 7.6). Pure functions, amounts in paise.
import { dayFromISO, dayOf } from './dates'
import type { Rec, Trip } from './types'

export const tripDays = (trip: Trip) => Math.max(1, dayFromISO(trip.endDate) - dayFromISO(trip.startDate) + 1)

export type TripStatus = 'upcoming' | 'active' | 'past'
export function tripStatus(trip: Trip, now: number): TripStatus {
  const today = dayOf(now)
  return today < dayFromISO(trip.startDate) ? 'upcoming' : today > dayFromISO(trip.endDate) ? 'past' : 'active'
}

export function countdown(trip: Trip, now: number) {
  const today = dayOf(now)
  const status = tripStatus(trip, now)
  if (status === 'past') return 'Ended'
  if (status === 'active') return `Day ${today - dayFromISO(trip.startDate) + 1} of ${tripDays(trip)}`
  const away = dayFromISO(trip.startDate) - today
  return away === 1 ? 'Tomorrow' : `In ${away} days`
}

export function tripBudget(trip: Trip, money: Rec[], now: number) {
  const spent = money
    .filter((r) => r.type === 'expense' && r.tripId === trip.id && !r.deletedAt)
    .reduce((total, r) => total + r.paise, 0)
  const budget = trip.budgetPaise ?? 0
  const left = budget - spent
  const status = tripStatus(trip, now)
  // days still to pay for, including today while the trip is on
  const remaining =
    status === 'upcoming' ? tripDays(trip) : status === 'active' ? dayFromISO(trip.endDate) - dayOf(now) + 1 : 0
  return { budget, spent, left, remaining, perDay: remaining > 0 ? left / remaining : 0 }
}

/** `rate` is how many rupees one unit of the foreign currency costs. */
export const fromForeign = (foreignPaise: number, rate: number) => Math.round(foreignPaise * rate)

export const PACK_CATEGORIES = ['Documents', 'Clothes', 'Electronics', 'Toiletries', 'Misc']

export const PACK_TEMPLATES: Record<string, [string, string][]> = {
  Weekend: [['Documents', 'ID card'], ['Clothes', 'Two sets of clothes'], ['Electronics', 'Phone charger'], ['Toiletries', 'Toothbrush and paste'], ['Misc', 'Water bottle']],
  'One week': [['Documents', 'ID card'], ['Documents', 'Tickets'], ['Clothes', '7 tops'], ['Clothes', '3 bottoms'], ['Clothes', 'Sleepwear'], ['Electronics', 'Phone charger'], ['Electronics', 'Power bank'], ['Toiletries', 'Toothbrush and paste'], ['Toiletries', 'Soap and shampoo'], ['Misc', 'Medicines']],
  Beach: [['Clothes', 'Swimwear'], ['Clothes', 'Flip-flops'], ['Toiletries', 'Sunscreen'], ['Misc', 'Towel'], ['Misc', 'Sunglasses'], ['Electronics', 'Waterproof pouch']],
  'Work trip': [['Documents', 'ID card'], ['Documents', 'Work papers'], ['Clothes', 'Formal wear'], ['Electronics', 'Laptop'], ['Electronics', 'Laptop charger'], ['Toiletries', 'Grooming kit'], ['Misc', 'Notebook and pen']],
}
