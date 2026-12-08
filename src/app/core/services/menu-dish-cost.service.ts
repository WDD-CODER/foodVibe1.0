import { Injectable, inject } from '@angular/core'
import { netPriceOf } from '@schemas/dish-analysis/net-price'
import { MONTH_TARGET_DEFAULTS } from '@schemas/month/month-rules'
import { dishPrice } from '../engine/month-plan'
import { BusinessService } from './business.service'
import { KitchenStateService } from './kitchen-state.service'
import { RecipeCostService } from './recipe-cost.service'
import { isProductUnpriced } from '../utils/product-validation.util'
import type { MissingItem } from '../engine/event-plan.types'
import type { MenuDish } from '../models/menu-dish.model'

/** What a dish's cost per portion is, and how far it can be trusted. */
export interface MenuDishCost {
  /** costed: a full number · partial: a number that is too low · missing: the recipe or product is gone · units: counted only. */
  state: 'costed' | 'partial' | 'missing' | 'units'
  costPerPortion: number | null
  missing: MissingItem[]
}

/** Plan 884: how a dish's cost and profit per portion moved since its snapshot; a profit is null without a price. */
export interface MenuDishCostChange {
  costFrom: number
  costTo: number
  profitFrom: number | null
  profitTo: number | null
}

/** The business's VAT rate and dealer type when none are stored (plan 723). */
const DEFAULT_VAT_RATE_PCT = 18

/**
 * Plan 725: the one cost rule of a standing-menu dish (recipe, bought product, typed cost, units only).
 * The sales page and the later analysis read it, so a number is never computed twice.
 */
@Injectable({ providedIn: 'root' })
export class MenuDishCostService {
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly business_ = inject(BusinessService).business_

  costOf(dish: MenuDish): MenuDishCost {
    switch (dish.costSource) {
      case 'recipe': {
        const recipe = this.kitchen_.recipesById_().get(dish.recipeId ?? '')
        if (!recipe) return { state: 'missing', costPerPortion: null, missing: [] }
        const status = this.recipeCost_.computeRecipeCostStatus(recipe)
        return {
          state: status.partial ? 'partial' : 'costed',
          costPerPortion: this.recipeCost_.getRecipeCostPerUnit(recipe),
          missing: status.missing
        }
      }
      case 'product': {
        const product = this.kitchen_.productsById_().get(dish.productId ?? '')
        if (!product) return { state: 'missing', costPerPortion: null, missing: [] }
        const cost = this.recipeCost_.getCostForIngredient({
          _id: dish._id,
          type: 'product',
          referenceId: dish.productId,
          amount: dish.productAmount ?? 0,
          unit: dish.productUnit ?? ''
        })
        const unpriced = isProductUnpriced(product)
        return {
          state: unpriced ? 'partial' : 'costed',
          costPerPortion: cost,
          missing: unpriced
            ? [{ kind: 'unpriced', productId: product._id, name: product.nameHebrew, recipeIds: [] }]
            : []
        }
      }
      case 'typed':
        return { state: 'costed', costPerPortion: dish.typedCost ?? 0, missing: [] }
      default:
        return { state: 'units', costPerPortion: null, missing: [] }
    }
  }

  /** The price without VAT by the business's one rate and dealer type; null without a price. */
  netPrice(dish: Pick<MenuDish, 'priceWithVat'>): number | null {
    if (dish.priceWithVat == null) return null
    const settings = this.business_()?.settings
    return netPriceOf(dish.priceWithVat, settings?.vatRatePct ?? DEFAULT_VAT_RATE_PCT, settings?.dealerType ?? 'murshe')
  }

  /** Net price − cost per portion, only for a fully costed dish. */
  leftPerDish(dish: MenuDish): number | null {
    const net = this.netPrice(dish)
    const cost = this.costOf(dish)
    if (net == null || cost.state !== 'costed' || cost.costPerPortion == null) return null
    return Math.round((net - cost.costPerPortion) * 100) / 100
  }

  /** Plan 884: the snapshot of the dish as it costs now; null unless it is fully costed. */
  snapshotOf(dish: MenuDish, at = Date.now()): NonNullable<MenuDish['costSnapshot']> | null {
    const { state, costPerPortion } = this.costOf(dish)
    if (state !== 'costed' || costPerPortion == null) return null
    return { cost: Math.round(costPerPortion * 100) / 100, left: this.leftPerDish(dish), at }
  }

  /** Plan 884: null without a snapshot, without a full cost, or when the cost moved by less than 0.01. */
  costChange(dish: MenuDish): MenuDishCostChange | null {
    const before = dish.costSnapshot
    if (!before) return null
    const now = this.snapshotOf(dish)
    if (!now || Math.round(Math.abs(now.cost - before.cost) * 100) < 1) return null
    return { costFrom: before.cost, costTo: now.cost, profitFrom: before.left, profitTo: now.left }
  }

  /** The business food-cost target (% of the net price): the month food target, else the starter default. */
  foodTargetPct(): number {
    return this.business_()?.settings?.monthTargets?.foodPct ?? MONTH_TARGET_DEFAULTS.foodPct
  }

  /** Cost per portion as a % of the net price; null unless the dish is fully costed and has a price. */
  foodCostPct(dish: MenuDish): number | null {
    const net = this.netPrice(dish)
    const cost = this.costOf(dish)
    if (net == null || net <= 0 || cost.state !== 'costed' || cost.costPerPortion == null) return null
    return (cost.costPerPortion / net) * 100
  }

  /** True when the food cost is strictly above the target (equal is not over). */
  isOverTarget(dish: MenuDish): boolean {
    const pct = this.foodCostPct(dish)
    return pct != null && pct > this.foodTargetPct()
  }

  /** The menu price (with VAT) that keeps the target and how much to raise by; null when the price already holds it. */
  suggestedPrice(dish: MenuDish): { price: number; raiseBy: number } | null {
    if (dish.priceWithVat == null) return null
    const cost = this.costOf(dish)
    if (cost.state !== 'costed' || cost.costPerPortion == null) return null
    const settings = this.business_()?.settings
    const result = dishPrice(
      cost.costPerPortion,
      this.foodTargetPct(),
      settings?.vatRatePct ?? DEFAULT_VAT_RATE_PCT,
      settings?.dealerType ?? 'murshe'
    )
    if (!result) return null
    const raiseBy = Math.round((result.gross - dish.priceWithVat) * 100) / 100
    return raiseBy > 0 ? { price: result.gross, raiseBy } : null
  }

  /** Plan 866: the stored commission percent of a delivery platform; 0 when none is stored. */
  commissionPct(platform: 'wolt' | 'tenbis'): number {
    const c = this.business_()?.settings?.deliveryCommission
    return (platform === 'wolt' ? c?.woltPct : c?.tenBisPct) ?? 0
  }

  /** Net price × percent ÷ 100, to 2 decimals; null without a price. */
  commissionOf(dish: Pick<MenuDish, 'priceWithVat'>, platform: 'wolt' | 'tenbis'): number | null {
    const net = this.netPrice(dish)
    if (net == null) return null
    return Math.round(net * this.commissionPct(platform)) / 100
  }

  /** Net price − commission − cost per portion, only for a fully costed dish with a price. */
  leftOnPlatform(dish: MenuDish, platform: 'wolt' | 'tenbis'): number | null {
    const net = this.netPrice(dish)
    const commission = this.commissionOf(dish, platform)
    const cost = this.costOf(dish)
    if (net == null || commission == null || cost.state !== 'costed' || cost.costPerPortion == null) return null
    return Math.round((net - commission - cost.costPerPortion) * 100) / 100
  }

  /** The menu price (with VAT) at which the dish keeps its in-room profit after the commission; null without a price or at 0%. */
  platformPrice(dish: Pick<MenuDish, 'priceWithVat'>, platform: 'wolt' | 'tenbis'): number | null {
    const net = this.netPrice(dish)
    const pct = this.commissionPct(platform)
    if (net == null || pct <= 0) return null
    const platformNet = net / (1 - pct / 100)
    const settings = this.business_()?.settings
    if ((settings?.dealerType ?? 'murshe') === 'patur') return Math.round(platformNet * 100) / 100
    return Math.round(platformNet * (1 + (settings?.vatRatePct ?? DEFAULT_VAT_RATE_PCT) / 100) * 100) / 100
  }
}
