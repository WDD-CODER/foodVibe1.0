import type { DailyPrepLine } from '@schemas/entities'
import {
  cookLinkParams,
  dayOf,
  groupByStation,
  lineKey,
  makeOf,
  stationOrder,
  weekdayOf
} from './daily-prep-lines.util'

const line = (recipeId: string, station: string): DailyPrepLine => ({
  key: lineKey(recipeId, 'kg', station),
  recipeId,
  name: recipeId,
  station,
  unit: 'kg',
  par: 1,
  make: 1
})

describe('daily-prep-lines.util', () => {
  it('make is par minus on hand, rounded up to the batch, never below zero (the server table)', () => {
    const table: [number, number | undefined, number | undefined, number][] = [
      [5, undefined, undefined, 5],
      [5, 1, undefined, 4],
      [5, 1, 2, 4],
      [5, 1, 2.5, 5],
      [5, 0.5, 2, 6],
      [5, 6, 2, 0],
      [0, undefined, 2, 0],
      [1, 0.3333, undefined, 0.667]
    ]
    for (const [par, onHand, batch, make] of table) {
      expect(makeOf(par, onHand, batch))
        .withContext(`${par} ${onHand} ${batch}`)
        .toBe(make)
    }
    expect(makeOf(5, null, null)).toBe(5)
    expect(makeOf(5, 1, 0)).toBe(4)
  })

  it('the line key is recipe, unit and station', () => {
    expect(lineKey('r1', 'kg', 'hot')).toBe('r1|kg|hot')
    expect(lineKey('r1', 'unit', '')).toBe('r1|unit|')
    expect(lineKey('r'.repeat(200), 'kg', 'hot').length).toBe(160)
  })

  it('stations sort alphabetically with general last, and lines keep their order in a group', () => {
    const lines = [line('a', 'קר'), line('b', ''), line('c', 'אפייה'), line('d', 'קר')]
    expect(stationOrder(lines)).toEqual(['אפייה', 'קר', ''])
    const groups = groupByStation(lines)
    expect(groups.map((g) => g.station)).toEqual(['אפייה', 'קר', ''])
    expect(groups[1].lines.map((l) => l.recipeId)).toEqual(['a', 'd'])
    expect(groupByStation([])).toEqual([])
    expect(stationOrder([line('a', 'hot')])).toEqual(['hot'])
  })

  it('today and tomorrow are Israel days', () => {
    // 2026-12-05 23:30 UTC is already 2026-12-06 in Israel (UTC+2).
    const now = Date.UTC(2026, 11, 5, 23, 30)
    expect(dayOf('today', now)).toBe('2026-12-06')
    expect(dayOf('tomorrow', now)).toBe('2026-12-07')
    expect(dayOf('tomorrow', Date.UTC(2026, 11, 31, 12))).toBe('2027-01-01')
  })

  it('the recipe link carries the amount to make, and nothing when there is none', () => {
    expect(cookLinkParams({ make: 20, unit: 'dish' })).toEqual({ qty: 20, unit: 'dish' })
    expect(cookLinkParams({ make: 0, unit: 'dish' })).toEqual({})
  })

  it('the weekday of a day is 0 for Sunday', () => {
    expect(weekdayOf('2026-12-06')).toBe(0)
    expect(weekdayOf('2026-12-12')).toBe(6)
  })
})
