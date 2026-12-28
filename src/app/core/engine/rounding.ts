import { UNIT_ALIASES } from '../utils/recipe-cost.constants'

/**
 * Every decimal rounding goes through here (Number.EPSILON is too small: 93.745 * 100 is 9374.4999…).
 * A half goes away from 0, so a loss is rounded like a profit.
 */
function roundTo(n: number, decimals: number): number {
  const f = 10 ** decimals
  return (Math.sign(n) * Math.round(Number(Math.abs(n * f).toPrecision(15)))) / f
}

/** Portions of a dish are whole: float noise (1.1 * 1.1 * 100) is dropped first, then rounded up. */
export function roundPortions(x: number): number {
  return Math.ceil(roundTo(x, 6))
}

/** Drops float noise (110.00000000000001 -> 110) keeping real decimals (5.2 stays 5.2). */
export function cleanFloat(n: number, decimals = 6): number {
  return roundTo(n, decimals)
}

/** Money as a number with 2 decimals (Excel cells). */
export function roundMoney(n: number): number {
  return roundTo(n, 2)
}

/**
 * Display quantity: kg/liter up to 2 decimals, gram/ml whole, anything else rounded up.
 * More than 1000 gram becomes kg, more than 1000 ml becomes liter.
 * A small amount is never shown as 0: below 0.1 kg/liter an amount that 2 decimals would change is written in
 * gram/ml, and below 1 gram/ml it keeps 2 decimals (at least 0.01).
 * The server's copy is server/utils/order-text.js (pinned by server/test/order-text.test.js).
 */
export function formatQty(qty: number, unit: string): { qty: number; unit: string } {
  const trimmed = (unit ?? '').trim()
  let key = UNIT_ALIASES[trimmed] ?? trimmed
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
  if (key === 'kg' || key === 'liter') return { qty: roundTo(q, 2), unit: key }
  if (key === 'gram' || key === 'ml') {
    const small = q > 0 && q < 1
    return { qty: small ? Math.max(0.01, roundTo(q, 2)) : Math.round(roundTo(q, 6)), unit: key }
  }
  return { qty: Math.ceil(roundTo(q, 6)), unit: trimmed }
}

/**
 * Plan 942 — the cook view's exact amount: kg becomes whole grams, liter whole ml; any other unit is unchanged.
 * Less than half a gram keeps 2 decimals (at least 0.01), so it is never written as 0.
 */
export function cookAmount(qty: number, unit: string): { qty: number; unit: string } {
  const trimmed = (unit ?? '').trim()
  const key = UNIT_ALIASES[trimmed] ?? trimmed
  const small = key === 'kg' ? 'gram' : key === 'liter' ? 'ml' : null
  if (!small) return { qty, unit }
  const whole = Math.round(roundTo(qty * 1000, 6))
  return { qty: whole === 0 && qty > 0 ? Math.max(0.01, roundTo(qty * 1000, 2)) : whole, unit: small }
}

/** `₪1,234.50`; a loss is `-₪51.60`, and an amount that rounds to zero carries no minus. */
export function formatMoney(n: number): string {
  const amount = roundMoney(n)
  const digits = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${amount < 0 ? '-' : ''}₪${digits}`
}

/** A weight as text: whole grams below 1,000 g, kg (up to 2 decimals) from there. `translate` gives the Hebrew. */
export function formatWeight(grams: number, translate: (key: string) => string): string {
  const whole = Math.round(grams)
  const kg = whole >= 1000
  const amount = kg ? roundTo(whole / 1000, 2) : whole
  return translate(kg ? 'weight_kg_text' : 'weight_g_text').replace('{n}', String(amount))
}

export function formatPct1(n: number): string {
  return roundTo(n, 1).toFixed(1) + '%'
}

export function formatPctInt(n: number): string {
  return Math.round(n) + '%'
}

/** One decimal, a trailing ".0" dropped (days per week: 3.5, 4). */
export function formatDecimal1(n: number): string {
  return String(roundTo(n, 1))
}
