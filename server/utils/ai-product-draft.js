'use strict'
/**
 * Plan 936: the code check on a product the model drafted from a text request. Money and stock must be the same every
 * time, so the unit of a counted pack, the minimum stock and the shelf life are decided here, not by the model. Pure.
 */

/** A Hebrew word on its own, with up to two joined prefix letters ("בבקבוק", "ובשקית"). */
const word = pattern => new RegExp(`(?<![א-ת])[ובלהמכש]{0,2}(?:${pattern})(?![א-ת])`)

const COUNTED_PACK = word('בקבוק|פחית|שקית|קופס[הת]|חביל[הת]|צנצנת|מארז|יחיד[הת]')
const NAMES_MIN_STOCK = word('מינימום|מלאי')
const NAMES_SHELF_LIFE = word('תוקף|יום|ימים|יומיים|חיי מדף|שבוע|שבועיים|שבועות|חודש|חודשיים|חודשים|שנה|שנתיים|שנים')
const MEASURED_UNITS = new Set(['gram', 'ml', 'kg', 'liter', 'tablespoon', 'teaspoon', 'cup', 'pinch'])

function cleanProductDraft(product, rawText) {
  const request = String(rawText ?? '')
  return {
    ...product,
    baseUnit: COUNTED_PACK.test(request) && MEASURED_UNITS.has(product.baseUnit) ? 'unit' : product.baseUnit,
    minStockLevel: NAMES_MIN_STOCK.test(request) ? product.minStockLevel : 0,
    expiryDaysDefault: NAMES_SHELF_LIFE.test(request) ? product.expiryDaysDefault : 0,
  }
}

module.exports = { cleanProductDraft }
