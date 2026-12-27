import { Injectable, inject } from '@angular/core'
import type { MenuEvent } from '@models/menu-event.model'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { computeEventPlan } from './event-plan.engine'
import type { EventPlan, EventPlanInput, UnitConversion } from './event-plan.types'
import { computePortions } from './portions'

/** Plan 433 — the Angular entry point to the engine: builds its input from the kitchen state and the unit registry. */
@Injectable({ providedIn: 'root' })
export class EventPlanService {
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly menuEventData_ = inject(MenuEventDataService)

  /** Plans of stored events (sharing the shelf plans many of them), kept while products, recipes and units stay. */
  private readonly storedPlans_ = new WeakMap<object, { plan: EventPlan; inputs: readonly unknown[] }>()

  /** The full plan of an event; accepts the unsaved shape the menu page builds. */
  planFor(event: MenuEvent | Omit<MenuEvent, '_id'>): EventPlan {
    if (!('_id' in event) || !this.menuEventData_.allMenuEvents_().includes(event)) return this.compute(event)
    const inputs = [this.kitchenState_.products_(), this.kitchenState_.recipes_(), this.unitRegistry_.globalUnits_()]
    const kept = this.storedPlans_.get(event)
    if (kept && kept.inputs.every((input, i) => input === inputs[i])) return kept.plan
    const plan = this.compute(event)
    this.storedPlans_.set(event, { plan, inputs })
    return plan
  }

  private compute(event: MenuEvent | Omit<MenuEvent, '_id'>): EventPlan {
    const full: MenuEvent = { ...event, _id: '_id' in event ? event._id : '' }
    // Plan 536: the menu page's draft carries no supplierMoves; use the stored event's (a signal, so a move re-plans).
    if (full._id && !('supplierMoves' in event)) {
      const stored = this.menuEventData_.allMenuEvents_().find((e) => e._id === full._id)
      if (stored?.supplierMoves) full.supplierMoves = stored.supplierMoves
    }
    const portions = computePortions(full, this.kitchenState_.recipes_())
    const portionsByItem = new Map([...portions].map(([key, p]) => [key, p.portions]))
    return computeEventPlan(this.buildInput(full, portionsByItem))
  }

  /** One dish alone for the given portions — its cost and whether it is partial. */
  costFor(recipeId: string, portions: number, eventId = ''): { cost: number; partial: boolean } {
    const recipe = this.kitchenState_.recipes_().find((r) => r._id === recipeId)
    // Plan 925: the open event's saved supplier moves price this dish as they price the event.
    const stored = eventId ? this.menuEventData_.allMenuEvents_().find((e) => e._id === eventId) : undefined
    const event: MenuEvent = {
      _id: '',
      ...(stored?.supplierMoves && { supplierMoves: stored.supplierMoves }),
      name: '',
      eventType: '',
      servingType: '',
      guestCount: 0,
      sections: [
        {
          _id: 'cost',
          name: '',
          sortOrder: 0,
          items: [
            {
              recipeId,
              recipeType: recipe?.recipeType ?? 'dish',
              derivedPortions: portions
            }
          ]
        }
      ]
    }
    const plan = computeEventPlan(this.buildInput(event, new Map([['cost|0', portions]])))
    const dish = plan.dishCosts[0]
    return dish ? { cost: dish.cost, partial: dish.partial } : { cost: 0, partial: true }
  }

  private buildInput(event: MenuEvent, portionsByItem: Map<string, number>): EventPlanInput {
    const registry = this.unitRegistry_
    const units: UnitConversion = {
      getConversion: (key) => registry.getConversion(key),
      has: (key) => key in registry.globalUnits_()
    }
    return {
      event,
      portionsByItem,
      products: this.kitchenState_.products_(),
      recipes: this.kitchenState_.recipes_(),
      units
    }
  }
}
