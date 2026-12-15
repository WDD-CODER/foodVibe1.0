import { Injectable, signal } from '@angular/core'
import type { BusinessKind, ModuleKey } from '@schemas/modules-pure'
import { ModalController } from '@services/modal-controller'

/** What the dialog opens on: one row of the platform table. */
export interface PlatformBusinessTarget {
  businessId: string
  name: string
  modules: ModuleKey[]
  /** Plan 799: the business type; when absent the dialog reads it from the platform table row. */
  businessKind?: BusinessKind | null
  aiPrivate: boolean
  aiMonthlyTokenCap: number | null
  aiTokensThisMonth: number
  aiMonthlyCalls: number | null
  aiCallsThisMonth: number
  /** `null` = unlimited invoice scans. */
  aiMonthlyScans: number | null
  aiScansThisMonth: number
  aiScanTokensThisMonth: number
}

/** Plan 620: opens the platform admin's modules, AI cap and private-mode dialog; resolves `true` when a change was saved. */
@Injectable({ providedIn: 'root' })
export class PlatformBusinessDialogService {
  private readonly controller_ = new ModalController<boolean>(false)
  private readonly target_ = signal<PlatformBusinessTarget | null>(null)

  readonly isOpen_ = this.controller_.isOpen_
  readonly current_ = this.target_.asReadonly()

  open(target: PlatformBusinessTarget): Promise<boolean> {
    this.target_.set(target)
    return this.controller_.open()
  }

  close(saved = false): void {
    this.controller_.close(saved)
  }
}
