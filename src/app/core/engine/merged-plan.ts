import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import type { ProductionUnitSent } from '@models/production-unit.model'
import { buildSupplierOrders, type SupplierOrderCard } from '../utils/supplier-orders.util'
import type { EventPlan, PrepLine, RawLine } from './event-plan.types'
import { cleanFloat } from './rounding'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { applyStockOffset, type StockOffsetResult } from '../utils/stock-offset.util'

/** Plan 850: several events' plans added up. It sums what the engine computed per event; it never recomputes a quantity. */
export interface MergedEntry {
  eventId: string
  eventName: string
  plan: EventPlan
}

export interface EventShare {
  eventId: string
  eventName: string
  qty: number
}

/** A `RawLine` summed over events, with each event's share. */
export interface MergedLine extends RawLine {
  perEvent: EventShare[]
  /** Plan 940: what the stock did to this line; null when untouched. */
  stock?: StockOffsetResult | null
}

export interface MergedCard extends Omit<SupplierOrderCard, 'lines'> {
  /** The key the send snapshot is stored under: the supplier id, or `none`. */
  key: string
  lines: MergedLine[]
}

export interface MergedReviewLine {
  name: string
  unit: string
  status: RawLine['status']
  events: { eventId: string; eventName: string }[]
}

export interface MergedPurchases {
  cards: MergedCard[]
  review: MergedReviewLine[]
}

export interface MergedPrepLine {
  prepId: string
  name: string
  unit: string
  qty: number
  /** '' = general. */
  station: string
  category: string
  source: PrepLine['source']
  dishIds: string[]
  perEvent: EventShare[]
}

export interface SentDiff {
  key: string
  name: string
  unit: string
  sent: number | null
  now: number | null
}

type Translate = (key: string) => string

/** A line's identity: the product id, or `name|unit` for a line with none. */
export function lineKey(line: { productId?: string | null; name: string; unit: string }): string {
  return line.productId ? line.productId : `${line.name}|${line.unit}`
}

/** Shares are added per event; the order is the order of `entries`. */
function addShare(shares: EventShare[], entry: MergedEntry, qty: number): void {
  const found = shares.find((s) => s.eventId === entry.eventId)
  if (found) found.qty = cleanFloat(found.qty + qty)
  else shares.push({ eventId: entry.eventId, eventName: entry.eventName, qty: cleanFloat(qty) })
}

function sortByEntries(shares: EventShare[], entries: MergedEntry[]): EventShare[] {
  const order = new Map(entries.map((e, i) => [e.eventId, i]))
  return [...shares].sort((a, b) => (order.get(a.eventId) ?? 0) - (order.get(b.eventId) ?? 0))
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'he')

/** Plan 930: a merged line with a pack gets `ceil(merged quantity / pack size)` once; its cost is one pack × the count. */
function roundMergedPacks(line: MergedLine): MergedLine {
  const pack = line.pack
  if (!pack || !(pack.size > 0) || !(pack.count > 0) || line.buyQty <= 0) return line
  const count = Math.max(1, Math.ceil(Math.round((line.buyQty / pack.size) * 1e6) / 1e6))
  if (count === pack.count && line.purchase?.count === count) return line
  return {
    ...line,
    pack: { ...pack, count },
    purchase: line.purchase ? { ...line.purchase, count } : { unit: pack.unit, count },
    lineCost: line.lineCost == null ? null : (line.lineCost / pack.count) * count
  }
}

export function mergePurchases(
  entries: MergedEntry[],
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>,
  t: Translate = (key) => key,
  stock?: { onHand: readonly OnHandRow[]; now: number }
): MergedPurchases {
  const cards = new Map<string, MergedCard>()
  const review = new Map<string, MergedReviewLine>()

  for (const entry of entries) {
    const orders = buildSupplierOrders(entry.plan, productsById, suppliersById, t)
    for (const card of orders.cards) {
      const key = card.supplierId ?? 'none'
      let merged = cards.get(key)
      if (!merged) {
        merged = { ...card, key, lines: [], total: 0, partial: false }
        cards.set(key, merged)
      }
      for (const line of card.lines) {
        const id = `${lineKey(line)}|${line.unit}`
        const existing = merged.lines.find((l) => `${lineKey(l)}|${l.unit}` === id)
        if (!existing) {
          merged.lines.push({
            ...line,
            perEvent: [{ eventId: entry.eventId, eventName: entry.eventName, qty: cleanFloat(line.buyQty) }]
          })
          continue
        }
        existing.buyQty = cleanFloat(existing.buyQty + line.buyQty)
        existing.netQty = cleanFloat(existing.netQty + line.netQty)
        if (existing.purchase && line.purchase) {
          existing.purchase = { ...existing.purchase, count: cleanFloat(existing.purchase.count + line.purchase.count) }
        }
        // Plan 930: the summed pack count is only a start; `roundMergedPacks` recounts it once on the merged quantity.
        if (existing.pack && line.pack) {
          existing.pack = { ...existing.pack, count: existing.pack.count + line.pack.count }
        }
        existing.lineCost =
          existing.lineCost == null || line.lineCost == null ? null : existing.lineCost + line.lineCost
        existing.dishIds = [...new Set([...existing.dishIds, ...line.dishIds])]
        addShare(existing.perEvent, entry, line.buyQty)
      }
    }
    for (const line of orders.review) {
      const id = `${line.name}|${line.unit}`
      const found = review.get(id)
      if (!found) {
        review.set(id, {
          name: line.name,
          unit: line.unit,
          status: line.status,
          events: [{ eventId: entry.eventId, eventName: entry.eventName }]
        })
      } else if (!found.events.some((e) => e.eventId === entry.eventId)) {
        found.events.push({ eventId: entry.eventId, eventName: entry.eventName })
      }
    }
  }

  const list = [...cards.values()]
  for (const card of list) {
    card.lines = card.lines.map(roundMergedPacks)
    card.lines.sort((a, b) => byName(a.name, b.name))
    card.total = card.lines.reduce((sum, l) => sum + (l.lineCost ?? 0), 0)
    card.partial = card.lines.some((l) => l.lineCost == null)
  }
  // Supplier cards by name, the "no supplier" card last (as the single-event screen).
  list.sort((a, b) => (a.key === 'none' ? 1 : b.key === 'none' ? -1 : byName(a.name, b.name)))
  if (stock && stock.onHand.length > 0) {
    // Plan 854: the same single call as the sheet; one merged line per product, so its stock is spent once.
    const offset = applyStockOffset(list, stock.onHand, new Set(), stock.now)
    offset.cards.forEach((card, i) => {
      const target = list[i]
      target.total = card.total
      target.partial = card.partial
      target.lines = card.lines.map((line, j) => {
        const before = target.lines[j]
        const ratio = before.buyQty > 0 ? line.buyQty / before.buyQty : 1
        const perEvent =
          ratio === 1 ? before.perEvent : before.perEvent.map((s) => ({ ...s, qty: cleanFloat(s.qty * ratio) }))
        return { ...line, perEvent, stock: offset.lines[i][j] ?? null }
      })
    })
  }
  return { cards: list, review: [...review.values()].sort((a, b) => byName(a.name, b.name)) }
}

export function mergePrep(entries: MergedEntry[]): MergedPrepLine[] {
  const rows = new Map<string, MergedPrepLine>()
  for (const entry of entries) {
    for (const line of entry.plan.prepLines) {
      const id = `${line.prepId}|${line.unit}`
      let row = rows.get(id)
      if (!row) {
        row = {
          prepId: line.prepId,
          name: line.name,
          unit: line.unit,
          qty: 0,
          station: line.station,
          category: line.category,
          source: line.source,
          dishIds: [],
          perEvent: []
        }
        rows.set(id, row)
      }
      row.qty = cleanFloat(row.qty + line.qty)
      if (!row.station && line.station) row.station = line.station
      if (!row.category && line.category) row.category = line.category
      if (line.dishId && !row.dishIds.includes(line.dishId)) row.dishIds.push(line.dishId)
      addShare(row.perEvent, entry, line.qty)
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, perEvent: sortByEntries(r.perEvent, entries) }))
    .sort((a, b) => byName(a.name, b.name))
}

/** The card's lines against what was sent: a quantity that differs by more than 0.01, a line added, a line removed. */
export function changedSinceSent(
  card: { lines: { productId?: string | null; name: string; unit: string; buyQty: number }[] },
  sent: ProductionUnitSent | undefined
): { changed: boolean; diffs: SentDiff[] } {
  if (!sent) return { changed: false, diffs: [] }
  const id = (key: string, unit: string): string => `${key}|${unit}`
  const diffs: SentDiff[] = []
  const now = new Map(card.lines.map((l) => [id(lineKey(l), l.unit), l]))
  const before = new Map(sent.lines.map((l) => [id(l.key, l.unit), l]))
  for (const [k, line] of now) {
    const old = before.get(k)
    if (!old)
      diffs.push({ key: lineKey(line), name: line.name, unit: line.unit, sent: null, now: cleanFloat(line.buyQty) })
    else if (Math.abs(old.qty - line.buyQty) > 0.01) {
      diffs.push({ key: lineKey(line), name: line.name, unit: line.unit, sent: old.qty, now: cleanFloat(line.buyQty) })
    }
  }
  for (const [k, old] of before) {
    if (!now.has(k)) diffs.push({ key: old.key, name: old.name, unit: old.unit, sent: old.qty, now: null })
  }
  return { changed: diffs.length > 0, diffs }
}

/** The lines a send stores: what the card showed at that time. */
export function snapshotLines(card: {
  lines: { productId?: string | null; name: string; unit: string; buyQty: number }[]
}): ProductionUnitSent['lines'] {
  return card.lines.map((l) => ({ key: lineKey(l), name: l.name, unit: l.unit, qty: cleanFloat(l.buyQty) }))
}
