/** Plan 624 (C-LOAD): one pure function builds the loading list of an event from equipment rules and logistics answers. */

export type LoadingRow = {
  key: string
  label: string
  source: 'equipment' | 'logistics'
  quantity: number
  owned?: number
  shortage?: number
  section?: string
  /** Plan 853: names of the menu dishes that need this equipment, in menu order. */
  dishes?: string[]
  /** Plan 853: true when any dish marks this equipment critical. */
  critical?: boolean
}

export interface LoadingEquipment {
  _id: string
  nameHebrew: string
  ownedQuantity: number
  scalingRule?: { perGuests: number; minQuantity: number; maxQuantity?: number }
  deletedAt?: number
}

export interface LoadingAnswer {
  itemKey: string
  label?: string
  section: string
  status: string
  payer?: string
  quantity?: number
}

export type ServingStyle = 'plated' | 'takeaway' | 'buffet'

export interface BaselineLike {
  equipmentId: string
  quantity: number
  isCritical: boolean
}

/** Plan 853: one menu dish's equipment (its baseline and its serving-style variants). */
export interface LoadingDish {
  name: string
  baseline: BaselineLike[]
  serviceOverrides?: { serviceStyle: ServingStyle; equipment: BaselineLike[] }[]
}

export interface LoadingListInput {
  equipment: readonly LoadingEquipment[]
  guestCount: number
  answers: readonly LoadingAnswer[]
  dishes?: readonly LoadingDish[]
  servingStyle?: ServingStyle | null
}

/** Plan 853: a serving-type key maps to a style only when it contains plated, buffet or takeaway. */
export function servingStyleOf(servingTypeKey: string): ServingStyle | null {
  const key = (servingTypeKey ?? '').toLowerCase()
  if (key.includes('plated')) return 'plated'
  if (key.includes('buffet')) return 'buffet'
  if (key.includes('takeaway')) return 'takeaway'
  return null
}

/** The entries one dish asks for: its baseline, the style variant replacing the same equipment and adding the rest. */
function dishEntries(dish: LoadingDish, style: ServingStyle | null | undefined): BaselineLike[] {
  const byId = new Map<string, BaselineLike>()
  for (const b of dish.baseline ?? []) byId.set(b.equipmentId, b)
  if (style) {
    const override = (dish.serviceOverrides ?? []).find(o => o.serviceStyle === style)
    for (const b of override?.equipment ?? []) byId.set(b.equipmentId, b)
  }
  return [...byId.values()]
}

/** Equipment rows first (a guest rule, or a menu dish that needs it), then the answers "needed" that the business brings. Input order kept. */
export function buildLoadingList({ equipment, guestCount, answers, dishes, servingStyle }: LoadingListInput): LoadingRow[] {
  const guests = Number.isFinite(guestCount) && guestCount > 0 ? guestCount : 0
  const need = new Map<string, { quantity: number; dishes: string[]; critical: boolean }>()
  for (const dish of dishes ?? []) {
    for (const entry of dishEntries(dish, servingStyle)) {
      if (!(entry.quantity > 0)) continue
      const cur = need.get(entry.equipmentId) ?? { quantity: 0, dishes: [], critical: false }
      cur.quantity = Math.max(cur.quantity, entry.quantity)
      if (!cur.dishes.includes(dish.name)) cur.dishes.push(dish.name)
      if (entry.isCritical) cur.critical = true
      need.set(entry.equipmentId, cur)
    }
  }
  const rows: LoadingRow[] = []
  for (const e of equipment) {
    if (e.deletedAt) continue
    const rule = e.scalingRule
    const ruleQty = rule && rule.perGuests > 0
      ? Math.min(Math.max(Math.ceil(guests / rule.perGuests), rule.minQuantity), rule.maxQuantity ?? Infinity)
      : 0
    const fromDishes = need.get(e._id)
    const quantity = Math.max(ruleQty, fromDishes?.quantity ?? 0)
    if (quantity <= 0) continue
    rows.push({
      key: 'eq:' + e._id,
      label: e.nameHebrew,
      source: 'equipment',
      quantity,
      owned: e.ownedQuantity,
      shortage: Math.max(0, quantity - e.ownedQuantity),
      ...(fromDishes && { dishes: fromDishes.dishes, ...(fromDishes.critical && { critical: true }) }),
    })
  }
  for (const a of answers) {
    if (a.status !== 'needed' || (a.payer !== 'ours' && a.payer !== 'chef')) continue
    rows.push({
      key: a.itemKey,
      label: a.label ?? a.itemKey,
      source: 'logistics',
      quantity: a.quantity !== undefined && a.quantity > 0 ? a.quantity : 1,
      section: a.section,
    })
  }
  return rows
}

/** Plan 853: what the crew recorded for one sheet row after the event. */
export type LoadingReturn = {
  key: string
  label: string
  planned: number
  returned: number
  missing: number
  broken: number
  lossCost?: number
}

/** Totals over the rows still on the sheet; a row without a record counts its whole quantity as uncounted. */
export function summarizeReturns(
  rows: readonly Pick<LoadingRow, 'key' | 'quantity'>[],
  returns: readonly LoadingReturn[],
): { missing: number; broken: number; lossCost: number; uncountedByKey: Record<string, number> } {
  const byKey = new Map(returns.map(r => [r.key, r]))
  let missing = 0
  let broken = 0
  let lossCost = 0
  const uncountedByKey: Record<string, number> = {}
  for (const row of rows) {
    const rec = byKey.get(row.key)
    if (rec) {
      missing += rec.missing
      broken += rec.broken
      lossCost += rec.lossCost ?? 0
    }
    uncountedByKey[row.key] = Math.max(0, row.quantity - (rec ? rec.returned + rec.missing + rec.broken : 0))
  }
  return { missing, broken, lossCost, uncountedByKey }
}
