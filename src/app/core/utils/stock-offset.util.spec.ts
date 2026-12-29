import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { EventStage } from '@models/menu-event.model'
import type { RawLine } from '../engine/event-plan.types'
import { applyStockOffset, nothingToOrder, STOCK_STALE_DAYS, stockTakenByOthers } from './stock-offset.util'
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

  it('stock that covers the need to the gram leaves nothing to order, not 0.000001 kg in a whole box', () => {
    const need = 7.213461538461538
    const box = { count: 2, size: 5.5, unit: 'ארגז' }
    const pair = [line({ buyQty: 1.0384615384615385 }), line({ buyQty: need, pack: box })]
    const out = applyStockOffset([card(pair)], [row('p1', 8.2519230769230765)], new Set(), NOW)
    expect(out.cards[0].lines.map((l) => l.buyQty)).toEqual([0, 0])
    expect(out.lines[0][1]?.covered).toBeTrue()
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

describe('stockTakenByOthers: the shelf is shared out by event date', () => {
  const at = (iso: string): number => new Date(iso).getTime()
  const COUNT = at('2030-01-01T08:00:00Z')
  const shelf = (qty: number, countedAt = COUNT): OnHandRow[] => [
    { productId: 'p1', baseQuantity: qty, countedAt },
    { productId: 'other', baseQuantity: 3, countedAt }
  ]
  type Ev = { _id: string; name: string; eventDate?: string; stage?: EventStage; need: number }
  const ev = (_id: string, eventDate: string | undefined, need: number, stage: EventStage = 'deposit_paid'): Ev => ({
    _id,
    name: _id.toUpperCase(),
    eventDate,
    need,
    stage
  })
  const taken = (onHand: OnHandRow[], mine: Ev[], all: Ev[]) =>
    stockTakenByOthers(onHand, mine, all, (e) => ({ rawLines: [line({ buyQty: e.need })] }))
  const order = (onHand: OnHandRow[], mine: Ev, all: Ev[]): number =>
    applyStockOffset([card([line({ buyQty: mine.need })])], onHand, new Set(), COUNT, taken(onHand, [mine], all))
      .cards[0].lines[0].buyQty

  it('10 kg on the shelf and two events of 10 kg: the first orders 0, the second 10', () => {
    const a = ev('a', '2030-01-05', 10)
    const b = ev('b', '2030-01-06', 10)
    expect(order(shelf(10), a, [a, b])).toBe(0)
    expect(order(shelf(10), b, [a, b])).toBe(10)
    expect(taken(shelf(10), [b], [a, b]).get('p1')).toEqual({ qty: 10, events: ['A'] })
  })

  it('a third event gets only what the first two left', () => {
    const all = [ev('a', '2030-01-05', 4), ev('b', '2030-01-06', 3), ev('c', '2030-01-07', 5)]
    expect(order(shelf(10), all[2], all)).toBe(2)
    expect(all.reduce((sum, e) => sum + order(shelf(10), e, all), 0)).toBe(2)
  })

  it('a lost event and an event before the last count take nothing; a finished one after the count does', () => {
    const me = ev('m', '2030-01-10', 10)
    expect(order(shelf(10), me, [ev('lost', '2030-01-05', 10, 'not_closed'), me])).toBe(0)
    expect(order(shelf(10), me, [ev('old', '2029-12-30', 10), me])).toBe(0)
    expect(order(shelf(10), me, [ev('done', '2030-01-05', 10, 'finished'), me])).toBe(10)
  })

  it('an event with no date comes last; on one date the older record is first', () => {
    const dated = ev('z', '2030-01-05', 10)
    const undated = ev('a', undefined, 10)
    expect(order(shelf(10), dated, [undated, dated])).toBe(0)
    expect(order(shelf(10), undated, [undated, dated])).toBe(10)
    const twin = ev('y', '2030-01-05', 10)
    expect([order(shelf(10), twin, [dated, twin]), order(shelf(10), dated, [dated, twin])]).toEqual([0, 10])
  })

  it('a unit of events keeps its own shares around an outside event', () => {
    const [a, x, b] = [ev('a', '2030-01-05', 6), ev('x', '2030-01-06', 3), ev('b', '2030-01-07', 6)]
    // 10 on the shelf: a takes 6, x 3, b is left with 1
    expect(taken(shelf(10), [a, b], [a, x, b]).get('p1')).toEqual({ qty: 3, events: ['X'] })
  })

  it('a count between two events of a unit: the shelf is used once', () => {
    const count = shelf(10, at('2029-12-20T10:00:00Z'))
    const [m1, m2] = [ev('m1', '2029-12-18', 6), ev('m2', '2029-12-25', 6)]
    const out = ev('out', '2029-12-22', 6, 'deposit_paid')
    const later = ev('later', '2029-12-28', 6)
    const used = (mine: Ev[], all: Ev[]): number => {
      const need = mine.reduce((sum, e) => sum + e.need, 0)
      const offset = applyStockOffset(
        [card([line({ buyQty: need })])],
        count,
        new Set(),
        COUNT,
        taken(count, mine, all)
      )
      return need - offset.cards[0].lines[0].buyQty
    }
    expect(used([m1, m2], [m1, out, m2])).toBe(4)
    expect(used([out], [m1, out, m2])).toBe(6)
    // with nobody in between, only the event after the count uses the shelf: 6 for the unit, 4 for the next one
    expect(used([m1, m2], [m1, m2, later])).toBe(6)
    expect(used([later], [m1, m2, later])).toBe(4)
  })

  it('only an event the client approved holds stock, whatever its date', () => {
    const me = ev('m', '2030-01-10', 10)
    const qty = (stage: EventStage | undefined): number =>
      taken(shelf(10), [me], [{ ...ev('x', '2030-01-05', 10), stage }, me]).get('p1')?.qty ?? 0
    for (const stage of [undefined, 'inquiry', 'quote_sent', 'not_closed'] as const) expect(qty(stage)).toBe(0)
    for (const stage of ['deposit_paid', 'ordering', 'execution', 'post_production', 'finished'] as const) {
      expect(qty(stage)).toBe(10)
    }
  })

  it('a menu made to try is offered only what the approved events leave, also a later one', () => {
    const draft = ev('draft', '2030-01-05', 10, 'inquiry')
    const sold = ev('sold', '2030-01-08', 8)
    expect(order(shelf(10), draft, [draft, sold])).toBe(8)
    expect(order(shelf(10), sold, [draft, sold])).toBe(0)
  })

  it('reads no plan without a count', () => {
    const planOf = jasmine.createSpy('planOf')
    stockTakenByOthers([], [ev('b', '2030-01-06', 1)], [ev('a', '2030-01-05', 1)], planOf)
    expect(planOf).not.toHaveBeenCalled()
  })

  it('a line put back to its full amount shows no taken stock', () => {
    const map = new Map([['p1', { qty: 4, events: ['A'] }]])
    const out = applyStockOffset([card([line()])], shelf(10), new Set(['p1']), COUNT, map)
    expect(out.lines[0][0]?.taken).toBeUndefined()
    expect(applyStockOffset([card([line()])], shelf(10), new Set(), COUNT, map).lines[0][0]?.inStock).toBe(6)
  })
})
