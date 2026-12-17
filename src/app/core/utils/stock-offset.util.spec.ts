import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { RawLine } from '../engine/event-plan.types'
import { applyStockOffset, nothingToOrder, STOCK_STALE_DAYS } from './stock-offset.util'
import type { SupplierOrderCard } from './supplier-orders.util'

const NOW = Date.UTC(2026, 11, 7)
const DAY = 86_400_000

function line(over: Partial<RawLine> = {}): RawLine {
  return {
    productId: 'p1',
    name: 'בצל',
    unit: 'kg',
    netQty: 10,
    buyQty: 10,
    supplierId: 's1',
    recipeSupplierId: 's1',
    movedFrom: null,
    lineCost: 50,
    dishIds: [],
    status: 'ok',
    ...over
  }
}

function card(lines: RawLine[]): SupplierOrderCard {
  return { supplierId: 's1', name: 'ירקן', phone: null, lines, total: 0, partial: false }
}

const row = (productId: string, baseQuantity: number, ageDays = 1): OnHandRow => ({
  productId,
  baseQuantity,
  countedAt: NOW - ageDays * DAY
})

describe('applyStockOffset (plan 854)', () => {
  it('leaves the rest to order when stock is smaller than the need', () => {
    const out = applyStockOffset([card([line()])], [row('p1', 4)], new Set(), NOW)
    expect(out.cards[0].lines[0].buyQty).toBe(6)
    expect(out.lines[0][0]).toEqual(jasmine.objectContaining({ needed: 10, inStock: 4, toOrder: 6, covered: false }))
  })

  it('leaves 0 and marks the line covered when stock is larger', () => {
    const out = applyStockOffset([card([line()])], [row('p1', 25)], new Set(), NOW)
    expect(out.cards[0].lines[0].buyQty).toBe(0)
    expect(out.lines[0][0]?.covered).toBeTrue()
    expect(out.lines[0][0]?.inStock).toBe(25)
  })

  it('shows the real stock on a covered line, not the need (plan 940)', () => {
    const rice = line({ productId: 'rice', name: 'אורז', netQty: 3.2, buyQty: 3.2 })
    const oil = line({ productId: 'oil', name: 'שמן', unit: 'l', netQty: 1.44, buyQty: 1.44 })
    const onion = line({ productId: 'onion', name: 'בצל', netQty: 2.8, buyQty: 2.8 })
    const potato = line({ productId: 'potato', name: 'תפוא', netQty: 10, buyQty: 10 })
    const out = applyStockOffset(
      [card([rice, oil, onion, potato])],
      [row('rice', 5), row('oil', 2), row('onion', 0.5), row('potato', 4)],
      new Set(),
      NOW
    )
    const r = out.lines[0]
    expect(r[0]).toEqual(jasmine.objectContaining({ inStock: 5, toOrder: 0, covered: true }))
    expect(r[1]).toEqual(jasmine.objectContaining({ inStock: 2, toOrder: 0, covered: true }))
    expect(r[2]).toEqual(jasmine.objectContaining({ inStock: 0.5, toOrder: 2.3, covered: false }))
    expect(r[3]).toEqual(jasmine.objectContaining({ inStock: 4, toOrder: 6, covered: false }))
  })

  it('gives a second line of the same product what was left (plan 940)', () => {
    const out = applyStockOffset([card([line({ buyQty: 6 }), line({ buyQty: 6 })])], [row('p1', 8)], new Set(), NOW)
    expect(out.lines[0][0]).toEqual(jasmine.objectContaining({ inStock: 8, toOrder: 0 }))
    expect(out.lines[0][1]).toEqual(jasmine.objectContaining({ inStock: 2, toOrder: 4 }))
  })

  it('leaves a line with no count row untouched', () => {
    const input = card([line()])
    const out = applyStockOffset([input], [row('other', 5)], new Set(), NOW)
    expect(out.cards[0].lines[0]).toBe(input.lines[0])
    expect(out.lines[0][0]).toBeNull()
  })

  it('leaves a non-ok line and a line without product untouched', () => {
    const lines = [line({ status: 'no_conversion' }), line({ productId: null })]
    const out = applyStockOffset([card(lines)], [row('p1', 4)], new Set(), NOW)
    expect(out.cards[0].lines[0].buyQty).toBe(10)
    expect(out.cards[0].lines[1].buyQty).toBe(10)
    expect(out.lines[0]).toEqual([null, null])
  })

  it('keeps the full amount of an ignored product and spends nothing', () => {
    const out = applyStockOffset([card([line(), line()])], [row('p1', 4)], new Set(['p1']), NOW)
    expect(out.cards[0].lines.map((l) => l.buyQty)).toEqual([10, 10])
    expect(out.lines[0][0]?.ignored).toBeTrue()
  })

  it('uses the stock once for the same product on two lines, in list order', () => {
    const out = applyStockOffset([card([line({ buyQty: 3 }), line({ buyQty: 5 })])], [row('p1', 4)], new Set(), NOW)
    expect(out.cards[0].lines.map((l) => l.buyQty)).toEqual([0, 4])
    expect(out.products.get('p1')?.toOrder).toBe(4)
  })

  it('scales the cost and the purchase count with the reduced amount', () => {
    const l = line({ purchase: { unit: 'box', count: 5 } })
    const out = applyStockOffset([card([l])], [row('p1', 4)], new Set(), NOW)
    const adjusted = out.cards[0].lines[0]
    expect(adjusted.lineCost).toBeCloseTo(30)
    expect(adjusted.purchase?.count).toBeCloseTo(3)
    expect(out.cards[0].total).toBeCloseTo(30)
  })

  it('keeps an unknown cost null and re-rounds whole packs on the reduced amount', () => {
    const noCost = applyStockOffset([card([line({ lineCost: null })])], [row('p1', 4)], new Set(), NOW)
    expect(noCost.cards[0].lines[0].lineCost).toBeNull()
    expect(noCost.cards[0].partial).toBeTrue()
    const packed = line({
      lineCost: 40,
      pack: { count: 4, size: 2.5, unit: 'ארגז' },
      purchase: { unit: 'ארגז', count: 4 }
    })
    const out = applyStockOffset([card([packed])], [row('p1', 4)], new Set(), NOW)
    expect(out.cards[0].lines[0].pack?.count).toBe(3)
    expect(out.cards[0].lines[0].lineCost).toBe(30)
  })

  it('flags a count older than 7 days only', () => {
    expect(STOCK_STALE_DAYS).toBe(7)
    const seven = applyStockOffset([card([line()])], [row('p1', 4, 7)], new Set(), NOW)
    const eight = applyStockOffset([card([line()])], [row('p1', 4, 8)], new Set(), NOW)
    expect(seven.lines[0][0]?.stale).toBeFalse()
    expect(eight.lines[0][0]?.stale).toBeTrue()
    expect(eight.lines[0][0]?.ageDays).toBe(8)
    expect(eight.cards[0].lines[0].buyQty).toBe(6)
  })

  it('reports a card with every line covered as having nothing to order', () => {
    const out = applyStockOffset(
      [card([line(), line({ productId: 'p2' })])],
      [row('p1', 20), row('p2', 20)],
      new Set(),
      NOW
    )
    expect(nothingToOrder(out.cards[0])).toBeTrue()
    const half = applyStockOffset([card([line(), line({ productId: 'p2' })])], [row('p1', 20)], new Set(), NOW)
    expect(nothingToOrder(half.cards[0])).toBeFalse()
  })
})
