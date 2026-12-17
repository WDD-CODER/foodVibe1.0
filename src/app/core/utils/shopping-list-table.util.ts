import type { EventPlan, RawLine } from '../engine/event-plan.types'
import { formatQty, roundMoney } from '../engine/rounding'
import type { EventShopping } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import { heHeader, heUnit, type ExportSectionRow } from './export.util'
import { isRecipeMeasureUnit } from './supplier-unit.util'

/** Plan 434 — the one shopping-list table, built from the engine plan. Preview and both Excel exports read it. */
export interface ShoppingListTable {
  headerRow: string[]
  /** Grouped by category (unlinked and deleted groups last); each row is category, product, qty, unit, purchase units, line total, note. */
  rows: ExportSectionRow[]
  /** The last "total" row; the line total cell is `eventFoodCost`. `null` in a table built without money (plan 917). */
  totalRow: ExportSectionRow | null
  /** Engine errors, one text each, shown under the table. */
  notes: string[]
}

type Translate = (key: string) => string

/** Plan 930: a unit's Hebrew word: the dictionary first, then the fixed word list, then the key itself. */
function unitWord(unit: string, t: Translate): string {
  const translated = unit ? t(unit) : ''
  return translated && translated !== unit ? translated : heUnit(unit)
}

/** The "count unit" text of a line's purchase unit; empty when none, or when it is a spoon or a gram measure. */
function purchaseText(line: RawLine, t: Translate): string {
  if (!line.purchase || isRecipeMeasureUnit(line.purchase.unit)) return ''
  const p = formatQty(line.purchase.count, line.purchase.unit)
  return `${p.qty} ${unitWord(line.purchase.unit, t)}`
}

const GROUP_RANK = { category: 0, unlinked: 1, deleted: 2 } as const

export function shoppingGroupOf(
  line: RawLine,
  productsById: Map<string, Product>,
  t: Translate
): { rank: number; label: string } {
  if (line.status === 'unlinked') return { rank: GROUP_RANK.unlinked, label: t('line_status_unlinked') }
  if (line.status === 'deleted') return { rank: GROUP_RANK.deleted, label: t('line_status_deleted') }
  const first = line.productId ? productsById.get(line.productId)?.categories?.[0] : undefined
  return { rank: GROUP_RANK.category, label: first ? t(first) : t('general_group') }
}

/** Plan 917: `withoutMoney` (a staff user's table) leaves out the line-total column and the total row. */
export interface ShoppingListTableOptions {
  withoutMoney?: boolean
}

export function buildShoppingListTable(
  plan: EventPlan,
  products: Product[],
  t: Translate,
  options: ShoppingListTableOptions = {}
): ShoppingListTable {
  const table = buildFullShoppingListTable(plan, products, t)
  if (!options.withoutMoney) return table
  const withoutLineTotal = (row: ExportSectionRow): ExportSectionRow => row.filter((_, i) => i !== LINE_TOTAL_COLUMN)
  return {
    headerRow: withoutLineTotal(table.headerRow) as string[],
    rows: table.rows.map(withoutLineTotal),
    totalRow: null,
    notes: table.notes
  }
}

/** The position of the line-total cell in every row of the table. */
const LINE_TOTAL_COLUMN = 5

function buildFullShoppingListTable(plan: EventPlan, products: Product[], t: Translate): ShoppingListTable {
  const productsById = new Map(products.map((p) => [p._id, p]))

  const entries = plan.rawLines.map((line) => ({ line, group: shoppingGroupOf(line, productsById, t) }))
  entries.sort(
    (a, b) =>
      a.group.rank - b.group.rank ||
      a.group.label.localeCompare(b.group.label, 'he') ||
      a.line.name.localeCompare(b.line.name, 'he')
  )

  const rows: ExportSectionRow[] = entries.map(({ line, group }) => {
    const buy = formatQty(line.buyQty, line.unit)
    return [
      group.label,
      line.name,
      buy.qty,
      unitWord(buy.unit, t),
      purchaseText(line, t),
      line.lineCost == null ? '' : roundMoney(line.lineCost),
      line.status === 'no_conversion' ? t('line_status_no_conversion') : ''
    ]
  })

  const totalRow: ExportSectionRow = [
    '',
    t('shopping_total'),
    '',
    '',
    '',
    roundMoney(plan.eventFoodCost),
    plan.partial ? t('partial_total') : ''
  ]

  return {
    headerRow: [
      heHeader('category'),
      heHeader('ingredient'),
      heHeader('buy_qty'),
      heHeader('unit'),
      heHeader('purchase_units'),
      heHeader('line_total'),
      heHeader('note')
    ],
    rows,
    totalRow,
    notes: plan.errors.map((e) => t(`engine_error_${e.kind}`).replace('{name}', e.name))
  }
}

/** Plan 836 — one row of the self-shopping sheet. */
export interface ShoppingTripLine {
  /** `p:<productId>` linked, `n:<name>|<unit>` no product, `x:<id>` manual item. */
  key: string
  name: string
  qtyText: string
  purchaseText: string
  /** null = the line has no supplier. */
  supplierName: string | null
  taken: boolean
  /** Set on a manual item. */
  extraId?: string
  note?: string
}

export interface ShoppingTripGroup {
  key: string
  title: string
  lines: ShoppingTripLine[]
  done: number
}

export interface ShoppingTrip {
  groups: ShoppingTripGroup[]
  done: number
  total: number
}

export const SHOPPING_EXTRAS_GROUP = 'shopping_trip_extras'

/** Plan 836 — the rows of "קניות בעצמי": the plan's lines by aisle (as the Excel table), then the manual items. */
export function buildShoppingTrip(
  plan: EventPlan,
  products: Product[],
  suppliersById: Map<string, Supplier>,
  shopping: EventShopping | undefined,
  t: Translate
): ShoppingTrip {
  const productsById = new Map(products.map((p) => [p._id, p]))
  const takenKeys = new Set((shopping?.taken ?? []).map((r) => r.key))
  const byGroup = new Map<string, { rank: number; title: string; lines: ShoppingTripLine[] }>()

  for (const line of plan.rawLines) {
    const group = shoppingGroupOf(line, productsById, t)
    const key = line.productId ? `p:${line.productId}` : `n:${line.name}|${line.unit}`
    const buy = formatQty(line.buyQty, line.unit)
    const row: ShoppingTripLine = {
      key,
      name: line.name,
      qtyText: `${buy.qty} ${unitWord(buy.unit, t)}`,
      purchaseText: purchaseText(line, t),
      supplierName: (line.supplierId && suppliersById.get(line.supplierId)?.nameHebrew) || null,
      taken: takenKeys.has(key)
    }
    const id = `${group.rank}|${group.label}`
    const slot = byGroup.get(id) ?? { rank: group.rank, title: group.label, lines: [] }
    slot.lines.push(row)
    byGroup.set(id, slot)
  }

  const toGroup = (key: string, title: string, lines: ShoppingTripLine[]): ShoppingTripGroup => {
    const sorted = [...lines].sort((a, b) => Number(a.taken) - Number(b.taken) || a.name.localeCompare(b.name, 'he'))
    return { key, title, lines: sorted, done: sorted.filter((l) => l.taken).length }
  }

  const groups = [...byGroup.entries()]
    .sort(([, a], [, b]) => a.rank - b.rank || a.title.localeCompare(b.title, 'he'))
    .map(([id, g]) => toGroup(id, g.title, g.lines))

  const extras = (shopping?.extras ?? []).map<ShoppingTripLine>((x) => ({
    key: `x:${x.id}`,
    name: x.name,
    qtyText: x.qtyText ?? '',
    purchaseText: '',
    supplierName: null,
    taken: takenKeys.has(`x:${x.id}`),
    extraId: x.id,
    ...(x.note ? { note: x.note } : {})
  }))
  if (extras.length) groups.push(toGroup(SHOPPING_EXTRAS_GROUP, t(SHOPPING_EXTRAS_GROUP), extras))

  return {
    groups,
    done: groups.reduce((n, g) => n + g.done, 0),
    total: groups.reduce((n, g) => n + g.lines.length, 0)
  }
}
