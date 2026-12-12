import type { EventTimelineStep, MenuEvent } from '@models/menu-event.model'
import { eventTimelineSchema } from '@schemas/entities/menu-event.schema'
import {
  daySchedule,
  nextStepTime,
  overlappingEventIds,
  sortTimeline,
  timelineFromServeTime
} from './event-timeline.util'

let counter = 0
const newId = (): string => `id${++counter}`
const ev = (over: Partial<MenuEvent>): MenuEvent =>
  ({ _id: 'x', name: 'a', eventDate: '2026-12-15', ...over }) as MenuEvent
const step = (time: string, key: EventTimelineStep['key'] = 'custom'): EventTimelineStep => ({
  _id: `s${time}`,
  key,
  time,
  label: key === 'custom' ? 'x' : undefined
})
const timeOf = (steps: EventTimelineStep[], key: string): string | undefined => steps.find((s) => s.key === key)?.time

describe('event-timeline.util', () => {
  it('puts a new step an hour after the latest one, capped at 23:59, or at 12:00', () => {
    expect(nextStepTime([step('18:00'), step('09:00')])).toBe('19:00')
    expect(nextStepTime([step('23:30')])).toBe('23:59')
    expect(nextStepTime([])).toBe('12:00')
    expect(nextStepTime([step('')])).toBe('12:00')
  })

  it('counts back from a serve time', () => {
    const steps = timelineFromServeTime('20:00', newId)
    expect(timeOf(steps, 'loading')).toBe('17:30')
    expect(timeOf(steps, 'departure')).toBe('18:00')
    expect(timeOf(steps, 'prep')).toBe('14:00')
    expect(timeOf(steps, 'serving')).toBe('20:00')
    expect(timeOf(steps, 'return')).toBe('23:00')
    expect(steps.length).toBe(8)
  })

  it('leaves out steps that fall outside the day', () => {
    const early = timelineFromServeTime('01:00', newId).map((s) => s.key)
    expect(early).toEqual(['serving', 'teardown', 'return'])
    const late = timelineFromServeTime('21:00', newId).map((s) => s.key)
    expect(late).not.toContain('return')
    expect(late).toContain('teardown')
    expect(timelineFromServeTime('23:00', newId).map((s) => s.key)).not.toContain('teardown')
  })

  it('gives nothing for an empty or invalid serve time', () => {
    expect(timelineFromServeTime('', newId)).toEqual([])
    expect(timelineFromServeTime('25:00', newId)).toEqual([])
    expect(timelineFromServeTime(undefined, newId)).toEqual([])
  })

  it('sorts by time and keeps equal times in order', () => {
    const a = { ...step('10:00'), _id: 'a' }
    const b = { ...step('09:00'), _id: 'b' }
    const c = { ...step('10:00'), _id: 'c' }
    expect(sortTimeline([a, b, c]).map((s) => s._id)).toEqual(['b', 'a', 'c'])
  })

  describe('overlappingEventIds', () => {
    it('finds overlapping events', () => {
      const ids = overlappingEventIds([
        ev({ _id: '1', startTime: '16:00', serveTime: '21:00' }),
        ev({ _id: '2', startTime: '19:00', serveTime: '23:00' })
      ])
      expect([...ids].sort()).toEqual(['1', '2'])
    })
    it('does not count touching ends', () => {
      const ids = overlappingEventIds([
        ev({ _id: '1', startTime: '16:00', serveTime: '19:00' }),
        ev({ _id: '2', startTime: '19:00', serveTime: '22:00' })
      ])
      expect(ids.size).toBe(0)
    })
    it('ignores a finished event and a lone event', () => {
      const finished = overlappingEventIds([
        ev({ _id: '1', startTime: '16:00', serveTime: '21:00' }),
        ev({ _id: '2', startTime: '19:00', serveTime: '23:00', stage: 'finished' })
      ])
      expect(finished.size).toBe(0)
      expect(overlappingEventIds([ev({ _id: '1', startTime: '16:00', serveTime: '21:00' })]).size).toBe(0)
    })
    it('counts a single-minute span', () => {
      const ids = overlappingEventIds([
        ev({ _id: '1', startTime: '16:00', serveTime: '21:00' }),
        ev({ _id: '2', timeline: [step('18:00')] })
      ])
      expect(ids.size).toBe(2)
    })
  })

  describe('daySchedule', () => {
    it('falls back to start and serve times and ends with a noTimes row', () => {
      const rows = daySchedule([
        ev({ _id: '1', name: 'b' }),
        ev({ _id: '2', name: 'a', startTime: '10:00', serveTime: '12:00' })
      ])
      expect(rows.map((r) => r.kind)).toEqual(['start', 'serving', 'noTimes'])
      expect(rows[2].event._id).toBe('1')
    })
    it('uses the timeline steps in time order', () => {
      const rows = daySchedule([ev({ _id: '1', timeline: [step('12:00'), step('08:00')], startTime: '01:00' })])
      expect(rows.map((r) => r.time)).toEqual(['08:00', '12:00'])
    })
    it('narrows to one event and drops not_closed', () => {
      const events = [
        ev({ _id: '1', name: 'a', serveTime: '10:00' }),
        ev({ _id: '2', name: 'b', serveTime: '11:00' }),
        ev({ _id: '3', name: 'c', serveTime: '09:00', stage: 'not_closed' })
      ]
      expect(daySchedule(events).map((r) => r.event._id)).toEqual(['1', '2'])
      expect(daySchedule(events, '2').map((r) => r.event._id)).toEqual(['2'])
    })
  })

  describe('eventTimelineSchema', () => {
    it('accepts 07:30 and 20 steps', () => {
      expect(eventTimelineSchema.safeParse([{ _id: 'a', key: 'prep', time: '07:30' }]).success).toBe(true)
      const twenty = Array.from({ length: 20 }, (_, i) => ({ _id: `i${i}`, key: 'prep', time: '07:30' }))
      expect(eventTimelineSchema.safeParse(twenty).success).toBe(true)
      expect(eventTimelineSchema.safeParse([...twenty, { _id: 'z', key: 'prep', time: '07:30' }]).success).toBe(false)
    })
    it('refuses 7:30, 24:00 and a missing time', () => {
      expect(eventTimelineSchema.safeParse([{ _id: 'a', key: 'prep', time: '7:30' }]).success).toBe(false)
      expect(eventTimelineSchema.safeParse([{ _id: 'a', key: 'prep', time: '24:00' }]).success).toBe(false)
      expect(eventTimelineSchema.safeParse([{ _id: 'a', key: 'prep' }]).success).toBe(false)
    })
  })
})
