import { Injectable, inject } from '@angular/core'
import { Supplier } from '@models/supplier.model'
import { SupplierDataService } from './supplier-data.service'
import { UserMsgService } from './user-msg.service'
import { LoggingService } from './logging.service'
import { TranslationService } from './translation.service'
import { TranslationKeyModalService, isTranslationKeyResult } from './translation-key-modal.service'
import { AddItemModalService } from './add-item-modal.service'
import { KitchenStateService } from './kitchen-state.service'
import { PermissionService } from './permission.service'
import { refusalShownToUser } from '@utils/server-refusal.util'

@Injectable({ providedIn: 'root' })
export class AddSupplierFlowService {
  private supplierDataService = inject(SupplierDataService)
  private userMsgService = inject(UserMsgService)
  private logging = inject(LoggingService)
  private translationService = inject(TranslationService)
  private translationKeyModal = inject(TranslationKeyModalService)
  private addItemModal = inject(AddItemModalService)
  private kitchenState = inject(KitchenStateService)
  private permission = inject(PermissionService)

  /** prefillName: the supplier name the chef already typed in the dropdown (add-option rule W). */
  async open(prefillName?: string): Promise<Supplier | null> {
    // Plan 918: staff add no suppliers; say so instead of opening a window that cannot be saved.
    const lock = this.permission.lockReason('create', { type: 'suppliers' })
    if (lock) {
      this.userMsgService.onSetErrorMsg(this.translationService.translate(lock))
      return null
    }
    const nameHebrew = await this.addItemModal.open({
      title: 'add_supplier',
      label: 'supplier',
      saveLabel: 'save_supplier',
      initialValue: prefillName?.trim() || undefined
    })
    if (!nameHebrew?.trim()) return null

    // Plan 641: a name that is already a supplier picks the existing one; nothing is saved.
    const typed = nameHebrew.trim().toLowerCase()
    const existing = this.kitchenState.suppliers_().find((s) => s.nameHebrew.trim().toLowerCase() === typed)
    if (existing) {
      this.userMsgService.onSetSuccessMsg(
        this.translationService.translate('supplier_exists_selected').replace('{name}', existing.nameHebrew)
      )
      return existing
    }

    if (!this.translationService.isHebrewLabelDuplicate(nameHebrew)) {
      const result = await this.translationKeyModal.open(nameHebrew, 'supplier')
      if (!isTranslationKeyResult(result)) return null
      this.translationService.updateDictionary(result.englishKey, result.hebrewLabel)
    }

    try {
      const saved = await this.supplierDataService.addSupplier({
        nameHebrew: nameHebrew,
        minOrderMov: 0,
        leadTimeDays: 0,
        deliveryDays: []
      })
      this.userMsgService.onSetSuccessMsg(
        this.translationService.translate('supplier_added').replace('{name}', nameHebrew)
      )
      return saved
    } catch (err) {
      this.logging.error({ event: 'crud.suppliers.add_error', message: 'Supplier add error', context: { err } })
      if (!refusalShownToUser(err)) {
        this.userMsgService.onSetErrorMsg(this.translationService.translate('supplier_add_error'))
      }
      return null
    }
  }
}
