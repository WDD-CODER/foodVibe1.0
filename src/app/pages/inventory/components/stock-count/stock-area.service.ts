import { computed, Injectable } from '@angular/core'
import { BaseEntityDataService } from '@services/base-entity-data.service'
import type { StockArea, StockAreaCadence } from '@schemas/entities/stock-area.schema'

const ENTITY = 'stockAreas'

/** What the areas dialog saves; no `_id` means a new area. */
export interface StockAreaDraft {
  _id?: string
  name: string
  productIds: string[]
  cadence?: StockAreaCadence
}

/** Plan 863: the browser's one client of the `stockAreas` collection (generic data API). */
@Injectable({ providedIn: 'root' })
export class StockAreaService extends BaseEntityDataService<StockArea> {
  /** By creation time: the chips keep their place when an area is renamed. */
  readonly areasSorted_ = computed(() => [...this.all_()].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)))

  constructor() {
    super(ENTITY, false, { errorEvent: 'crud.stock_area.hydrate_error', errorMessage: 'Failed to load stock areas' })
  }

  async saveArea(draft: StockAreaDraft): Promise<StockArea> {
    const { _id, name, productIds, cadence } = draft
    if (!_id) {
      const body = { name, productIds, ...(cadence && { cadence }) } as StockArea
      const created = await this.storage.post<StockArea>(ENTITY, body)
      this.updateItems((items) => [...items, created])
      return created
    }
    const stored = this.currentItems().find((a) => a._id === _id)
    // The server keeps a field the body does not name: `cadence: null` removes the rhythm.
    const next = { ...stored, _id, name, productIds, cadence: cadence ?? null } as unknown as StockArea
    const saved = await this.storage.put<StockArea>(ENTITY, next)
    this.updateItems((items) => items.map((a) => (a._id === _id ? saved : a)))
    return saved
  }

  async removeArea(id: string): Promise<void> {
    await this.storage.remove(ENTITY, id)
    this.updateItems((items) => items.filter((a) => a._id !== id))
  }
}
