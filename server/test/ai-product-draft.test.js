'use strict'
/** Plan 936 - the code check on a product drafted from a text request. */

const { cleanProductDraft } = require('../utils/ai-product-draft')
const { PRODUCT_GENERATE_SYSTEM_PROMPT } = require('../routes/ai')

const model = (over = {}) => ({
  nameHebrew: 'מוצר', baseUnit: 'liter', categories: [], allergens: [], yieldFactor: 1,
  minStockLevel: 10, expiryDaysDefault: 365, ...over,
})

describe('cleanProductDraft', () => {
  it('counts a bottle in units and drops the numbers nobody asked for', () => {
    expect(cleanProductDraft(model(), 'מים מינרליים בקבוק 1.5 ליטר'))
      .toEqual(model({ baseUnit: 'unit', minStockLevel: 0, expiryDaysDefault: 0 }))
  })

  it('keeps the measured unit when no counted pack is named', () => {
    expect(cleanProductDraft(model(), 'חלב 1 ליטר').baseUnit).toBe('liter')
  })

  it('knows the construct form of a pack word', () => {
    expect(cleanProductDraft(model({ baseUnit: 'kg' }), 'חבילת קמח 1 ק"ג').baseUnit).toBe('unit')
  })

  it('keeps the minimum stock and shelf life the request names', () => {
    const out = cleanProductDraft(model({ baseUnit: 'kg', minStockLevel: 6, expiryDaysDefault: 180 }),
      'קמח, מלאי מינימום 6, תוקף 180 יום')
    expect(out).toEqual(model({ baseUnit: 'kg', minStockLevel: 6, expiryDaysDefault: 180 }))
  })
})

describe('product prompt', () => {
  it('asks for a fitting category when none of the existing ones fits', () => {
    expect(PRODUCT_GENERATE_SYSTEM_PROMPT).toContain('When no existing category fits the product')
  })
})
