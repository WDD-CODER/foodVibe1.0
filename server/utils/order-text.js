'use strict'
/**
 * Plan 894: the quantity of an order line as it is written into a supplier text. The same rule as `formatQty` in
 * src/app/core/engine/rounding.ts, which Node cannot import; server/test/order-text.test.js pins the two together.
 * kg and liter up to 2 decimals, gram and ml whole, over 1000 gram becomes kg and over 1000 ml becomes liter,
 * anything else rounded up. A small amount is never written as 0: below 0.1 kg/liter an amount that 2 decimals would
 * change is written in gram/ml, and below 1 gram/ml it keeps 2 decimals (at least 0.01).
 */
const { UNIT_ALIASES } = require('../generated/schemas/units/to-base')

const HEBREW_UNITS = { kg: 'ק״ג', gram: 'גרם', liter: 'ליטר', ml: 'מ״ל' }

/** Float noise is dropped before rounding: 93.745 * 100 is 9374.4999… */
function roundTo(n, decimals) {
  const f = 10 ** decimals
  return Math.round(Number((n * f).toPrecision(15))) / f
}

/** «0.37 ק״ג»; a unit with no Hebrew name is written as stored. */
function orderQtyText(qty, unit) {
  const stored = String(unit ?? '').trim()
  let key = UNIT_ALIASES[stored] ?? stored
  let q = qty
  if (key === 'gram' && q > 1000) {
    q = q / 1000
    key = 'kg'
  } else if (key === 'ml' && q > 1000) {
    q = q / 1000
    key = 'liter'
  } else if ((key === 'kg' || key === 'liter') && q > 0 && q < 0.1 && roundTo(q, 2) !== roundTo(q, 6)) {
    q = q * 1000
    key = key === 'kg' ? 'gram' : 'ml'
  }
  if (key === 'kg' || key === 'liter') return `${roundTo(q, 2)} ${HEBREW_UNITS[key]}`
  if (key === 'gram' || key === 'ml') {
    const small = q > 0 && q < 1
    return `${small ? Math.max(0.01, roundTo(q, 2)) : Math.round(roundTo(q, 6))} ${HEBREW_UNITS[key]}`
  }
  return `${Math.ceil(roundTo(q, 6))} ${stored}`
}

module.exports = { orderQtyText }
