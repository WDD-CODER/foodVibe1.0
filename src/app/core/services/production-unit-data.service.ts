import { Injectable, Signal } from '@angular/core'
import { ResolveFn } from '@angular/router'
import { inject } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { NewProductionUnit, ProductionUnit } from '../models/production-unit.model'
import { BaseEntityDataService } from './base-entity-data.service'

const ENTITY = 'productionUnits'

/**
 * Plan 850: the business's production units (events bought and prepped together). Loads on `ensureLoaded()` only
 * a failed load is remembered (`loadFailed_`) so the page can show a retry. A failed write throws.
 */
@Injectable({ providedIn: 'root' })
export class ProductionUnitDataService extends BaseEntityDataService<ProductionUnit> {
  /** Domain alias for the base-class signal. */
  readonly allUnits_: Signal<ProductionUnit[]> = this.all_

  constructor() {
    super(ENTITY, false, {
      errorEvent: 'crud.production_unit.load_error',
      errorMessage: 'Failed to load production units'
    })
  }

  async add(unit: NewProductionUnit): Promise<ProductionUnit> {
    try {
      const saved = await this.storage.post<ProductionUnit>(ENTITY, unit as ProductionUnit)
      this.updateItems((list) => [...list, saved])
      this.logging.info({
        event: 'crud.production_unit.create',
        message: 'Production unit created',
        context: { entityType: ENTITY, id: saved._id }
      })
      return saved
    } catch (err) {
      this.logFailure('crud.production_unit.create_error', 'Failed to add production unit', err)
      throw err
    }
  }

  /** Takes the whole unit. */
  async update(unit: ProductionUnit): Promise<ProductionUnit> {
    try {
      const updated = await this.storage.put<ProductionUnit>(ENTITY, unit)
      this.updateItems((list) => list.map((u) => (u._id === updated._id ? updated : u)))
      return updated
    } catch (err) {
      this.logFailure('crud.production_unit.update_error', 'Failed to update production unit', err)
      throw err
    }
  }

  async remove(_id: string): Promise<void> {
    try {
      await this.storage.remove(ENTITY, _id)
      this.updateItems((list) => list.filter((u) => u._id !== _id))
      this.logging.info({
        event: 'crud.production_unit.delete',
        message: 'Production unit deleted',
        context: { entityType: ENTITY, id: _id }
      })
    } catch (err) {
      this.logFailure('crud.production_unit.delete_error', 'Failed to delete production unit', err)
      throw err
    }
  }

  /** A signed-out answer (401) is handled by the auth interceptor, so it is not logged here. */
  private logFailure(event: string, message: string, err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({ event, message, context: { err } })
  }
}

/** The units are loaded (or known to have failed) before the page renders. */
export const productionUnitsEnsureLoadedResolver: ResolveFn<boolean> = () => {
  return inject(ProductionUnitDataService)
    .ensureLoaded()
    .then(() => true)
}
