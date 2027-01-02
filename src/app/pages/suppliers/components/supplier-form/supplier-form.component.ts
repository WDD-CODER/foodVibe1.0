import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { CommonModule } from '@angular/common'
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
  type AbstractControl,
  type ValidationErrors
} from '@angular/forms'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { duplicateEntityNameValidator } from 'src/app/core/validators/item.validators'
import { SupplierDataService } from '@services/supplier-data.service'
import { LoggingService } from '@services/logging.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { ReturnToService } from '@services/return-to.service'
import { Supplier } from '@models/supplier.model'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { refusalShownToUser, serverFieldErrors } from '@utils/server-refusal.util'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import type { PendingChangesComponent } from 'src/app/core/guards/pending-changes.guard'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { pageNameKey } from 'src/app/shared/page-header/page-name.util'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { PermissionService } from '@services/permission.service'

const DAY_KEYS = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']
const LIST_URL = '/suppliers/list'
/** Plan 855: one address, no spaces (the server checks the same shape). */
const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

function emailValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim()
  return value === '' || EMAIL_SHAPE.test(value) ? null : { email: true }
}

/** Routed add/edit page for /suppliers/add and /suppliers/edit/:id (edit hydrates from supplierResolver). */
@Component({
  selector: 'app-supplier-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
    TranslatePipe,
    SourceFileButtonComponent,
    FormFieldComponent,
    SelectOnFocusDirective,
    PageHeaderComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './supplier-form.component.html',
  styleUrl: './supplier-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupplierFormComponent implements OnInit, PendingChangesComponent {
  private readonly fb = inject(FormBuilder)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly supplierData = inject(SupplierDataService)
  private readonly destroyRef = inject(DestroyRef)
  private readonly logging = inject(LoggingService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly requireAuth = inject(RequireAuthService)
  private readonly returnTo = inject(ReturnToService)
  private readonly permission = inject(PermissionService)

  /** The page the back button returns to, named above the title. */
  protected readonly backPageKey_ = pageNameKey(this.returnTo.backUrl(this.route, LIST_URL)) ?? 'back'

  /** Plan 918: staff read a supplier but never save one: the fields are read-only and the save button says why. */
  protected readonly readOnly_ = computed(() => this.permission.isLockedForStaff('edit', { type: 'suppliers' }))
  protected supplierForm_!: FormGroup
  /** Set once saved, so the guard does not ask after a successful save. */
  isSubmitted = false
  private readonly unsaved_ = useUnsavedChanges({
    form: () => this.supplierForm_,
    isSubmitted: () => this.isSubmitted
  })
  protected isEditMode_ = signal(false)
  /** Plan 885: the file this supplier was imported from. */
  protected readonly sourceFileId_ = signal<string | null>(null)
  private readonly saving = useSavingState()
  protected readonly isSaving_ = this.saving.isSaving_
  protected dayKeys = DAY_KEYS
  protected validationErrors_ = signal<Record<string, string>>({})

  protected get deliveryDaysArray(): FormArray {
    return this.supplierForm_?.get('deliveryDays') as FormArray
  }

  ngOnInit(): void {
    this.buildForm()
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      const supplier = data['supplier'] as Supplier | null | undefined
      if (supplier) {
        this.isEditMode_.set(true)
        this.sourceFileId_.set(supplier.sourceFileId ?? null)
        this.hydrateForm(supplier)
      }
      if (this.readOnly_()) this.supplierForm_.disable({ emitEvent: false })
      this.unsaved_.markSaved()
    })
  }

  hasRealChanges(): boolean {
    return this.unsaved_.hasChanges()
  }

  private get routeSupplier(): Supplier | undefined {
    return (this.route.snapshot.data['supplier'] as Supplier | null | undefined) ?? undefined
  }

  private buildForm(): void {
    const daysArray = this.fb.array(Array.from({ length: 7 }, () => this.fb.control(false)))
    this.supplierForm_ = this.fb.group({
      nameHebrew: [
        '',
        [
          Validators.required,
          duplicateEntityNameValidator(
            () => this.supplierData.allSuppliers_(),
            () => (this.isEditMode_() ? (this.routeSupplier?._id ?? null) : null)
          )
        ]
      ],
      contactPerson: [''],
      phone: [''],
      email: ['', [emailValidator]],
      orderCutoffTime: [''],
      deliveryDays: daysArray,
      minOrderMov: [0, [Validators.required, Validators.min(0)]],
      leadTimeDays: [0, [Validators.required, Validators.min(0)]]
    })
  }

  private hydrateForm(s: Supplier): void {
    const days = s.deliveryDays ?? []
    const dayControls = this.deliveryDaysArray
    for (let i = 0; i < 7; i++) {
      dayControls.at(i).setValue(days.includes(i))
    }
    this.supplierForm_.patchValue({
      nameHebrew: s.nameHebrew ?? '',
      contactPerson: s.contactPerson ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      orderCutoffTime: s.orderCutoffTime ?? '',
      minOrderMov: s.minOrderMov ?? 0,
      leadTimeDays: s.leadTimeDays ?? 0
    })
  }

  /** Error key under the name field: duplicate name (after leaving the field) or required. */
  protected nameError(): string | null {
    const ctrl = this.supplierForm_.get('nameHebrew')
    if (ctrl?.errors?.['duplicateName'] && ctrl.touched) return 'duplicate_supplier_name'
    return this.validationErrors_()['nameHebrew'] || null
  }

  /** Error key under the email field once the person left it (or tried to save). */
  protected emailError(): string | null {
    const ctrl = this.supplierForm_.get('email')
    if (ctrl?.errors?.['email'] && ctrl.touched) return 'supplier_email_invalid'
    return this.validationErrors_()['email'] || null
  }

  private validateForm_(): boolean {
    const errors: Record<string, string> = {}
    const val = this.supplierForm_.getRawValue()
    if (!val.nameHebrew?.trim()) errors['nameHebrew'] = 'field_name_required'
    if (emailValidator(this.supplierForm_.get('email') as AbstractControl)) errors['email'] = 'supplier_email_invalid'
    this.validationErrors_.set(errors)
    return Object.keys(errors).length === 0
  }

  protected async onSubmit(): Promise<void> {
    const payload = await this.persist_()
    if (!payload) return
    const isAdd = !this.isEditMode_()
    if (isAdd) {
      this.userMsg.onSetSuccessMsg(this.translation.translate('supplier_added').replace('{name}', payload.nameHebrew))
    }
    // Plan 782: the page that sent the person here gets them back.
    if (this.returnTo.backUrl(this.route, LIST_URL) !== LIST_URL) {
      void this.returnTo.goBack(this.route, LIST_URL)
      return
    }
    if (!isAdd) {
      this.router.navigate([LIST_URL])
      return
    }
    // The list restores its last filters from sessionStorage, which can hide a brand-new
    // supplier (no delivery days, no linked products). A URL search wins over them.
    this.router.navigate([LIST_URL], { queryParams: { q: payload.nameHebrew } })
  }

  /** The leave question's «שמור ועזוב»: saves, then lets the pending navigation go on (no second navigation here). */
  async saveAndWait(): Promise<boolean> {
    return (await this.persist_()) !== null
  }

  /** Validates and saves; returns what was saved, or null when nothing was (invalid, no sign-in, failed). */
  private async persist_(): Promise<{ nameHebrew: string } | null> {
    if (!this.requireAuth.requireAuth()) return null
    if (!this.validateForm_()) {
      this.supplierForm_.markAllAsTouched()
      this.userMsg.onSetErrorMsg(this.translation.translate('form_has_errors'))
      return null
    }
    if (this.supplierForm_.invalid || this.isSaving_()) return null
    const raw = this.supplierForm_.getRawValue()
    const deliveryDays: number[] = []
    this.deliveryDaysArray.controls.forEach((c, i) => {
      if (c.value) deliveryDays.push(i)
    })
    const payload = {
      nameHebrew: raw.nameHebrew,
      contactPerson: raw.contactPerson || undefined,
      phone: raw.phone || undefined,
      email: String(raw.email ?? '').trim() || undefined,
      orderCutoffTime: raw.orderCutoffTime || undefined,
      deliveryDays,
      minOrderMov: Number(raw.minOrderMov) || 0,
      leadTimeDays: Number(raw.leadTimeDays) || 0
    }
    let request: Promise<unknown>
    if (this.isEditMode_()) {
      const supplier = this.routeSupplier
      if (!supplier) return null
      request = this.supplierData.updateSupplier({ ...supplier, ...payload })
    } else {
      request = this.supplierData.addSupplier(payload)
    }
    this.saving.setSaving(true)
    try {
      await request
      this.isSubmitted = true
      return payload
    } catch (e) {
      this.logging.error({ event: 'supplier.save_error', message: 'Supplier save failed', context: { err: e } })
      // Plan 540: mark the refused name; the interceptor toasted a server refusal, any other failure gets one here.
      this.validationErrors_.update((cur) => ({ ...cur, ...serverFieldErrors(e, { nameHebrew: 'nameHebrew' }) }))
      if (!refusalShownToUser(e)) this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
      return null
    } finally {
      this.saving.setSaving(false)
    }
  }

  protected onCancel(): void {
    void this.returnTo.goBack(this.route, LIST_URL)
  }
}
