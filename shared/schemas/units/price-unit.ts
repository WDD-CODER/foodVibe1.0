/**
 * Plan 843 — a price printed per one unit, expressed per the product's base unit. Shared by the browser and the server.
 * Same unit: unchanged. gram <-> kg and ml <-> liter convert. Any other pair (e.g. "unit" against kg) returns null.
 */
const FAMILY: Record<string, { family: string; factor: number }> = {
  gram: { family: 'mass', factor: 1 },
  kg: { family: 'mass', factor: 1000 },
  ml: { family: 'volume', factor: 1 },
  liter: { family: 'volume', factor: 1000 }
}

const ALIASES: Record<string, string> = { gr: 'gram', grams: 'gram', g: 'gram', 'ק"ג': 'kg', l: 'liter' }

const norm = (unit: string): string => ALIASES[unit] ?? unit

export function priceInProductUnit(price: number, fromUnit: string, toUnit: string): number | null {
  const from = norm(fromUnit)
  const to = norm(toUnit)
  if (from === to) return price
  const a = FAMILY[from]
  const b = FAMILY[to]
  if (!a || !b || a.family !== b.family) return null
  // A price per `from` unit becomes a price per `to` unit: one `to` holds b.factor / a.factor of `from`.
  return Math.round(((price * b.factor) / a.factor) * 1e6) / 1e6
}
