import { Injectable, Signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from './base-entity-data.service'
import { dishComponentsOf } from '@schemas/entities/menu-dish.schema'
import type { MenuDish } from '@models/menu-dish.model'
import type { Recipe } from '@models/recipe.model'
import { normalizeHebrew } from '../utils/recipe-match.util'
import { recipeUnitsOf } from '../utils/recipe-units.util'

const ENTITY = 'menuDishes'

/** Plan 725: the restaurant's standing menu. The server decides that only the owner may read money and write. */
@Injectable({ providedIn: 'root' })
export class MenuDishDataService extends BaseEntityDataService<MenuDish> {
  /** Domain alias for the base-class signal. */
  readonly allDishes_: Signal<MenuDish[]> = this.all_

  constructor() {
    // Deferred: loaded by the page, which must tell a failed load from an empty menu.
    super(ENTITY, false, { errorEvent: 'crud.menu_dish.hydrate_error', errorMessage: 'Failed to load menu dishes' })
  }

  /** Reads the menu; a failure sets `loadFailed_` instead of showing an empty list as if it were the answer. */
  async load(): Promise<void> {
    this.setLoadState_('loading')
    try {
      const rows = await this.storage.query<MenuDish>(ENTITY)
      this.updateItems(() => (Array.isArray(rows) ? rows : []))
      this.setLoadState_('ready')
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this.setLoadState_('idle')
        return
      }
      this.setLoadState_('failed')
      this.logging.error({
        event: 'crud.menu_dish.hydrate_error',
        message: 'Failed to load menu dishes',
        context: { err }
      })
    }
  }

  async addDish(body: Omit<MenuDish, '_id'>): Promise<MenuDish> {
    return this.write('create', async () => {
      const saved = await this.storage.post<MenuDish>(ENTITY, body as MenuDish)
      this.updateItems((items) => [...items, saved])
      return saved
    })
  }

  /**
   * Puts a saved dish on the menu, one serving at the given price (with VAT). `false` = the menu already has this dish or
   * this name, which is left as it is: a price the owner set is never replaced.
   */
  async addFromRecipe(recipe: Recipe, priceWithVat: number): Promise<boolean> {
    if (this.loadState_() !== 'ready') await this.load()
    if (this.loadState_() !== 'ready') throw new Error('MENU_NOT_LOADED')
    const name = normalizeHebrew(recipe.nameHebrew)
    const isThere = this.allDishes_().some(
      (dish) =>
        dish.active !== false &&
        (normalizeHebrew(dish.name) === name ||
          dishComponentsOf(dish).some((part) => part.kind === 'recipe' && part.id === recipe._id))
    )
    if (isThere) return false
    await this.addDish({
      name: recipe.nameHebrew.trim(),
      priceWithVat,
      costSource: 'components',
      components: [{ kind: 'recipe', id: recipe._id, amount: 1, unit: recipeUnitsOf(recipe)[0] }],
      active: true
    } as Omit<MenuDish, '_id'>)
    return true
  }

  async updateDish(dish: MenuDish): Promise<MenuDish> {
    return this.write('update', async () => {
      const saved = await this.storage.put<MenuDish>(ENTITY, dish)
      this.updateItems((items) => items.map((d) => (d._id === saved._id ? saved : d)))
      return saved
    })
  }

  private async write<R>(action: string, run: () => Promise<R>): Promise<R> {
    try {
      return await run()
    } catch (err) {
      if (!(err instanceof HttpErrorResponse && err.status === 401)) {
        this.logging.error({
          event: `crud.menu_dish.${action}_error`,
          message: `Failed to ${action} menu dish`,
          context: { err }
        })
      }
      throw err
    }
  }
}
