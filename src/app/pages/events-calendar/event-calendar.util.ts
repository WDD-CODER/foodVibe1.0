import type { MenuEvent } from '@models/menu-event.model'
import { isActiveStage } from 'src/app/core/utils/event-stage-ui.util'

/** Plan 833: pure date helpers for the events calendar. Dates are ISO `yyyy-mm-dd` strings built with Date.UTC. */

export type CalendarView = 'month' | 'week'

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

/** True for a real calendar date written as `yyyy-mm-dd`. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = ISO_RE.exec(value)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

function toUtc(iso: string): number {
  const m = ISO_RE.exec(iso)!
  return Date.UTC(+m[1], +m[2] - 1, +m[3])
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * DAY_MS)
}

function weekdayOf(iso: string): number {
  return new Date(toUtc(iso)).getUTCDay()
}

/** The 7 days of the week holding `anchorIso`, Sunday first. */
export function weekDays(anchorIso: string): string[] {
  const start = addDays(anchorIso, -weekdayOf(anchorIso))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** The weeks covering the month of `anchorIso`, each a list of 7 ISO dates. */
export function monthGrid(anchorIso: string, weekStartsOn = 0): string[][] {
  const first = `${anchorIso.slice(0, 7)}-01`
  const lead = (weekdayOf(first) - weekStartsOn + 7) % 7
  const gridStart = addDays(first, -lead)
  const month = anchorIso.slice(0, 7)
  const weeks: string[][] = []
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(gridStart, w * 7 + i))
    // Stop once a whole week lies after the month.
    if (w > 0 && week[0].slice(0, 7) > month) break
    weeks.push(week)
  }
  return weeks
}

/** Moves the anchor by one month or one week; a month shift clamps to the last day of the target month. */
export function shiftAnchor(anchorIso: string, view: CalendarView, delta: number): string {
  if (view === 'week') return addDays(anchorIso, 7 * delta)
  const y = +anchorIso.slice(0, 4)
  const m = +anchorIso.slice(5, 7) - 1 + delta
  const d = +anchorIso.slice(8, 10)
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return fromUtc(Date.UTC(y, m, Math.min(d, lastDay)))
}

function byTimeThenName(a: MenuEvent, b: MenuEvent): number {
  const ta = a.startTime || ''
  const tb = b.startTime || ''
  if (ta && !tb) return -1
  if (!ta && tb) return 1
  if (ta !== tb) return ta < tb ? -1 : 1
  return (a.name || '').localeCompare(b.name || '', 'he')
}

/** ISO date → events of that day (valid date only, never `not_closed`), time order with empty times last, then name. */
export function eventsByDay(events: readonly MenuEvent[]): Map<string, MenuEvent[]> {
  const map = new Map<string, MenuEvent[]>()
  for (const event of events) {
    if (!isIsoDate(event.eventDate) || event.stage === 'not_closed') continue
    const list = map.get(event.eventDate)
    if (list) list.push(event)
    else map.set(event.eventDate, [event])
  }
  for (const list of map.values()) list.sort(byTimeThenName)
  return map
}

/** ISO dates holding two or more live events (see `isActiveStage`). */
export function clashDays(events: readonly MenuEvent[]): Set<string> {
  const counts = new Map<string, number>()
  for (const [day, list] of eventsByDay(events)) {
    const live = list.filter((e) => isActiveStage(e.stage)).length
    if (live > 0) counts.set(day, live)
  }
  return new Set([...counts].filter(([, n]) => n >= 2).map(([day]) => day))
}

/** Events without a valid date that are not `not_closed`. */
export function undatedCount(events: readonly MenuEvent[]): number {
  return events.filter((e) => !isIsoDate(e.eventDate) && e.stage !== 'not_closed').length
}
