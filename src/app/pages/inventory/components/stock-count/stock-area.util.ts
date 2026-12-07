import type { StockArea } from '@schemas/entities/stock-area.schema'
import type { StockCount } from '@schemas/entities/stock-count.schema'

/** Plan 863: the area rules of the stock count — pure functions, no state. */
const DAY_MS = 24 * 3_600_000
const CADENCE_DAYS = { weekly: 7, monthly: 30 } as const

export type AreaDueState = 'never' | 'due' | 'ok'

export interface AreaDue {
  area: StockArea
  state: AreaDueState
  /** Whole days since the last count that covered the area; null when none exists. */
  days: number | null
}

/** The area's products in the area's order; ids with no product are dropped. */
export function shelfOrder<P extends { _id: string }>(
  area: Pick<StockArea, 'productIds'>,
  products: readonly P[]
): P[] {
  const byId = new Map(products.map((p) => [p._id, p]))
  const out: P[] = []
  for (const id of area.productIds) {
    const product = byId.get(id)
    if (product) out.push(product)
  }
  return out
}

/**
 * May the person choose `target` (an area id, or null for "all")? With nothing counted any chip works; otherwise
 * only "all" or an area that holds every counted product.
 */
export function canSwitchArea(
  target: string | null,
  countedProductIds: readonly string[],
  areas: readonly StockArea[]
): boolean {
  if (countedProductIds.length === 0 || target === null) return true
  const area = areas.find((a) => a._id === target)
  if (!area) return false
  const inside = new Set(area.productIds)
  return countedProductIds.every((id) => inside.has(id))
}

/** The due state of one area from the finished counts; drafts never count, a full count covers every area. */
export function areaDueState(area: StockArea, counts: readonly StockCount[], now: number): AreaDue {
  let last: number | null = null
  for (const c of counts) {
    if (c.status !== 'final') continue
    if (c.areaId && c.areaId !== area._id) continue
    if (last === null || c.countedAt > last) last = c.countedAt
  }
  const days = last === null ? null : Math.max(0, Math.floor((now - last) / DAY_MS))
  if (!area.cadence) return { area, state: 'ok', days }
  if (last === null) return { area, state: 'never', days }
  return { area, state: now - last >= CADENCE_DAYS[area.cadence] * DAY_MS ? 'due' : 'ok', days }
}

/** The areas that are due or never counted, in the order given. */
export function dueAreas(areas: readonly StockArea[], counts: readonly StockCount[], now: number): AreaDue[] {
  return areas.map((a) => areaDueState(a, counts, now)).filter((d) => d.state !== 'ok')
}
