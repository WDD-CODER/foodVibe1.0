'use strict'
/** Plan 894: the server's order quantity text, pinned against the client's `formatQty` with one table of cases. */
const { orderQtyText } = require('../utils/order-text')
const { UNIT_ALIASES } = require('../generated/schemas/units/to-base')

vi.mock('../../src/app/core/utils/recipe-cost.constants', async () => {
  const toBase = await import('../generated/schemas/units/to-base.js')
  return { UNIT_ALIASES: (toBase.default ?? toBase).UNIT_ALIASES }
})

const HEBREW = { kg: 'ק״ג', gram: 'גרם', liter: 'ליטר', ml: 'מ״ל' }

// [qty, unit, text]
const CASES = [
  [0.3666666666666667, 'kg', '0.37 ק״ג'],
  [1500, 'gram', '1.5 ק״ג'],
  [1000, 'gram', '1000 גרם'],
  [12.4, 'gr', '12 גרם'],
  [1.005, 'liter', '1.01 ליטר'],
  [2345, 'ml', '2.35 ליטר'],
  [250.6, 'ml', '251 מ״ל'],
  [0.004, 'kg', '4 גרם'],
  [0.0025, 'liter', '3 מ״ל'],
  [0.0004, 'kg', '0.4 גרם'],
  [0.3, 'gram', '0.3 גרם'],
  [0.05, 'kg', '0.05 ק״ג'],
  [0, 'kg', '0 ק״ג'],
  [2.2, 'box', '3 box'],
  [3.0000000001, 'unit', '3 unit'],
  [4, 'ק"ג', '4 ק״ג'],
]

describe('orderQtyText', () => {
  it.each(CASES)('writes %s %s as «%s»', (qty, unit, text) => {
    expect(orderQtyText(qty, unit)).toBe(text)
  })

  it("gives the client's formatQty result for every case", async () => {
    const { formatQty } = await import('../../src/app/core/engine/rounding.ts')
    for (const [qty, unit] of CASES) {
      const client = formatQty(qty, unit)
      expect(orderQtyText(qty, unit)).toBe(`${client.qty} ${HEBREW[client.unit] ?? client.unit}`)
    }
    expect(UNIT_ALIASES.gr).toBe('gram')
  })
})
