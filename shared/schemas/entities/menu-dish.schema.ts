import { z } from 'zod'
import { baseDocShape, nameField } from '../base.schema'

/** Plan 724: one dish of a restaurant's standing menu. Owner-only; a dish leaves the menu by `active: false`. */
export const DISH_COST_SOURCES = ['recipe', 'product', 'typed', 'units', 'components'] as const
export type DishCostSource = (typeof DISH_COST_SOURCES)[number]

/** Plan 883: one recipe or bought product inside a dish, with the amount served in one of its own units. */
export const dishComponentSchema = z.strictObject({
  kind: z.enum(['recipe', 'product']),
  id: z.string().min(1),
  amount: z.number().gt(0),
  unit: z.string().min(1).max(40)
})
export type DishComponent = z.infer<typeof dishComponentSchema>
export const DISH_COMPONENTS_MAX = 30

/** Every field that belongs to one cost source; a PUT that sends a cost source drops the stored ones it does not send. */
export const DISH_SOURCE_FIELDS = ['recipeId', 'productId', 'productAmount', 'productUnit', 'typedCost', 'components'] as const
const SOURCE_FIELDS = DISH_SOURCE_FIELDS
const FIELDS_OF: Record<DishCostSource, readonly string[]> = {
  recipe: ['recipeId'],
  product: ['productId', 'productAmount', 'productUnit'],
  typed: ['typedCost'],
  units: [],
  components: ['components']
}

export const menuDishSchema = z
  .strictObject({
    ...baseDocShape,
    name: nameField.trim().min(1),
    course: z.string().min(1).optional(),
    priceWithVat: z.number().min(0).max(100000).optional(),
    costSource: z.enum(DISH_COST_SOURCES),
    recipeId: z.string().min(1).optional(),
    productId: z.string().min(1).optional(),
    productAmount: z.number().gt(0).optional(),
    productUnit: z.string().min(1).max(40).optional(),
    typedCost: z.number().min(0).max(100000).optional(),
    components: z.array(dishComponentSchema).min(1).max(DISH_COMPONENTS_MAX).optional(),
    active: z.boolean().default(true),
    note: z.string().max(200).optional(),
    /** Plan 884: cost and profit per portion the owner last saw and accepted; `left` is null without a price. */
    costSnapshot: z.strictObject({ cost: z.number(), left: z.number().nullable(), at: z.number() }).optional()
  })
  .superRefine((dish, ctx) => {
    const wanted = FIELDS_OF[dish.costSource]
    for (const field of SOURCE_FIELDS) {
      const present = dish[field] !== undefined
      if (wanted.includes(field) && !present) ctx.addIssue({ code: 'custom', path: [field], message: `required for ${dish.costSource}` })
      if (!wanted.includes(field) && present) ctx.addIssue({ code: 'custom', path: [field], message: `not allowed for ${dish.costSource}` })
    }
  })
export type MenuDish = z.infer<typeof menuDishSchema>

/**
 * Plan 883: the recipes and products of any dish, so old `recipe` and `product` dishes are read in one place.
 * An old recipe dish is one yield unit of its recipe; the unit `''` means "the recipe's own yield unit".
 */
export function dishComponentsOf(
  dish: Pick<MenuDish, 'costSource' | 'components' | 'recipeId' | 'productId' | 'productAmount' | 'productUnit'>
): DishComponent[] {
  switch (dish.costSource) {
    case 'components':
      return dish.components ?? []
    case 'recipe':
      return [{ kind: 'recipe', id: dish.recipeId ?? '', amount: 1, unit: '' }]
    case 'product':
      return [{ kind: 'product', id: dish.productId ?? '', amount: dish.productAmount ?? 0, unit: dish.productUnit ?? '' }]
    default:
      return []
  }
}
