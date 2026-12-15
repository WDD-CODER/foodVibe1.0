/** Plan 847 — pure date and minimum-order rules for a supplier's terms. Whole-day steps on `YYYY-MM-DD` (UTC math, so no daylight-saving shift). */

export interface SupplierTerms {
  /** 0 = Sunday … 6 = Saturday; empty = delivers any day. */
  deliveryDays?: readonly number[]
  minOrderMov?: number
  leadTimeDays?: number
  /** `HH:MM`; ignored when malformed. */
  orderCutoffTime?: string
}

export type ScheduleKind = 'none' | 'ok' | 'late'

export interface PlanSchedule {
  kind: ScheduleKind
  /** First delivery day the supplier can make when ordering now. */
  nextDelivery: string
  /** The delivery day that serves the event (the day before it or earlier); null without a usable event date. */
  eventDelivery: string | null
  /** The date the order must leave by to get `nextDelivery`; null without a usable event date or when late. */
  orderBy: string | null
  /** The valid cutoff time, or null. */
  cutoff: string | null
}

export type MinimumCheck = { kind: 'ok' } | { kind: 'below'; gap: number } | { kind: 'unknown' }

const DAY_MS = 86_400_000
const ISO = /^(\d{4})-(\d{2})-(\d{2})/
const CUTOFF = /^([01]\d|2[0-3]):[0-5]\d$/

function toUtc(iso: string): number | null {
  const m = ISO.exec(iso)
  if (!m) return null
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3])
  const d = new Date(ms)
  // reject 2026-02-31 style dates that roll over
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? ms : null
}

export function addDays(iso: string, n: number): string {
  const ms = toUtc(iso)
  return ms === null ? '' : new Date(ms + n * DAY_MS).toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday; -1 when `iso` is not a date. */
export function weekdayOf(iso: string): number {
  const ms = toUtc(iso)
  return ms === null ? -1 : new Date(ms).getUTCDay()
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** Local calendar day of `now` as `YYYY-MM-DD`. */
function localIso(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function localTime(now: Date): string {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function safeNum(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0
}

function validDays(terms: SupplierTerms): number[] {
  return (terms.deliveryDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
}

export function planSchedule(terms: SupplierTerms, eventDate: string | undefined, now: Date): PlanSchedule {
  const days = validDays(terms)
  const lead = Math.floor(safeNum(terms.leadTimeDays))
  const cutoff = terms.orderCutoffTime && CUTOFF.test(terms.orderCutoffTime) ? terms.orderCutoffTime : null
  if (days.length === 0 && lead === 0 && !cutoff) {
    return { kind: 'none', nextDelivery: '', eventDelivery: null, orderBy: null, cutoff: null }
  }

  const today = localIso(now)
  const firstOrderDay = cutoff && localTime(now) > cutoff ? addDays(today, 1) : today
  let nextDelivery = addDays(firstOrderDay, lead)
  for (let i = 0; i < 7 && days.length > 0 && !days.includes(weekdayOf(nextDelivery)); i++) {
    nextDelivery = addDays(nextDelivery, 1)
  }

  const eventIso = eventDate && toUtc(eventDate) !== null ? eventDate.slice(0, 10) : null
  if (!eventIso) return { kind: 'ok', nextDelivery, eventDelivery: null, orderBy: null, cutoff }

  // The goods are needed the day BEFORE the event.
  const neededBy = addDays(eventIso, -1)
  let eventDelivery = neededBy
  for (let i = 0; i < 7 && days.length > 0 && !days.includes(weekdayOf(eventDelivery)); i++) {
    eventDelivery = addDays(eventDelivery, -1)
  }
  const late = nextDelivery > neededBy || addDays(eventDelivery, -lead) < firstOrderDay
  return {
    kind: late ? 'late' : 'ok',
    nextDelivery,
    eventDelivery,
    // Counted from the delivery the card prints, so it is never after that delivery (plan 878).
    orderBy: late ? null : addDays(nextDelivery, -lead),
    cutoff
  }
}

export function checkMinimum(terms: SupplierTerms, total: number, partial: boolean): MinimumCheck {
  const min = safeNum(terms.minOrderMov)
  if (min <= 0 || total >= min) return { kind: 'ok' }
  return partial ? { kind: 'unknown' } : { kind: 'below', gap: min - total }
}

/** The item with the earliest order-by date among suppliers that can still make it; null when none. */
export function earliestDeadline<T>(
  items: readonly { item: T; schedule: PlanSchedule | null }[]
): { item: T; orderBy: string } | null {
  let best: { item: T; orderBy: string } | null = null
  for (const { item, schedule } of items) {
    if (!schedule || schedule.kind !== 'ok' || !schedule.orderBy) continue
    if (!best || schedule.orderBy < best.orderBy) best = { item, orderBy: schedule.orderBy }
  }
  return best
}
