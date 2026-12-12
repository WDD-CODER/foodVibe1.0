import type { EventTimelineKey, EventTimelineStep, MenuEvent } from '@models/menu-event.model'

import { isActiveStage } from './event-stage-ui.util'

/** Plan 851: the built-in day schedule, minutes from the serve time (negative = before). */
export const TIMELINE_TEMPLATE: readonly { key: Exclude<EventTimelineKey, 'custom'>; offset: number }[] = [
  { key: 'prep', offset: -360 },
  { key: 'loading', offset: -150 },
  { key: 'departure', offset: -120 },
  { key: 'arrival', offset: -90 },
  { key: 'setup', offset: -75 },
  { key: 'serving', offset: 0 },
  { key: 'teardown', offset: 120 },
  { key: 'return', offset: 180 }
]

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/
const DAY_END = 24 * 60 - 1

/** Minutes since midnight of an `HH:MM` string, or null when it is empty or not a time. */
export function toMinutes(hm: string | undefined): number | null {
  const match = HM.exec(hm ?? '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

export function fromMinutes(minutes: number): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

/** Steps counted from the serve time; a step that falls before 00:00 or after 23:59 is left out. */
export function timelineFromServeTime(serveTime: string | undefined, newId: () => string): EventTimelineStep[] {
  const serve = toMinutes(serveTime)
  if (serve === null) return []
  const steps: EventTimelineStep[] = []
  for (const { key, offset } of TIMELINE_TEMPLATE) {
    const at = serve + offset
    if (at < 0 || at > DAY_END) continue
    steps.push({ _id: newId(), key, time: fromMinutes(at) })
  }
  return sortTimeline(steps)
}

/** The time of a new step: one hour after the latest timed one (never past 23:59), 12:00 when there is none. */
export function nextStepTime(steps: readonly EventTimelineStep[]): string {
  const minutes = steps.map((s) => toMinutes(s.time)).filter((m): m is number => m !== null)
  return minutes.length === 0 ? '12:00' : fromMinutes(Math.min(DAY_END, Math.max(...minutes) + 60))
}

/** By time; steps with equal times keep their order. */
export function sortTimeline(steps: readonly EventTimelineStep[]): EventTimelineStep[] {
  return steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => a.step.time.localeCompare(b.step.time) || a.index - b.index)
    .map((entry) => entry.step)
}

/** First and last minute of an event's day: its steps, else start time to serve time; null when it has neither. */
export function eventSpan(
  event: Pick<MenuEvent, 'timeline' | 'startTime' | 'serveTime'>
): { from: number; to: number } | null {
  const minutes = (event.timeline ?? []).map((s) => toMinutes(s.time)).filter((m): m is number => m !== null)
  if (minutes.length > 0) return { from: Math.min(...minutes), to: Math.max(...minutes) }
  const start = toMinutes(event.startTime)
  const serve = toMinutes(event.serveTime)
  if (start === null || serve === null) return null
  return { from: Math.min(start, serve), to: Math.max(start, serve) }
}

/** Ids of live events whose hours overlap another live event's. Touching ends do not overlap. */
export function overlappingEventIds(events: readonly MenuEvent[]): Set<string> {
  const spans = events
    .filter((e) => isActiveStage(e.stage))
    .map((e) => ({ id: e._id, span: eventSpan(e) }))
    .filter((e): e is { id: string; span: { from: number; to: number } } => e.span !== null)
  const result = new Set<string>()
  for (let i = 0; i < spans.length; i++) {
    for (let j = i + 1; j < spans.length; j++) {
      // A span of a single minute still occupies that minute.
      const a = spans[i].span
      const b = spans[j].span
      const aTo = Math.max(a.to, a.from + 1)
      const bTo = Math.max(b.to, b.from + 1)
      if (a.from < bTo && b.from < aTo) {
        result.add(spans[i].id)
        result.add(spans[j].id)
      }
    }
  }
  return result
}

export type DayRowKind = EventTimelineKey | 'start' | 'noTimes'

export interface DayRow {
  /** `HH:MM`, or '' for the `noTimes` row. */
  time: string
  kind: DayRowKind
  label: string
  note: string
  event: MenuEvent
}

/** Rows of one day across events, by time then event name; `not_closed` events are dropped. */
export function daySchedule(events: readonly MenuEvent[], eventId?: string | null): DayRow[] {
  const timed: DayRow[] = []
  const untimed: DayRow[] = []
  for (const event of events) {
    if (event.stage === 'not_closed') continue
    if (eventId && event._id !== eventId) continue
    const steps = event.timeline ?? []
    if (steps.length > 0) {
      for (const s of steps) {
        timed.push({ time: s.time, kind: s.key, label: s.label ?? '', note: s.note ?? '', event })
      }
      continue
    }
    const fallback: DayRow[] = []
    if (event.startTime) fallback.push({ time: event.startTime, kind: 'start', label: '', note: '', event })
    if (event.serveTime) fallback.push({ time: event.serveTime, kind: 'serving', label: '', note: '', event })
    if (fallback.length > 0) timed.push(...fallback)
    else untimed.push({ time: '', kind: 'noTimes', label: '', note: '', event })
  }
  timed.sort((a, b) => a.time.localeCompare(b.time) || a.event.name.localeCompare(b.event.name))
  untimed.sort((a, b) => a.event.name.localeCompare(b.event.name))
  return [...timed, ...untimed]
}
