import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { MenuEvent } from '@models/menu-event.model'
import type { EventPlan, RawLine } from '../engine/event-plan.types'
import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import { CLOSED_FROM_INDEX, EVENT_STAGES } from '@schemas/entities'
import { cleanFloat } from '../engine/rounding'
import { packCount, partsOf, settleAutoSuppliers } from '../engine/supplier-choice'
import { buildSupplierOrders, priceAtSupplier, supplierCardOrder, type SupplierOrderCard } from './supplier-orders.util'

/** Plan 854: a count older than this many days is flagged as possibly out of date (it is still applied). */
export const STOCK_STALE_DAYS = 7

const DAY_MS = 86_400_000

/** What the offset did to one line (or, in the product map, to one product over all its lines). */
export interface StockOffsetResult {
  needed: number
  inStock: number
  toOrder: number
  countedAt: number
  /** Whole days since the count. */
  ageDays: number
  stale: boolean
  /** The chef switched the offset off for this product: the line keeps its full amount. */
  ignored: boolean
  /** Stock covers the whole need: nothing is left to order. */
  covered: boolean
  /** The part of the counted stock that approved events use first; `inStock` is already without it. */
  taken?: StockTaken
}

/** Shelf stock (base units) that approved events use before this one, and their names by date. */
export interface StockTaken {
  qty: number
  events: string[]
  /** Set when some of the events that ask are dated before the count: all that the others of them can use. */
  max?: number
}

type ClaimEvent = Pick<MenuEvent, '_id' | 'name' | 'eventDate' | 'stage'>

/** Approved by the client: the deposit was paid, or the event is already past that. A lost event is not. */
const isApproved = (e: ClaimEvent): boolean =>
  e.stage !== undefined && e.stage !== 'not_closed' && EVENT_STAGES.indexOf(e.stage) >= CLOSED_FROM_INDEX

/**
 * Approved events take stock before the others, each group by date; one with no date comes last, and a tie goes to the
 * older record (an unsaved one last).
 */
const claimOrder = (e: ClaimEvent): string => `${isApproved(e) ? 0 : 1}|${e.eventDate || '9999-12-31'}|${e._id || '~'}`

/** The calendar day of a count, in Israel, as an event date is written. */
const israelDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' })

/**
 * A shelf amount without float noise. It keeps more decimals than an amount to order (6), so stock that covers a need
 * exactly leaves nothing to order; a leftover of 0.000001 kg would be bought as a whole pack.
 */
const shelfQty = (n: number): number => cleanFloat(n, 9)

/**
 * What the shelf no longer has for the events in `mine` (one event, or the events of a production unit), per product.
 * Only events the client approved (deposit paid, or later) hold stock: a menu made to try, or a quote that was sent,
 * holds nothing, and its own list is offered only what the approved events leave. The shelf is shared out by event date:
 * each event takes what it needs from what the events before it left. Nothing is stored; it is computed from the events
 * themselves. A finished event takes its share too, because event use is never written to the stock; an event dated
 * before the product's last count does not: that count already saw what it used (an event in `mine` as well, when the
 * group also has later ones).
 */
export function stockTakenByOthers<E extends ClaimEvent>(
  onHand: readonly OnHandRow[],
  mine: readonly E[],
  all: readonly E[],
  planOf: (event: E) => Pick<EventPlan, 'rawLines'>
): Map<string, StockTaken> {
  const taken = new Map<string, StockTaken>()
  if (onHand.length === 0 || mine.length === 0) return taken
  const mineIds = new Set(mine.map((e) => e._id))
  const last = mine.map(claimOrder).sort().at(-1) ?? ''
  const oldestCount = israelDay.format(Math.min(...onHand.map((r) => r.countedAt)))
  const others = all.filter(
    (e) => !mineIds.has(e._id) && isApproved(e) && claimOrder(e) < last && (!e.eventDate || e.eventDate >= oldestCount)
  )
  if (others.length === 0 && mine.length === 1) return taken
  const claims = [...others, ...mine]
    .sort((a, b) => (claimOrder(a) < claimOrder(b) ? -1 : 1))
    .map((event) => ({ event, isMine: mineIds.has(event._id), needs: needsOf(planOf(event)) }))
  for (const row of onHand) {
    const day = israelDay.format(row.countedAt)
    let left = Math.max(0, row.baseQuantity)
    const part: StockTaken = { qty: 0, events: [] }
    let mineUsed = 0
    let mineBefore = 0
    for (const { event, isMine, needs } of claims) {
      if (event.eventDate && event.eventDate < day) {
        if (isMine) mineBefore++
        continue
      }
      const used = Math.min(left, needs.get(row.productId) ?? 0)
      if (!(used > 0)) continue
      left = shelfQty(left - used)
      if (isMine) {
        mineUsed = shelfQty(mineUsed + used)
        continue
      }
      part.qty = shelfQty(part.qty + used)
      part.events.push(event.name)
    }
    if (mineBefore > 0 && mineBefore < mine.length) part.max = mineUsed
    if (part.qty > 0 || part.max !== undefined) taken.set(row.productId, part)
  }
  return taken
}

function needsOf(plan: Pick<EventPlan, 'rawLines'>): Map<string, number> {
  const needs = new Map<string, number>()
  for (const line of plan.rawLines) {
    if (line.status === 'ok' && line.productId) {
      needs.set(line.productId, (needs.get(line.productId) ?? 0) + line.buyQty)
    }
  }
  return needs
}

export interface StockOffsetOutput {
  cards: SupplierOrderCard[]
  /** Per card, per line (same order as the adjusted cards): the result, or null when the line is untouched. */
  lines: (StockOffsetResult | null)[][]
  /** Per product: the sum over its lines. */
  products: Map<string, StockOffsetResult>
}

/** True when the card has lines and every one of them needs nothing more. */
export function nothingToOrder(card: SupplierOrderCard): boolean {
  return card.lines.length > 0 && card.lines.every((l) => !(l.buyQty > 0))
}

function scaled(line: RawLine, toOrder: number): RawLine {
  const ratio = line.buyQty > 0 ? toOrder / line.buyQty : 0
  const next: RawLine = { ...line, buyQty: toOrder, lineCost: line.lineCost == null ? null : line.lineCost * ratio }
  if (line.pack && line.pack.size > 0) {
    // Whole packs again on the reduced amount (same rounding as plan 843).
    const count = packCount(toOrder, line.pack.size)
    next.pack = { ...line.pack, count }
    next.purchase = line.purchase ? { ...line.purchase, count } : { unit: line.pack.unit, count }
    if (line.lineCost != null) {
      next.lineCost = line.pack.count > 0 ? (line.lineCost / line.pack.count) * count : 0
    }
  } else if (line.purchase) {
    next.purchase = { ...line.purchase, count: cleanFloat(line.purchase.count * ratio) }
  }
  return next
}

/** Per counted product, the shelf stock these lines may use; none for a product in `ignored`. */
function freeStock(
  onHand: readonly OnHandRow[],
  ignored: ReadonlySet<string>,
  taken: ReadonlyMap<string, StockTaken>
): Map<string, number> {
  return new Map(
    onHand.map((r) => {
      const part = taken.get(r.productId)
      const left = Math.max(0, r.baseQuantity - (part?.qty ?? 0))
      return [r.productId, ignored.has(r.productId) ? 0 : shelfQty(Math.min(left, part?.max ?? left))]
    })
  )
}

/** The part of a line whose supplier nobody chose. */
const autoQtyOf = (line: RawLine): number =>
  partsOf(line).reduce((sum, part) => sum + (part.isAutoSupplier ? part.buyQty : 0), 0)

/**
 * Plan 854: takes the counted stock off the purchase list. Only `ok` lines with a product and a count row are
 * touched. A product's stock is spent once, in list order; the later line gets what is left, and amounts whose
 * supplier nobody chose come after all the others (as `settleAutoSuppliers` reckons). A product in
 * `ignoredProductIds` keeps its full amount and spends nothing. `taken` (see `stockTakenByOthers`) is stock that
 * approved events use first: it is not offered here. With `productsById` a changed line is priced again in the pack that is
 * cheapest for what is left to buy.
 */
export function applyStockOffset(
  cards: SupplierOrderCard[],
  onHand: readonly OnHandRow[],
  ignoredProductIds: ReadonlySet<string>,
  now: number,
  taken: ReadonlyMap<string, StockTaken> = new Map(),
  productsById?: Map<string, Product>
): StockOffsetOutput {
  const rows = new Map(onHand.map((r) => [r.productId, r]))
  const left = freeStock(onHand, ignoredProductIds, taken)
  const products = new Map<string, StockOffsetResult>()
  const counted = cards.flatMap((c) => c.lines).filter((l) => l.status === 'ok' && l.productId && rows.has(l.productId))
  const uses = new Map(counted.map((l) => [l, { available: 0, used: 0 }]))
  const spend = (line: RawLine, qty: number): { available: number; used: number } => {
    const available = left.get(line.productId ?? '') ?? 0
    const used = Math.min(qty, available)
    left.set(line.productId ?? '', shelfQty(available - used))
    return { available, used }
  }
  for (const line of counted) uses.set(line, spend(line, line.buyQty - autoQtyOf(line)))
  for (const line of counted) {
    const auto = autoQtyOf(line)
    if (!(auto > 0)) continue
    const before = uses.get(line)?.used ?? 0
    const { available, used } = spend(line, auto)
    uses.set(line, { available: shelfQty(before + available), used: before + used })
  }

  const lines: (StockOffsetResult | null)[][] = []
  const out = cards.map((card) => {
    const results: (StockOffsetResult | null)[] = []
    const adjusted = card.lines.map((line) => {
      const row = line.productId && line.status === 'ok' ? rows.get(line.productId) : undefined
      if (!line.productId || !row) {
        results.push(null)
        return line
      }
      const ignored = ignoredProductIds.has(line.productId)
      const { available, used } = uses.get(line) ?? { available: 0, used: 0 }
      const toOrder = cleanFloat(line.buyQty - used)
      const takenPart = ignored ? undefined : taken.get(line.productId)
      const ageDays = Math.max(0, Math.floor((now - row.countedAt) / DAY_MS))
      const result: StockOffsetResult = {
        needed: line.buyQty,
        // Plan 940: the stock that was there before this line, not the part the line used.
        inStock: ignored ? row.baseQuantity : available,
        toOrder: ignored ? line.buyQty : toOrder,
        countedAt: row.countedAt,
        ageDays,
        stale: now - row.countedAt > STOCK_STALE_DAYS * DAY_MS,
        ignored,
        covered: !ignored && toOrder <= 0,
        ...(takenPart && takenPart.qty > 0 ? { taken: takenPart } : {})
      }
      results.push(result)
      const prev = products.get(line.productId)
      products.set(
        line.productId,
        prev
          ? {
              ...prev,
              needed: cleanFloat(prev.needed + result.needed),
              toOrder: cleanFloat(prev.toOrder + result.toOrder),
              covered: prev.covered && result.covered
            }
          : result
      )
      if (ignored || toOrder === line.buyQty) return line
      const less = scaled(line, toOrder)
      return productsById && card.supplierId ? priceAtSupplier(less, productsById) : less
    })
    lines.push(results)
    return {
      ...card,
      lines: adjusted,
      total: adjusted.reduce((sum, l) => sum + (l.lineCost ?? 0), 0),
      partial: adjusted.some((l) => l.lineCost == null)
    }
  })
  return { cards: out, lines, products }
}

/** What is on the shelf for a purchase list; `ignored` = products the chef put back to their full amount. */
export interface StockInput {
  onHand: readonly OnHandRow[]
  now: number
  taken?: ReadonlyMap<string, StockTaken>
  ignored?: ReadonlySet<string>
}

/**
 * Each plan with the suppliers nobody chose set for what is left to buy after the stock (`settleAutoSuppliers`); the
 * amounts stay whole. Every list that names a supplier reads its plan through this, so all name the same one.
 */
export function plansAfterStock<P extends EventPlan>(
  plans: readonly P[],
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>,
  { onHand, ignored = new Set(), taken = new Map() }: Omit<StockInput, 'now'> = { onHand: [] }
): P[] {
  const settled = settleAutoSuppliers(
    plans.map((p) => p.rawLines),
    productsById,
    freeStock(onHand, ignored, taken),
    supplierCardOrder(suppliersById)
  )
  return plans.map((plan, i) => ({ ...plan, rawLines: settled[i] }))
}

/** One event's supplier orders with the stock taken off: the order sheet and the planning snapshot read this. */
export function buildOrdersAfterStock(
  plan: EventPlan,
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>,
  t: (key: string) => string,
  stock: StockInput
): StockOffsetOutput & { review: RawLine[] } {
  const [settled] = plansAfterStock([plan], productsById, suppliersById, stock)
  const { cards, review } = buildSupplierOrders(settled, productsById, suppliersById, t)
  const offset = applyStockOffset(cards, stock.onHand, stock.ignored ?? new Set(), stock.now, stock.taken, productsById)
  return { ...offset, review }
}
