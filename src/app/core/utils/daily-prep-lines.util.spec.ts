import type { DailyPrepLine } from '@schemas/entities'
import {
  dailyLineKey,
  dailyMake,
  groupByStation,
  israelToday,
  israelTomorrow,
  orderedStations,
  weekdayOfDay
} from './daily-prep-lines.util'

const line = (key: string, station: string): DailyPrepLine =>
  ({ key, recipeId: key, name: key, station, unit: 'kg', par: 1, make: 1 }) as DailyPrepLine

describe('daily-prep-lines.util', () => {
  describe('dailyMake (par − on hand, rounded up to the batch)', () => {
    const table: [number, number | undefined, number | undefined, number][] = [
      [5, undefined, undefined, 5],
      [5, 2, undefined, 3],
      [5, 6, undefined, 0],
      [0, undefined, 2, 0],
      [5, undefined, 2, 6],
      [5, 1, 2, 4],
      [5, 3, 2, 2],
      [5, 5, 2, 0],
      [1.1, undefined, 0.5, 1.5],
      [0.3, 0.1, undefined, 0.2]
    ]
    for (const [par, hand, batch, make] of table) {
      it(`par ${par}, on hand ${hand}, batch ${batch} → ${make}`, () => {
        expect(dailyMake(par, hand, batch)).toBe(make)
      })
    }
  })

  it('dailyLineKey joins recipe, unit and station and cuts at 160 characters', () => {
    expect(dailyLineKey('r1', 'kg', 'hot')).toBe('r1|kg|hot')
    expect(dailyLineKey('r1', 'kg', '')).toBe('r1|kg|')
    expect(dailyLineKey('r'.repeat(200), 'kg', 'hot').length).toBe(160)
  })

  it('the Israel today and tomorrow are consecutive real days', () => {
    expect(israelToday(Date.UTC(2026, 11, 31, 10))).toBe('2026-12-31')
    expect(israelTomorrow(Date.UTC(2026, 11, 31, 10))).toBe('2027-01-01')
    // 23:30 UTC is already the next day in Israel
    expect(israelToday(Date.UTC(2026, 11, 30, 23, 30))).toBe('2026-12-31')
  })

  it('weekdayOfDay counts Sunday as 0', () => {
    expect(weekdayOfDay('2026-12-06')).toBe(0)
    expect(weekdayOfDay('2026-12-11')).toBe(5)
    expect(weekdayOfDay('2026-12-12')).toBe(6)
  })

  it('stations are alphabetical with general last, and grouping keeps the line order', () => {
    const lines = [line('a', ''), line('b', 'grill'), line('c', 'cold'), line('d', 'grill')]
    expect(orderedStations(lines)).toEqual(['cold', 'grill', ''])
    const groups = groupByStation(lines)
    expect(groups.map((g) => g.station)).toEqual(['cold', 'grill', ''])
    expect(groups[1].lines.map((l) => l.key)).toEqual(['b', 'd'])
    expect(groupByStation([])).toEqual([])
  })
})
