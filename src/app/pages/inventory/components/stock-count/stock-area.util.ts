import type { StockArea } from '@schemas/entities/stock-area.schema'
import type { StockCount } from '@schemas/entities/stock-count.schema'

/** Plan 863: the pure rules of storage areas on the stock count (shelf order, switching, when an area is due). */

const DAY_MS = 24 * 3_600_000
const CADENCE_DAYS = { weekly: 7, monthly: 30 } as const

/** What the due state reads from a count. */
export type CoveringCount = Pick<StockCount, 'status' | 'countedAt' | 'areaId'>

export interface AreaDue {
  state: 'never' | 'due' | 'ok'
  /** Whole days since the last count that covers the area; null when there is none. */
  days: number | null
}

export type DueArea = AreaDue & { area: StockArea }

/** The area's products in shelf order; an id with no product (deleted) is skipped. */
export function shelfOrder<T extends { _id: string }>(
  area: Pick<StockArea, 'productIds'>,
  products: readonly T[]
): T[] {
  const byId = new Map(products.map((p) => [p._id, p]))
  return [...new Set(area.productIds)].flatMap((id) => byId.get(id) ?? [])
}

/**
 * With nothing counted any chip may be chosen; otherwise only the whole kitchen (`null`) or an area that holds every
 * counted product.
 */
export function canSwitchArea(
  target: string | null,
  countedProductIds: readonly string[],
  areas: readonly Pick<StockArea, '_id' | 'productIds'>[]
): boolean {
  if (target === null || countedProductIds.length === 0) return true
  const area = areas.find((a) => a._id === target)
  if (!area) return false
  const held = new Set(area.productIds)
  return countedProductIds.every((id) => held.has(id))
}

/** A final count covers its own area; a final count with no area covers every area. Drafts never count. */
export function areaDueState(area: StockArea, counts: readonly CoveringCount[], now: number): AreaDue {
  let last: number | null = null
  for (const c of counts) {
    if (c.status !== 'final' || (c.areaId && c.areaId !== area._id)) continue
    if (last === null || c.countedAt > last) last = c.countedAt
  }
  const days = last === null ? null : Math.max(0, Math.floor((now - last) / DAY_MS))
  if (!area.cadence) return { state: 'ok', days }
  if (days === null) return { state: 'never', days }
  return { state: days >= CADENCE_DAYS[area.cadence] ? 'due' : 'ok', days }
}

/** The areas that are due or were never counted, in the given order. */
export function dueAreas(areas: readonly StockArea[], counts: readonly CoveringCount[], now: number): DueArea[] {
  return areas.map((area) => ({ area, ...areaDueState(area, counts, now) })).filter((d) => d.state !== 'ok')
}

/** Plan 892: `ids` with the id at `from` moved to `to`; a position outside the list changes nothing. */
export function moveProduct(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids]
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

/** Plan 892: `added` at the end, in its order, with no id twice. */
export function withProducts(ids: readonly string[], added: readonly string[]): string[] {
  return [...new Set([...ids, ...added])]
}

/** Plan 892: `ids` without `id`. */
export function withoutProduct(ids: readonly string[], id: string): string[] {
  return ids.filter((other) => other !== id)
}
