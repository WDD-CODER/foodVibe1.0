import type { EventPlan, RawLine } from '../engine/event-plan.types'
import { formatQty } from '../engine/rounding'
import { cheapestSupplier, isPriceHidden, orderAtSource } from '../engine/supplier-choice'
import type { SupplierMove } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import { isRecipeMeasureUnit } from './supplier-unit.util'

/** Plan 435 — one order per supplier, built from the engine plan. Plan 437 (print) and 444 (partial badge) read it too. */
export interface SupplierOrderCard {
  /** null on the "no supplier" card. */
  supplierId: string | null
  name: string
  phone: string | null
  lines: RawLine[]
  /** Sum of the known line costs; display only. */
  total: number
  /** True when at least one line has no cost. */
  partial: boolean
}

export interface SupplierOrders {
  /** Supplier cards by name, then the "no supplier" card last. Never contains review lines. */
  cards: SupplierOrderCard[]
  /** unlinked, no_conversion and deleted lines: never sendable. */
  review: RawLine[]
}

export interface OrderHeader {
  business: string
  eventName: string
  /** `YYYY-MM-DD`; empty or missing → the date part is left out. */
  eventDate?: string
}

type Translate = (key: string) => string

/** Right-to-left mark: keeps a line right-aligned in WhatsApp even when it starts with Latin text. */
const RLM = '\u200F'

function byName(a: string, b: string): number {
  return a.localeCompare(b, 'he')
}

/** The order of the supplier cards: by name (one name twice: by id), then the suppliers that no longer exist. */
export function supplierCardOrder(suppliersById: ReadonlyMap<string, Supplier>): (a: string, b: string) => number {
  return (a, b) => {
    const [first, second] = [suppliersById.get(a), suppliersById.get(b)]
    if (!first || !second) return Number(!first) - Number(!second)
    return byName(first.nameHebrew, second.nameHebrew) || (a < b ? -1 : a > b ? 1 : 0)
  }
}

/** The first of the supplier's numbers WhatsApp can open, else the first number written, else null. */
function pickPhone(supplier: Supplier): string | null {
  const numbers = [supplier.phone, supplier.phone2].map((p) => (p ?? '').trim()).filter((p) => p !== '')
  return numbers.find((p) => toWhatsAppPhone(p) !== null) ?? numbers[0] ?? null
}

function makeCard(supplierId: string | null, name: string, phone: string | null, lines: RawLine[]): SupplierOrderCard {
  const sorted = [...lines].sort((a, b) => byName(a.name, b.name))
  return {
    supplierId,
    name,
    phone,
    lines: sorted,
    total: sorted.reduce((sum, l) => sum + (l.lineCost ?? 0), 0),
    partial: sorted.some((l) => l.lineCost == null)
  }
}

/**
 * Plan 819: a line inside a supplier's card is priced at that supplier's own price (never the average the event
 * cost uses). A line whose product has no positive price at its card's supplier keeps the engine's cost.
 * With a hidden price (plan 1028) the line gets the supplier's pack and names, and no cost.
 */
export function priceAtSupplier(line: RawLine, productsById: Map<string, Product>): RawLine {
  if (!line.supplierId || !line.productId) return line
  const product = productsById.get(line.productId)
  const source = (product?.sources ?? []).find(
    (s) => s.supplierId === line.supplierId && (s.price > 0 || isPriceHidden(s))
  )
  if (!product || !source) return line
  const names = {
    ...(source.sku ? { sku: source.sku } : {}),
    ...(source.supplierProductName ? { supplierProductName: source.supplierProductName } : {})
  }
  const { cost, pack } = orderAtSource(product, source, line.buyQty)
  if (pack) return { ...line, ...names, lineCost: cost, pack, purchase: { unit: pack.unit, count: pack.count } }
  const { purchase, ...rest } = line
  const keep = purchase && !isRecipeMeasureUnit(purchase.unit) ? { purchase } : {}
  return { ...rest, ...keep, ...names, lineCost: cost }
}

export function buildSupplierOrders(
  plan: EventPlan,
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>,
  t: Translate = (key) => key
): SupplierOrders {
  const review: RawLine[] = []
  const bySupplier = new Map<string, RawLine[]>()
  const noSupplier: RawLine[] = []

  for (const line of plan.rawLines) {
    if (line.status !== 'ok') {
      review.push(line)
    } else if (line.supplierId && suppliersById.has(line.supplierId)) {
      const group = bySupplier.get(line.supplierId) ?? []
      group.push(priceAtSupplier(line, productsById))
      bySupplier.set(line.supplierId, group)
    } else {
      noSupplier.push(line)
    }
  }

  const order = supplierCardOrder(suppliersById)
  const cards = [...bySupplier.entries()]
    .sort(([a], [b]) => order(a, b))
    .map(([id, lines]) => {
      const supplier = suppliersById.get(id) as Supplier
      return makeCard(id, supplier.nameHebrew, pickPhone(supplier), lines)
    })
  if (noSupplier.length > 0) cards.push(makeCard(null, t('no_supplier'), null, noSupplier))

  review.sort((a, b) => byName(a.name, b.name))
  return { cards, review }
}

/** Plan 536: another priced supplier sells this line's product for less (information only). */
export interface CheaperElsewhere {
  supplierId: string
  supplierName: string
  /** Price per base unit at the cheaper supplier. */
  price: number
  /** What this line really costs at the cheaper supplier, in whole packs. */
  cost: number
  /** What this line really costs at the supplier it is on now, in whole packs. */
  currentCost: number
  /** `currentCost` − `cost`. */
  saving: number
}

/**
 * The cheaper supplier for one line's quantity, or null when the line is already at the cheapest one or the
 * event already moved it. Compared from the supplier the recipes use (`recipeSupplierId`).
 */
export function cheaperElsewhere(
  line: RawLine,
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>
): CheaperElsewhere | null {
  if (!line.productId || !line.supplierId || line.movedFrom) return null
  const product = productsById.get(line.productId)
  if (!product) return null
  const current = (product.sources ?? []).find((s) => s.supplierId === line.supplierId && s.price > 0)
  const cheapest = cheapestSupplier(product, { qty: line.buyQty })
  if (!current || !cheapest || cheapest.supplierId === line.supplierId) return null
  // A hidden price gives no hint: there is nothing to compare (and nothing that may be shown).
  const source = product.sources.find((s) => s.supplierId === cheapest.supplierId && s.price > 0)
  const supplier = suppliersById.get(cheapest.supplierId)
  if (!source || !supplier) return null
  const cost = orderAtSource(product, source, line.buyQty).cost
  const currentCost = orderAtSource(product, current, line.buyQty).cost
  if (cost === null || currentCost === null) return null
  const saving = currentCost - cost
  // Less than half an agora is not a saving.
  if (!(saving > 0.005)) return null
  return {
    supplierId: cheapest.supplierId,
    supplierName: supplier.nameHebrew,
    price: source.price,
    cost,
    currentCost,
    saving
  }
}

/** Per line of the card its hint (or null), and the card's total possible saving (unmoved lines only). */
export function cardSavings(
  card: SupplierOrderCard,
  productsById: Map<string, Product>,
  suppliersById: Map<string, Supplier>
): { hints: (CheaperElsewhere | null)[]; total: number } {
  const hints = card.lines.map((l) => cheaperElsewhere(l, productsById, suppliersById))
  return { hints, total: hints.reduce((sum, h) => sum + (h?.saving ?? 0), 0) }
}

/** A move still applies only while its target supplier has a positive (or hidden) price on the product. */
function moveIsLive(move: SupplierMove, productsById: Map<string, Product>): boolean {
  const product = productsById.get(move.productId)
  return !!product?.sources?.some((s) => s.supplierId === move.toSupplierId && (s.price > 0 || isPriceHidden(s)))
}

/** The event's moves with one added: one entry per product + from-supplier (a new move replaces the old). */
export function withMove(
  moves: readonly SupplierMove[] | undefined,
  move: SupplierMove,
  productsById: Map<string, Product>
): SupplierMove[] {
  return [
    ...(moves ?? []).filter(
      (m) =>
        !(m.productId === move.productId && m.fromSupplierId === move.fromSupplierId) && moveIsLive(m, productsById)
    ),
    move
  ]
}

/** The event's moves with the one for this product + from-supplier removed (stale entries go too). */
export function withoutMove(
  moves: readonly SupplierMove[] | undefined,
  productId: string,
  fromSupplierId: string,
  productsById: Map<string, Product>
): SupplierMove[] {
  return (moves ?? []).filter(
    (m) => !(m.productId === productId && m.fromSupplierId === fromSupplierId) && moveIsLive(m, productsById)
  )
}

/** The keys a line's moves are stored under: every recipe pick in it, and the amount nobody picked a supplier for. */
const moveKeysOf = (line: RawLine): string[] =>
  line.moveKeys?.length ? line.moveKeys : line.recipeSupplierId ? [line.recipeSupplierId] : []

/** The event's moves with this whole line moved: a joined line needs one move per pick, or part of it stays behind. */
export function moveWholeLine(
  moves: readonly SupplierMove[] | undefined,
  line: RawLine,
  toSupplierId: string,
  productsById: Map<string, Product>
): SupplierMove[] {
  const { productId } = line
  if (!productId) return [...(moves ?? [])]
  return moveKeysOf(line).reduce<SupplierMove[]>(
    (all, fromSupplierId) => withMove(all, { productId, fromSupplierId, toSupplierId }, productsById),
    [...(moves ?? [])]
  )
}

/** The event's moves without this line's: all of it goes back to where its recipes buy it. */
export function undoWholeLine(
  moves: readonly SupplierMove[] | undefined,
  line: RawLine,
  productsById: Map<string, Product>
): SupplierMove[] {
  const { productId } = line
  if (!productId) return [...(moves ?? [])]
  return moveKeysOf(line).reduce<SupplierMove[]>(
    (all, fromSupplierId) => withoutMove(all, productId, fromSupplierId, productsById),
    [...(moves ?? [])]
  )
}

/** Israeli mobile → WhatsApp number (`9725XXXXXXXX`), anything else → null. */
export function toWhatsAppPhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (/^05\d{8}$/.test(digits)) return '972' + digits.slice(1)
  if (/^9725\d{8}$/.test(digits)) return digits
  return null
}

export function unitLabel(unit: string, t: Translate): string {
  return unit === 'unit' ? t('unit_short_unit') : t(unit)
}

export interface OrderLineView {
  name: string
  qty: number
  unit: string
  /** E.g. '2 ארגז'; empty when the line has no purchase unit. */
  purchase: string
}

/** One line as the screen and the message show it: engine rounding, short Hebrew units. */
export function describeOrderLine(line: RawLine, t: Translate): OrderLineView {
  const buy = formatQty(line.buyQty, line.unit)
  let purchase = ''
  if (line.pack) {
    // A unit key is translated; a pack name the supplier typed has no entry and shows as typed.
    purchase = `${line.pack.count} ${line.pack.unit ? unitLabel(line.pack.unit, t) : t('pack_default')}`
  } else if (line.purchase) {
    const p = formatQty(line.purchase.count, line.purchase.unit)
    purchase = `${p.qty} ${unitLabel(p.unit, t)}`
  }
  return { name: line.supplierProductName || line.name, qty: buy.qty, unit: unitLabel(buy.unit, t), purchase }
}

function lineText(line: RawLine, t: Translate): string {
  const v = describeOrderLine(line, t)
  const sku = line.sku ? ' · ' + t('order_msg_sku') + ' ' + line.sku : ''
  return RLM + v.name + ' – ' + v.qty + ' ' + v.unit + (v.purchase ? ' (' + v.purchase + ')' : '') + sku
}

/** ISO date (yyyy-mm-dd...) as dd.mm.yyyy; empty when it is not a date. */
export function formatDate(iso: string | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return match ? `${match[3]}.${match[2]}.${match[1]}` : ''
}

function headerLines(header: OrderHeader, t: Translate): string[] {
  const date = formatDate(header.eventDate)
  const event = date ? `${header.eventName} · ${date}` : header.eventName
  return [
    RLM + t('order_msg_title').replace('{business}', header.business),
    RLM + t('order_msg_event').replace('{event}', event)
  ]
}

/** Plan 854: a line the stock already covers (nothing left to buy) is not written to the supplier. */
function orderedLines(card: SupplierOrderCard): RawLine[] {
  return card.lines.filter((l) => l.buyQty > 0)
}

export function buildOrderMessage(header: OrderHeader, card: SupplierOrderCard, t: Translate): string {
  return [
    headerLines(header, t).join('\n'),
    orderedLines(card)
      .map((l) => lineText(l, t))
      .join('\n'),
    RLM + t('order_msg_thanks')
  ].join('\n\n')
}

/** Every card in one message: a name line per supplier, its lines, an empty line between cards. */
export function buildAllOrdersMessage(header: OrderHeader, cards: SupplierOrderCard[], t: Translate): string {
  const blocks = cards
    .filter((c) => orderedLines(c).length > 0 || c.lines.length === 0)
    .map((c) => [RLM + c.name, ...orderedLines(c).map((l) => lineText(l, t))].join('\n'))
  return [headerLines(header, t).join('\n'), ...blocks, RLM + t('order_msg_thanks')].join('\n\n')
}
