import { Injectable, inject } from '@angular/core'
import type { MenuEvent, PlanSnapshot } from '@models/menu-event.model'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { LoggingService } from '@services/logging.service'
import { PlanSnapshotService, type LivePlan } from '@services/plan-snapshot.service'
import { StockCountService } from '../../inventory/services/stock-count.service'

/**
 * Plan 925 — the one async place that builds an event's planning snapshot: it reads the counted stock first, so the
 * supplier rows equal the order cards (stock taken off). A refused or failed count read gives the full amounts.
 */
@Injectable({ providedIn: 'root' })
export class EventSnapshotService {
  private readonly stock_ = inject(StockCountService)
  private readonly snapshots_ = inject(PlanSnapshotService)
  private readonly logging_ = inject(LoggingService)

  async build(event: MenuEvent | Omit<MenuEvent, '_id'>, plan?: LivePlan): Promise<PlanSnapshot> {
    return this.snapshots_.buildFor(event, plan, await this.onHand_())
  }

  private async onHand_(): Promise<OnHandRow[]> {
    try {
      return await this.stock_.loadOnHand()
    } catch (err) {
      this.logging_.warn('plan snapshot: stock counts did not load, full amounts used', { error: String(err) })
      return []
    }
  }
}
