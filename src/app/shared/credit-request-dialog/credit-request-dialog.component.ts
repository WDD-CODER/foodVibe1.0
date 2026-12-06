import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { formatMoney, formatPct1 } from 'src/app/core/engine/rounding'
import { waLink } from 'src/app/core/utils/wa-link.util'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import {
  buildCreditRequestMessage,
  creditTotal,
  lineAmount,
  priceGap,
  type CreditLine,
  type CreditReference
} from './credit-request.util'

/**
 * Plan 857: a ready message to the supplier for the lines where he charged more than agreed, delivered fewer
 * units or delivered damaged ones. Builds text only; the owner sends it by WhatsApp or copies it. Nothing is saved.
 */
@Component({
  selector: 'app-credit-request-dialog',
  standalone: true,
  imports: [TranslatePipe, ModalShellComponent, DisabledWhyDirective],
  templateUrl: './credit-request-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CreditRequestDialogComponent {
  // 1. INJECTED
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  // 2. INPUTS / OUTPUTS
  readonly lines = input.required<CreditLine[]>()
  readonly supplierName = input.required<string>()
  readonly phone = input<string | null>(null)
  readonly business = input<string>('')
  readonly reference = input.required<CreditReference>()
  readonly dismissed = output<void>()

  // 3. SIGNALS & CONSTANTS
  /** Ids the owner unchecked (all lines start checked). */
  private readonly unchecked_ = signal<ReadonlySet<string>>(new Set())
  /** Quantities typed on price lines, by line id (text, so a half-typed number is kept). */
  private readonly typedQty_ = signal<Readonly<Record<string, string>>>({})
  private readonly box_ = viewChild<ElementRef<HTMLTextAreaElement>>('box')
  protected readonly formatMoney = formatMoney
  protected readonly formatPct1 = formatPct1
  protected readonly t_ = (key: string): string => this.translation_.translate(key)

  // 4. COMPUTED
  /** The lines with the typed quantity applied to a price line. */
  protected readonly rows_ = computed(() => {
    const typed = this.typedQty_()
    const unchecked = this.unchecked_()
    return this.lines().map((line) => {
      const text = typed[line.id]
      const qty = line.kind === 'price' && text !== undefined ? parseQty(text) : line.qty
      const withQty: CreditLine = { ...line, qty }
      return {
        line: withQty,
        checked: !unchecked.has(line.id),
        typed: text ?? (line.qty === null ? '' : String(line.qty)),
        gap: line.kind === 'price' ? priceGap(line.agreedPrice, line.chargedPrice) : null,
        amount: lineAmount(withQty)
      }
    })
  })
  private readonly checkedLines_ = computed(() =>
    this.rows_()
      .filter((r) => r.checked)
      .map((r) => r.line)
  )
  protected readonly message_ = computed(() =>
    buildCreditRequestMessage(
      { supplierName: this.supplierName(), business: this.business(), reference: this.reference() },
      this.checkedLines_(),
      this.t_
    )
  )
  protected readonly total_ = computed(() => creditTotal(this.checkedLines_()))
  protected readonly totalText_ = computed(() => {
    const { total, isPartial, hasAmount } = this.total_()
    if (!hasAmount) return ''
    return this.t_(isPartial ? 'credit_request_total_partial' : 'credit_request_total').replace(
      '{amount}',
      formatMoney(total)
    )
  })
  private readonly link_ = computed(() => waLink(this.phone(), this.message_()))
  protected readonly whatsappWhy_ = computed(() => {
    if (this.checkedLines_().length === 0) return this.t_('credit_request_no_lines')
    return this.link_() === null ? this.t_('credit_request_whatsapp_no_phone') : null
  })
  protected readonly copyWhy_ = computed(() =>
    this.checkedLines_().length === 0 ? this.t_('credit_request_no_lines') : null
  )

  // 5. METHODS
  protected toggle(id: string, checked: boolean): void {
    this.unchecked_.update((set) => {
      const next = new Set(set)
      if (checked) next.delete(id)
      else next.add(id)
      return next
    })
  }

  protected setQty(id: string, text: string): void {
    this.typedQty_.update((map) => ({ ...map, [id]: text }))
  }

  protected openWhatsApp(): void {
    const link = this.link_()
    if (this.whatsappWhy_() !== null || link === null) return
    window.open(link, '_blank', 'noopener')
  }

  protected async copy(): Promise<void> {
    if (this.copyWhy_() !== null) return
    try {
      await navigator.clipboard.writeText(this.message_())
    } catch {
      this.box_()?.nativeElement.select()
      this.userMsg_.onSetErrorMsg(this.t_('credit_request_copy_failed'))
      return
    }
    this.userMsg_.onSetSuccessMsg(this.t_('credit_request_copied'))
  }
}

function parseQty(text: string): number | null {
  const n = Number(text.trim())
  return text.trim() !== '' && Number.isFinite(n) && n > 0 && n <= 1_000_000 ? n : null
}
