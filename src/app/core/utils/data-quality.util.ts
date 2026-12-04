import type { MissingItem } from '../engine/event-plan.types'
import type { MissingScanRow } from '../services/recipe-cost.service'
import type { Product } from '../models/product.model'
import type { Recipe } from '../models/recipe.model'

/** Plan 827 — the five gaps the data-quality screen lists. */
export type DataQualityGroupKey = 'unpriced' | 'unlinked' | 'deleted' | 'unit' | 'zeroQty'

export interface DataQualityRecipeRef {
  id: string
  name: string
}

export interface DataQualityItem {
  /** Stable id for `track`. */
  key: string
  name: string
  /** The unit typed on the row (group `unit` only). */
  unit?: string
  recipes: DataQualityRecipeRef[]
  /** Router commands of the page where the gap is fixed: a product edit page or the first recipe's builder. */
  link: string[]
}

export interface DataQualityGroup {
  key: DataQualityGroupKey
  items: DataQualityItem[]
}

export interface DataQualityReport {
  groups: DataQualityGroup[]
  total: number
}

type FindMissing = (rows: readonly MissingScanRow[], ownerRecipeId: string) => MissingItem[]

const GROUP_ORDER: DataQualityGroupKey[] = ['unpriced', 'unlinked', 'deleted', 'unit', 'zeroQty']

const byName = (a: DataQualityItem, b: DataQualityItem): number => a.name.localeCompare(b.name, 'he')

/**
 * One pure pass over every recipe: the missing items `findMissing` already knows (unpriced, unlinked, deleted,
 * unrecognised unit — merged across recipes by item) plus rows on a linked ingredient with no usable quantity.
 * Groups come back in a fixed order, each sorted by name; empty groups are kept so the caller can hide them.
 */
export function buildDataQualityReport(
  recipes: readonly Recipe[],
  products: readonly Product[],
  findMissing: FindMissing
): DataQualityReport {
  const recipeNames = new Map(recipes.map((r) => [r._id, r.nameHebrew]))
  const productNames = new Map(products.map((p) => [p._id, p.nameHebrew]))
  const refOf = (id: string): DataQualityRecipeRef => ({ id, name: recipeNames.get(id) ?? id })
  const buckets = new Map<DataQualityGroupKey, Map<string, DataQualityItem>>(
    GROUP_ORDER.map((k) => [k, new Map<string, DataQualityItem>()])
  )

  const addRecipes = (item: DataQualityItem, ids: readonly string[]): void => {
    for (const id of ids) if (!item.recipes.some((r) => r.id === id)) item.recipes.push(refOf(id))
    if (item.link.length === 0 && item.recipes.length) item.link = ['/recipe-builder', item.recipes[0].id]
  }

  for (const recipe of recipes) {
    const rows = recipe.ingredients ?? []
    for (const m of findMissing(rows, recipe._id)) {
      const group = m.kind as DataQualityGroupKey
      const key = `${m.kind}|${m.productId ?? m.name}|${m.unit ?? ''}`
      const bucket = buckets.get(group)
      if (!bucket) continue
      let item = bucket.get(key)
      if (!item) {
        item = {
          key,
          name: m.name,
          ...(m.kind === 'unit' && { unit: m.unit ?? '' }),
          recipes: [],
          link: m.kind === 'unpriced' && m.productId ? ['/inventory/edit', m.productId] : []
        }
        bucket.set(key, item)
      }
      addRecipes(item, m.recipeIds)
    }

    for (const row of rows) {
      if (!row.referenceId) continue
      const amount = row.amount
      if (typeof amount === 'number' && amount > 0) continue
      const name =
        (row.nameSnapshot ?? '').trim() ||
        productNames.get(row.referenceId) ||
        recipeNames.get(row.referenceId) ||
        row.referenceId
      const key = `zeroQty|${recipe._id}|${row._id}`
      const item: DataQualityItem = { key, name, recipes: [], link: [] }
      addRecipes(item, [recipe._id])
      buckets.get('zeroQty')?.set(key, item)
    }
  }

  const groups = GROUP_ORDER.map((key) => ({ key, items: [...(buckets.get(key)?.values() ?? [])].sort(byName) }))
  return { groups, total: groups.reduce((n, g) => n + g.items.length, 0) }
}
