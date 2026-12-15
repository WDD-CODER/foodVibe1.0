import { inject, Injectable } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { ClientDataService } from '@services/client-data.service'
import { SupplierDataService } from '@services/supplier-data.service'

/** One supplier line of a customer's file, as the screen cleaned it (plan 849). */
export interface SupplierImportRow {
  name: string
  contactPerson?: string
  phone?: string
  taxId?: string
  minOrderMov?: number
  leadTimeDays?: number
}

/** One client line of a customer's file. */
export interface ClientImportRow {
  name: string
  phone: string
  email?: string
  companyName?: string
  notes?: string
}

export interface CustomerImportResult {
  created: number
  skipped: number
  skippedRows: { name: string; reason: 'duplicate' | 'invalid' | 'existing' | 'bad_tax_id' }[]
}

/** Saves suppliers and clients from a file, up to 200 rows per request (owner or consultant). */
@Injectable({ providedIn: 'root' })
export class CustomerImportService {
  private readonly http_ = inject(HttpClient)
  private readonly supplierData_ = inject(SupplierDataService)
  private readonly clientData_ = inject(ClientDataService)

  async applySuppliers(rows: SupplierImportRow[], sourceFileId?: string): Promise<CustomerImportResult> {
    const result = await firstValueFrom(
      this.http_.post<CustomerImportResult>(`${environment.authApiUrl}${API.customerImport('suppliers')}`, {
        rows,
        ...(sourceFileId && { sourceFileId })
      })
    )
    await this.supplierData_.reloadFromStorage()
    return result
  }

  async applyClients(rows: ClientImportRow[], sourceFileId?: string): Promise<CustomerImportResult> {
    const result = await firstValueFrom(
      this.http_.post<CustomerImportResult>(`${environment.authApiUrl}${API.customerImport('clients')}`, {
        rows,
        ...(sourceFileId && { sourceFileId })
      })
    )
    await this.clientData_.reloadFromStorage()
    return result
  }
}
