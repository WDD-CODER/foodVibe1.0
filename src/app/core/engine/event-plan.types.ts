import type { MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'

/** Unit rates (gram/ml equivalents) the engine converts with. Plan 433 extension of C-ENGINE. */
export interface UnitConversion {
  getConversion(key: string): number
  has(key: string): boolean
}

/** Item key is `${section._id}|${itemIndex}`. */
export interface EventPlanInput {
  event: MenuEvent
  portionsByItem: Map<string, number>
  products: Product[]
  /** Recipes and dishes together. */
  recipes: Recipe[]
  units: UnitConversion
}

export type RawLineStatus = 'ok' | 'unlinked' | 'deleted' | 'no_conversion'

export interface RawLine {
  productId: string | null
  name: string
  /** The product's base unit (the ingredient's own unit on an unlinked, deleted or no_conversion line). */
  unit: string
  /** The recipes' amounts as they are written: a weight after trimming, a whole fish or box as bought. */
  netQty: number
  /** What has to be bought, trim included. */
  buyQty: number
  purchase?: { unit: string; count: number }
  /** Plan 843: the whole packs this line is ordered in at its supplier ('' unit = no pack name; shown as the default word). */
  pack?: { count: number; size: number; unit: string }
  /** Plan 843: the supplier's own code for the product. */
  sku?: string
  /** Plan 843: the supplier's own name for the product. */
  supplierProductName?: string
  supplierId: string | null
  /** Plan 536: the supplier the recipes buy this from, before an event move; null = none. */
  recipeSupplierId: string | null
  /** Plan 536: the supplier the event moved this item away from; null = not moved. */
  movedFrom: string | null
  /** True when nobody chose this supplier (no recipe pick, no event move or choice): it was the cheapest for `buyQty`. */
  isAutoSupplier?: boolean
  /** The `fromSupplierId` a move of this line is stored under, one per recipe pick in it (UNPICKED_FROM = no pick). */
  moveKeys?: string[]
  /** The lines this one was joined from (`joinLines`); none on a line that was not joined. */
  parts?: RawLine[]
  lineCost: number | null
  dishIds: string[]
  status: RawLineStatus
}

export interface PrepLine {
  prepId: string
  name: string
  qty: number
  unit: string
  dishId: string
  /** The serving dish's default station, trimmed; '' when none (consumers show "general"). */
  station: string
  /** A mise item's category name, a linked prep's course, else ''. */
  category: string
  /** 'prep' = linked sub-recipe; 'mise' = a dish's own prepItems / prepCategories row (prepId `mise:<name>`). */
  source: 'prep' | 'mise'
  /** The dish ingredient row's note. */
  note?: string
}

/** Plan 942: one product a dish needs, directly or through one of its preparations. */
export interface IngredientLine {
  /** null on an unlinked or deleted row. */
  productId: string | null
  name: string
  /** Net amount for the event's portions, in `unit`. */
  qty: number
  /** The product's base unit (the row's own unit on an unlinked, deleted or no_conversion line). */
  unit: string
  dishId: string
  /** The recipe whose ingredient row this is: the dish itself or a preparation. */
  ownerId: string
}

export interface DishCost {
  itemKey: string
  recipeId: string
  cost: number
  partial: boolean
}

export interface MissingItem {
  kind: 'unpriced' | 'unlinked' | 'deleted' | 'unit'
  productId?: string
  name: string
  /** The unit typed on the row, for kind `unit`. */
  unit?: string
  /** For kind `unit`: `no_size` = the registry knows the unit but the product has no size for it. */
  reason?: 'no_size' | 'unknown_unit'
  recipeIds: string[]
}

export interface EngineError {
  kind: 'cycle' | 'no_yield' | 'no_conversion' | 'no_ingredients'
  name: string
}

export interface EventPlan {
  rawLines: RawLine[]
  prepLines: PrepLine[]
  /** Products per dish and owner, for the by-dish prep sheet (plan 942). */
  ingredientLines?: IngredientLine[]
  dishCosts: DishCost[]
  eventFoodCost: number
  partial: boolean
  missing: MissingItem[]
  errors: EngineError[]
}
