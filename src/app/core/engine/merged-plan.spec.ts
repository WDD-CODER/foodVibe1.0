import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import type { EventPlan, PrepLine, RawLine } from './event-plan.types'
import { changedSinceSent, lineKey, mergePrep, mergePurchases, snapshotLines, type MergedEntry } from './merged-plan'

const SUPPLIERS = new Map<string, Supplier>([
  ['s1', { _id: 's1', nameHebrew: 'ירקות', phone: '0501234567' } as Supplier],
  ['s2', { _id: 's2', nameHebrew: 'שוק', phone: '' } as Supplier]
])
const PRODUCTS = new Map<string, Product>()

function raw(partial: Partial<RawLine>): RawLine {
  return {
    productId: 'p1',
    name: 'עגבניה',
    unit: 'kg',
    netQty: 5,
    buyQty: 5,
    supplierId: 's1',
    recipeSupplierId: 's1',
    movedFrom: null,
    lineCost: null,
    dishIds: [],
    status: 'ok',
    ...partial
  }
}

function prep(partial: Partial<PrepLine>): PrepLine {
  return {
    prepId: 'r1',
    name: 'רוטב',
    qty: 2,
    unit: 'kg',
    dishId: 'd1',
    station: '',
    category: '',
    source: 'prep',
    ...partial
  }
}

function plan(rawLines: RawLine[], prepLines: PrepLine[] = []): EventPlan {
  return { rawLines, prepLines, dishCosts: [], eventFoodCost: 0, partial: false, missing: [], errors: [] }
}

function entry(id: string, p: EventPlan): MergedEntry {
  return { eventId: id, eventName: `אירוע ${id}`, plan: p }
}

const merge = (entries: MergedEntry[]) => mergePurchases(entries, PRODUCTS, SUPPLIERS)

describe('mergePurchases', () => {
  it('takes the counted stock off the merged line once and scales each share (plan 854)', () => {
    const entries = [entry('a', plan([raw({})])), entry('b', plan([raw({})]))]
    const { cards } = mergePurchases(entries, PRODUCTS, SUPPLIERS, (k) => k, {
      onHand: [{ productId: 'p1', baseQuantity: 4, countedAt: 1000 }],
      now: 1000
    })
    expect(cards[0].lines[0].buyQty).toBe(6)
    expect(cards[0].lines[0].perEvent.map((s) => s.qty)).toEqual([3, 3])
  })

  it('adds one product of two events and keeps each share', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({})]))])
    expect(cards.length).toBe(1)
    expect(cards[0].lines.length).toBe(1)
    expect(cards[0].lines[0].buyQty).toBe(10)
    expect(cards[0].lines[0].perEvent.map((s) => [s.eventId, s.qty])).toEqual([
      ['a', 5],
      ['b', 5]
    ])
  })

  it('makes two cards when two events chose different suppliers for one product', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({ supplierId: 's2' })]))])
    expect(cards.map((c) => c.key).sort()).toEqual(['s1', 's2'])
    expect(cards.every((c) => c.lines[0].buyQty === 5)).toBe(true)
  })

  it('keeps a line that only one event has', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({ productId: 'p2', name: 'בצל' })]))])
    const onion = cards[0].lines.find((l) => l.productId === 'p2')
    expect(onion?.perEvent.map((s) => s.eventId)).toEqual(['b'])
  })

  it('lists a review line of two events once with both events', () => {
    const line = raw({ productId: null, status: 'unlinked', supplierId: null })
    const { cards, review } = merge([entry('a', plan([line])), entry('b', plan([line]))])
    expect(cards).toEqual([])
    expect(review.length).toBe(1)
    expect(review[0].events.map((e) => e.eventId)).toEqual(['a', 'b'])
  })

  it('keeps kg and unit apart', () => {
    const { cards } = merge([entry('a', plan([raw({}), raw({ unit: 'unit' })]))])
    expect(cards[0].lines.length).toBe(2)
  })

  it('adds float noise cleanly and sums the purchase count', () => {
    const a = raw({ buyQty: 0.1, purchase: { unit: 'box', count: 1 } })
    const b = raw({ buyQty: 0.2, purchase: { unit: 'box', count: 2 } })
    const { cards } = merge([entry('a', plan([a])), entry('b', plan([b]))])
    expect(cards[0].lines[0].buyQty).toBe(0.3)
    expect(cards[0].lines[0].purchase?.count).toBe(3)
  })

  it('returns nothing for no entries', () => {
    expect(merge([])).toEqual({ cards: [], review: [] })
  })

  it('puts a line with no supplier on the last card', () => {
    const { cards } = merge([entry('a', plan([raw({}), raw({ productId: 'p3', name: 'א', supplierId: null })]))])
    expect(cards[cards.length - 1].key).toBe('none')
  })
})

describe('mergePrep', () => {
  it('sums each event’s own amount, whatever its coefficient', () => {
    const rows = mergePrep([entry('a', plan([], [prep({ qty: 2 })])), entry('b', plan([], [prep({ qty: 3.5 })]))])
    expect(rows.length).toBe(1)
    expect(rows[0].qty).toBe(5.5)
    expect(rows[0].perEvent.map((s) => s.qty)).toEqual([2, 3.5])
  })

  it('merges a mise prep by its id, and keeps units apart', () => {
    const rows = mergePrep([
      entry('a', plan([], [prep({ prepId: 'mise:חיתוך', source: 'mise', station: 'קר' }), prep({ unit: 'unit' })])),
      entry('b', plan([], [prep({ prepId: 'mise:חיתוך', source: 'mise', station: '' })]))
    ])
    expect(rows.length).toBe(2)
    expect(rows.find((r) => r.prepId === 'mise:חיתוך')?.station).toBe('קר')
  })

  it('adds float noise cleanly and handles no entries', () => {
    const rows = mergePrep([entry('a', plan([], [prep({ qty: 0.1 })])), entry('b', plan([], [prep({ qty: 0.2 })]))])
    expect(rows[0].qty).toBe(0.3)
    expect(mergePrep([])).toEqual([])
  })
})

describe('changedSinceSent', () => {
  const card = { lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 10 }] }
  const sent = { at: 1, name: 'ירקות', lines: snapshotLines(card) }

  it('is unchanged when never sent', () => {
    expect(changedSinceSent(card, undefined)).toEqual({ changed: false, diffs: [] })
  })

  it('is unchanged when the same', () => {
    expect(changedSinceSent(card, sent).changed).toBe(false)
  })

  it('marks a quantity change of 0.5 but not of 0.005', () => {
    const big = changedSinceSent({ lines: [{ ...card.lines[0], buyQty: 10.5 }] }, sent)
    expect(big.diffs).toEqual([{ key: 'p1', name: 'עגבניה', unit: 'kg', sent: 10, now: 10.5 }])
    expect(changedSinceSent({ lines: [{ ...card.lines[0], buyQty: 10.005 }] }, sent).changed).toBe(false)
  })

  it('marks a line added and a line removed', () => {
    const added = changedSinceSent(
      { lines: [...card.lines, { productId: 'p2', name: 'בצל', unit: 'kg', buyQty: 1 }] },
      sent
    )
    expect(added.diffs).toEqual([{ key: 'p2', name: 'בצל', unit: 'kg', sent: null, now: 1 }])
    const removed = changedSinceSent({ lines: [] }, sent)
    expect(removed.diffs).toEqual([{ key: 'p1', name: 'עגבניה', unit: 'kg', sent: 10, now: null }])
  })

  it('names a line with no product by name and unit', () => {
    expect(lineKey({ productId: null, name: 'x', unit: 'kg' })).toBe('x|kg')
  })
})
