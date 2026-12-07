import type { StockArea } from '@schemas/entities/stock-area.schema'
import type { StockCount } from '@schemas/entities/stock-count.schema'
import { areaDueState, canSwitchArea, dueAreas, shelfOrder } from './stock-area.util'

const DAY = 24 * 3_600_000
const NOW = 100 * DAY

function area(id: string, productIds: string[], cadence?: 'weekly' | 'monthly'): StockArea {
  return {
    _id: id,
    schemaVersion: 2,
    businessId: 'b',
    createdBy: 'u',
    createdAt: 1,
    updatedAt: 1,
    name: id,
    productIds,
    ...(cadence && { cadence })
  }
}

function count(status: 'draft' | 'final', daysAgo: number, areaId?: string): StockCount {
  return {
    _id: `c${daysAgo}${areaId ?? ''}${status}`,
    schemaVersion: 2,
    businessId: 'b',
    createdBy: 'u',
    createdAt: 1,
    updatedAt: 1,
    countedAt: NOW - daysAgo * DAY,
    status,
    source: 'manual',
    lines: [],
    ...(areaId && { areaId })
  }
}

describe('stock-area.util (plan 863)', () => {
  describe('shelfOrder', () => {
    it('puts the products in the area order and drops unknown ids', () => {
      const products = [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }]
      expect(shelfOrder(area('x', ['c', 'gone', 'a']), products).map((p) => p._id)).toEqual(['c', 'a'])
    })
  })

  describe('canSwitchArea', () => {
    const areas = [area('a1', ['p1', 'p2']), area('a2', ['p1', 'p2', 'p3'])]
    it('allows every chip with nothing counted', () => {
      expect(canSwitchArea('a1', [], areas)).toBeTrue()
    })
    it('allows all, and a superset, but refuses an area that misses a counted product', () => {
      expect(canSwitchArea(null, ['p3'], areas)).toBeTrue()
      expect(canSwitchArea('a2', ['p1', 'p2'], areas)).toBeTrue()
      expect(canSwitchArea('a1', ['p3'], areas)).toBeFalse()
    })
  })

  describe('areaDueState', () => {
    it('weekly is due after 7 days and monthly after 30', () => {
      expect(areaDueState(area('a', [], 'weekly'), [count('final', 6, 'a')], NOW).state).toBe('ok')
      expect(areaDueState(area('a', [], 'weekly'), [count('final', 7, 'a')], NOW)).toEqual(
        jasmine.objectContaining({ state: 'due', days: 7 })
      )
      expect(areaDueState(area('a', [], 'monthly'), [count('final', 29, 'a')], NOW).state).toBe('ok')
      expect(areaDueState(area('a', [], 'monthly'), [count('final', 30, 'a')], NOW).state).toBe('due')
    })
    it('is never when nothing was counted and the area has a rhythm', () => {
      expect(areaDueState(area('a', [], 'weekly'), [], NOW)).toEqual(
        jasmine.objectContaining({ state: 'never', days: null })
      )
    })
    it('is never due without a rhythm', () => {
      expect(areaDueState(area('a', []), [], NOW).state).toBe('ok')
      expect(areaDueState(area('a', []), [count('final', 90, 'a')], NOW).state).toBe('ok')
    })
    it('a full count marks every area counted; an area count only its own', () => {
      const weekly = area('a', [], 'weekly')
      expect(areaDueState(weekly, [count('final', 1)], NOW).state).toBe('ok')
      expect(areaDueState(weekly, [count('final', 1, 'other')], NOW).state).toBe('never')
      expect(areaDueState(weekly, [count('final', 1, 'a')], NOW).state).toBe('ok')
    })
    it('never counts a draft', () => {
      expect(areaDueState(area('a', [], 'weekly'), [count('draft', 1, 'a')], NOW).state).toBe('never')
    })
    it('takes the newest cover', () => {
      expect(areaDueState(area('a', [], 'weekly'), [count('final', 20, 'a'), count('final', 2)], NOW).state).toBe('ok')
    })
  })

  describe('dueAreas', () => {
    it('lists only the areas that are due or never counted', () => {
      const list = dueAreas(
        [area('a', [], 'weekly'), area('b', [], 'weekly'), area('c', [])],
        [count('final', 10, 'a'), count('final', 1, 'b')],
        NOW
      )
      expect(list.map((d) => d.area._id)).toEqual(['a'])
    })
  })
})
