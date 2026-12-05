import type { MenuDish } from '@schemas/entities'
import type { MenuDishCost } from '../../core/services/menu-dish-cost.service'
import type { FrozenDish } from './services/month-plan.service'

/**
 * Plan 868: the dish costs a month close freezes, one row per standing-menu dish. The cost is read only through the
 * dish cost service's `costOf` (passed in), never recomputed here; the price is the shelf price with VAT as stored.
 * A `partial` cost is kept as the number it is, flagged `partial: true`; a `missing` or `units` cost is `null`.
 */
export function buildFrozenDishes(dishes: readonly MenuDish[], costOf: (dish: MenuDish) => MenuDishCost): FrozenDish[] {
  return dishes
    .filter((dish) => dish.active !== false && dish.deletedAt === undefined)
    .map((dish) => {
      const cost = costOf(dish)
      const hasNumber = cost.state === 'costed' || cost.state === 'partial'
      return {
        menuDishId: dish._id,
        name: dish.name,
        ...(dish.course ? { course: dish.course } : {}),
        priceWithVat: dish.priceWithVat ?? null,
        costPerPortion: hasNumber ? cost.costPerPortion : null,
        costSource: dish.costSource,
        partial: cost.state === 'partial'
      }
    })
}
