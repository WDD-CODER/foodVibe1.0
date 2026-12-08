import { Injectable, Signal } from '@angular/core'
import type { Invoice } from '@schemas/entities'
import { BaseEntityDataService } from './base-entity-data.service'

/** Plan 628: the saved invoices (read-only; they are written by `product-import/apply`). The server trims a staff read. */
@Injectable({ providedIn: 'root' })
export class InvoiceDataService extends BaseEntityDataService<Invoice> {
  readonly allInvoices_: Signal<Invoice[]> = this.all_

  constructor() {
    super('invoices', false)
  }
}
