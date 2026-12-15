import { ChangeDetectionStrategy, Component, computed, input, model, output, viewChild } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { formatMoney } from 'src/app/core/engine/rounding'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** The add row of the supplier dropdown (plan 890). */
const ADD_SUPPLIER = '__add_supplier__'

/** Plan 891: several strips show at once in the batch review, so each gets its own field ids. */
let nextStripId = 1

/** Plan 628: supplier, date and number of the invoice the owner is about to save, above the preview table. */
@Component({
  selector: 'app-invoice-header-strip',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    CustomSelectComponent,
    DateFieldComponent,
    FormFieldComponent,
    SourceFileButtonComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './invoice-header-strip.component.html',
  styleUrl: './invoice-header-strip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoiceHeaderStripComponent {
  readonly supplierId = model<string>('')
  readonly invoiceDate = model<string>('')
  readonly invoiceNumber = model<string>('')
  readonly supplierOptions = input.required<{ value: string; label: string }[]>()
  /** The supplier name as printed on the invoice. */
  readonly printedSupplierName = input<string | null>(null)
  /** True when the chosen supplier is the one the read picked. */
  readonly isSuggested = input(false)
  readonly taxId = input<string | null>(null)
  readonly vatIncluded = input<boolean | null>(null)
  readonly isSupplierMissing = input(false)
  /** Only while the caller's own action runs (saving); a control that is off for another reason gets `disabledWhy`. */
  readonly disabled = input(false)
  /** Why the fields cannot be changed (translated); each of them says it. null = they can. */
  readonly disabledWhy = input<string | null>(null)
  /** Plan 881: what the reader found, and whether it read the document as a credit note (the owner can change it). */
  readonly total = input<number | null>(null)
  readonly vatAmount = input<number | null>(null)
  readonly readAsCredit = input(false)
  readonly isCreditNote = model(false)
  readonly fileId = input<string | null>(null)
  /** The printed supplier is not in the list, so it can be added from here. */
  readonly canAddSupplier = input(false)
  /** The name to add: the printed one (the tag) or the one typed in the field; '' for the plain add row. */
  readonly addSupplier = output<string>()

  protected readonly formatMoney = formatMoney
  private readonly stripId_ = nextStripId++
  protected readonly dateId_ = `invoice-date-input-${this.stripId_}`
  protected readonly numberId_ = `invoice-number-input-${this.stripId_}`
  protected readonly addSupplierValue = ADD_SUPPLIER
  private readonly supplierSelect_ = viewChild(CustomSelectComponent)
  protected readonly selectOptions_ = computed(() => [
    ...this.supplierOptions(),
    { value: ADD_SUPPLIER, label: 'add_supplier' }
  ])
  /** The printed name stands in the field while the business has no such supplier and none is chosen. */
  protected readonly unknownName_ = computed(() => (this.canAddSupplier() ? this.printedSupplierName() : null))

  /** The add row is not a supplier: the field goes back to what it held. */
  protected onSupplierPicked(value: string): void {
    if (value === ADD_SUPPLIER) this.supplierSelect_()?.writeValue(this.supplierId())
    else this.supplierId.set(value)
  }

  /** While the save runs the mark stays as it was sent. */
  protected toggleCredit(event: Event): void {
    const box = event.target as HTMLInputElement
    if (this.disabled() || this.disabledWhy()) box.checked = this.isCreditNote()
    else this.isCreditNote.set(box.checked)
  }
}
