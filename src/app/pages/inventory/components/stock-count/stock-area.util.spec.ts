import type { StockArea } from '@schemas/entities/stock-area.schema'
import {
  areaDueState,
  canSwitchArea,
  dueAreas,
  moveProduct,
  shelfOrder,
  withoutProduct,
  withProducts,
  type CoveringCount
} from './stock-area.util'

const NOW = new Date(2026, 11, 8, 12).getTime()
const DAY = 24 * 3_600_000
const area = (id: string, productIds: string[] = [], cadence?: StockArea['cadence']): StockArea =>
  ({ _id: id, name: id, productIds, ...(cadence && { cadence }) }) as unknown as StockArea
const count = (daysAgo: number, areaId?: string, status: CoveringCount['status'] = 'final'): CoveringCount => ({
  status,
  countedAt: NOW - daysAgo * DAY,
  ...(areaId && { areaId })
})

describe('stock area rules (plan 863)', () => {
  it('shelf order puts the products in the area order and drops unknown ids', () => {
    const products = [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }]
    expect(shelfOrder(area('x', ['c', 'ghost', 'a']), products).map((p) => p._id)).toEqual(['c', 'a'])
  })

  it('refuses a switch while counted lines sit outside the area; allows "all" and a superset', () => {
    const areas = [area('small', ['a']), area('big', ['a', 'b', 'c']), area('other', ['c'])]
    expect(canSwitchArea('other', ['a', 'b'], areas)).toBeFalse()
    expect(canSwitchArea('small', ['a', 'b'], areas)).toBeFalse()
    expect(canSwitchArea('big', ['a', 'b'], areas)).toBeTrue()
    expect(canSwitchArea(null, ['a', 'b'], areas)).toBeTrue()
    expect(canSwitchArea('other', [], areas)).toBeTrue()
  })

  it('a weekly area is due after 7 days and a monthly one after 30', () => {
    const weekly = area('w', [], 'weekly')
    const monthly = area('m', [], 'monthly')
    expect(areaDueState(weekly, [count(6, 'w')], NOW)).toEqual({ state: 'ok', days: 6 })
    expect(areaDueState(weekly, [count(7, 'w')], NOW)).toEqual({ state: 'due', days: 7 })
    expect(areaDueState(monthly, [count(29, 'm')], NOW).state).toBe('ok')
    expect(areaDueState(monthly, [count(30, 'm')], NOW).state).toBe('due')
  })

  it('an area never counted is "never"; an area with no rhythm is never due', () => {
    expect(areaDueState(area('w', [], 'weekly'), [], NOW)).toEqual({ state: 'never', days: null })
    expect(areaDueState(area('n'), [], NOW).state).toBe('ok')
    expect(areaDueState(area('n'), [count(400, 'n')], NOW).state).toBe('ok')
  })

  it('a final count with no area covers every area; an area count covers only its own; drafts never count', () => {
    const areas = [area('a', [], 'weekly'), area('b', [], 'weekly')]
    expect(dueAreas(areas, [count(1)], NOW)).toEqual([])
    expect(dueAreas(areas, [count(1, 'a')], NOW).map((d) => d.area._id)).toEqual(['b'])
    expect(dueAreas(areas, [count(1, undefined, 'draft')], NOW).map((d) => d.state)).toEqual(['never', 'never'])
  })
})

describe('stock area product list helpers (plan 892)', () => {
  it('moveProduct moves one id and keeps every id once; an outside position changes nothing', () => {
    expect(moveProduct(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveProduct(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveProduct(['a', 'b'], 0, 2)).toEqual(['a', 'b'])
    expect(moveProduct(['a', 'b'], -1, 0)).toEqual(['a', 'b'])
  })

  it('withProducts appends in order without duplicates', () => {
    expect(withProducts(['a', 'b'], ['d', 'a', 'c', 'd'])).toEqual(['a', 'b', 'd', 'c'])
  })

  it('withoutProduct removes one id', () => {
    expect(withoutProduct(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})
