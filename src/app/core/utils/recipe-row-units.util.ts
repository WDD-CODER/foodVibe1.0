import { SYSTEM_UNITS, normalizeUnit, unitFamily } from '@schemas/units/to-base'

/** Plan 927: the pieces of a product a recipe row reads its units from. */
export type RowUnitProduct = {
  baseUnit?: string | null
  purchaseOptions?: { unitSymbol?: string | null }[] | null
}

/** The unit a freshly picked product starts in: its own base unit (never a pack). */
export function defaultRowUnit(product: RowUnitProduct): string {
  return product.baseUnit?.trim() || 'gram'
}

/**
 * The units a recipe row of a product offers: base unit, its mass/volume partner (gram↔kg, ml↔liter),
 * then the pack units. An English-only pack key with no Hebrew name is left out, unless it is a system unit,
 * the base unit or `keep` (the row's current unit).
 */
export function rowUnitsFor(product: RowUnitProduct, hasName: (key: string) => boolean, keep = ''): string[] {
  const base = defaultRowUnit(product)
  const units = new Set<string>([base])
  const family = unitFamily(base)
  const key = normalizeUnit(base)
  if (family === 'mass') units.add(key === 'kg' ? 'gram' : 'kg')
  else if (family === 'volume' && (key === 'ml' || key === 'liter')) units.add(key === 'ml' ? 'liter' : 'ml')
  const keepTrim = keep.trim()
  for (const o of product.purchaseOptions ?? []) {
    const u = o.unitSymbol?.trim()
    if (!u) continue
    const englishOnly = /^[A-Za-z0-9_]+$/.test(u)
    if (englishOnly && !hasName(u) && !(u in SYSTEM_UNITS) && u !== base && u !== keepTrim) continue
    units.add(u)
  }
  return Array.from(units)
}
