import type { MenuEvent } from '@models/menu-event.model'
import { clashDays, eventsByDay, monthGrid, shiftAnchor, undatedCount, weekDays } from './event-calendar.util'

const ev = (over: Partial<MenuEvent>): MenuEvent =>
  ({ _id: 'x', name: 'a', eventDate: '2026-12-15', ...over }) as MenuEvent

describe('event-calendar.util', () => {
  it('builds a month that starts on a Sunday', () => {
    const grid = monthGrid('2026-02-10') // 1 Feb 2026 is a Sunday
    expect(grid[0][0]).toBe('2026-02-01')
    expect(grid.length).toBe(4)
    expect(grid[3][6]).toBe('2026-02-28')
  })

  it('builds a month that starts on a Saturday', () => {
    const grid = monthGrid('2026-08-15') // 1 Aug 2026 is a Saturday
    expect(grid[0][0]).toBe('2026-07-26')
    expect(grid[0][6]).toBe('2026-08-01')
    expect(grid.every((w) => w.length === 7)).toBe(true)
    expect(grid[grid.length - 1]).toContain('2026-08-31')
  })

  it('crosses December into January', () => {
    const grid = monthGrid('2026-12-15')
    const last = grid[grid.length - 1]
    expect(last).toContain('2026-12-31')
    expect(last[6]).toBe('2027-01-02')
  })

  it('starts a week on Sunday', () => {
    expect(weekDays('2026-12-16')[0]).toBe('2026-12-13')
    expect(weekDays('2026-12-16')[6]).toBe('2026-12-19')
    expect(weekDays('2026-12-13')[0]).toBe('2026-12-13')
  })

  it('shifts from 31 January by one month and one week', () => {
    expect(shiftAnchor('2026-01-31', 'month', 1)).toBe('2026-02-28')
    expect(shiftAnchor('2026-03-15', 'month', -1)).toBe('2026-02-15')
    expect(shiftAnchor('2026-12-20', 'month', 1)).toBe('2027-01-20')
    expect(shiftAnchor('2026-12-28', 'week', 1)).toBe('2027-01-04')
  })

  it('sorts a day by start time, empty times last, then by name', () => {
    const day = eventsByDay([
      ev({ _id: '1', name: 'ב', startTime: '' }),
      ev({ _id: '2', name: 'ג', startTime: '20:00' }),
      ev({ _id: '3', name: 'א', startTime: '' }),
      ev({ _id: '4', name: 'ד', startTime: '09:30' })
    ]).get('2026-12-15')!
    expect(day.map((e) => e._id)).toEqual(['4', '2', '3', '1'])
  })

  it('lists a finished event but does not count it for a clash', () => {
    const events = [ev({ _id: '1', stage: 'finished' }), ev({ _id: '2', stage: 'inquiry' })]
    expect(eventsByDay(events).get('2026-12-15')?.length).toBe(2)
    expect(clashDays(events).size).toBe(0)
    expect(clashDays([...events, ev({ _id: '3', stage: 'quote_sent' })]).has('2026-12-15')).toBe(true)
  })

  it('drops a not_closed event', () => {
    const events = [ev({ stage: 'not_closed' })]
    expect(eventsByDay(events).size).toBe(0)
    expect(undatedCount([ev({ stage: 'not_closed', eventDate: '' })])).toBe(0)
  })

  it('counts an event without a date as undated', () => {
    expect(undatedCount([ev({ eventDate: '' }), ev({ eventDate: undefined }), ev({})])).toBe(2)
    expect(eventsByDay([ev({ eventDate: 'garbage' })]).size).toBe(0)
  })
})
