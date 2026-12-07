import { computed, Injectable, Signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from 'src/app/core/services/base-entity-data.service'
import type { StockArea } from '@schemas/entities/stock-area.schema'

const ENTITY = 'stockAreas'

/** What a save sends: the server merges an update, so a removed rhythm is sent as `null`, not left out. */
export type StockAreaSave = Pick<StockArea, 'name' | 'productIds'> &
  Partial<Omit<StockArea, 'cadence'>> & { cadence?: StockArea['cadence'] | null }

/** Plan 863: the browser's one client of the `stockAreas` collection (storage areas of the kitchen). */
@Injectable({ providedIn: 'root' })
export class StockAreaService extends BaseEntityDataService<StockArea> {
  readonly areas_: Signal<StockArea[]> = this.all_
  /** Oldest first: a stable chip order. */
  readonly areasSorted_ = computed(() =>
    [...this.all_()].sort((a, b) => a.createdAt - b.createdAt || a._id.localeCompare(b._id))
  )

  constructor() {
    // Deferred: the count page loads it and shows a quiet message when it fails.
    super(ENTITY, false, { errorEvent: 'crud.stock_area.hydrate_error', errorMessage: 'Failed to load stock areas' })
  }

  /** Creates the area (no `_id`) or updates it. An update clears the rhythm only with `cadence: null`. */
  async saveArea(area: StockAreaSave): Promise<StockArea> {
    try {
      if (area._id) {
        const saved = await this.storage.put<StockArea>(ENTITY, area as StockArea)
        this.updateItems((items) => items.map((a) => (a._id === saved._id ? saved : a)))
        return saved
      }
      const saved = await this.storage.post<StockArea>(ENTITY, area as StockArea)
      this.updateItems((items) => [...items, saved])
      return saved
    } catch (err) {
      this.logError_(err)
      throw err
    }
  }

  /** Deletes the area. An area that is already gone (404, e.g. deleted in another tab) counts as deleted. */
  async removeArea(id: string): Promise<void> {
    try {
      await this.storage.remove(ENTITY, id)
    } catch (err) {
      if (!(err instanceof HttpErrorResponse && err.status === 404)) {
        this.logError_(err)
        throw err
      }
    }
    this.updateItems((items) => items.filter((a) => a._id !== id))
  }

  private logError_(err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({ event: 'crud.stock_area.save_error', message: 'Failed to save stock area', context: { err } })
  }
}
