import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import type { MonthPlan } from '@schemas/entities'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { currentMonthKey } from 'src/app/core/utils/month-key.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'

const REASON_MIN = 3
const REASON_MAX = 200

const dateOf = (at: number): string => new Date(at).toLocaleDateString('he-IL')

/**
 * Plan 868: the close bar of the monthly plan. An open month shows «סגירת חודש» (asks first, then emits); a closed month
 * shows when it closed, the reason box with «פתיחה מחדש» (blocked until the reason has 3 characters) and the history.
 * Plan 924: the confirm warns about a month that has not started, and a history row names who did it.
 * Controlled: the page calls the server and passes the stored month back in.
 */
@Component({
  selector: 'app-month-close-bar',
  standalone: true,
  imports: [FormsModule, TranslatePipe, DisabledWhyDirective, FormFieldComponent],
  templateUrl: './month-close-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MonthCloseBarComponent {
  // 1. INJECTED
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)

  // 2. INPUTS & OUTPUTS
  readonly month = input.required<MonthPlan>()
  /** The names (already translated) of the actuals still empty; the confirm lists them. */
  readonly missing = input<readonly string[]>([])
  readonly busy = input(false)
  readonly closeRequested = output<void>()
  readonly reopenRequested = output<string>()

  // 4. SIGNALS
  protected readonly reason_ = signal('')
  protected readonly reasonMax = REASON_MAX

  // 5. COMPUTED
  protected readonly isClosed_ = computed(() => this.month().status === 'closed')
  protected readonly closedLine_ = computed(() => {
    const at = this.month().closedAt
    return at === undefined ? '' : this.translation_.translate('mp_closed_on').replace('{{date}}', dateOf(at))
  })
  protected readonly reasonOk_ = computed(() => this.reason_().trim().length >= REASON_MIN)
  protected readonly reopenWhy_ = computed(() => {
    if (this.busy()) return this.translation_.translate('saving')
    return this.reasonOk_() ? null : this.translation_.translate('mp_reopen_reason_needed')
  })
  protected readonly closeWhy_ = computed(() => (this.busy() ? this.translation_.translate('saving') : null))
  protected readonly history_ = computed(() =>
    (this.month().history ?? []).map((row) => ({
      label: this.translation_.translate(row.action === 'closed' ? 'mp_history_closed' : 'mp_history_reopened'),
      date: dateOf(row.at),
      byName: row.byName ?? '',
      reason: row.reason ?? ''
    }))
  )

  // 6. METHODS
  protected async askClose(): Promise<void> {
    if (this.busy()) return
    const t = (key: string): string => this.translation_.translate(key)
    const missing = this.missing()
    const lines = [t('mp_close_confirm_body')]
    if (this.month().month > currentMonthKey()) lines.push(t('mp_close_confirm_future'))
    if (missing.length > 0) lines.push(t('mp_close_confirm_missing').replace('{{list}}', () => missing.join(', ')))
    const ok = await this.confirm_.open(lines.join('\n'), {
      headerKey: 'mp_close_confirm_title',
      saveLabel: 'mp_close_month'
    })
    if (ok) this.closeRequested.emit()
  }

  protected reopen(): void {
    if (this.busy() || !this.reasonOk_()) return
    this.reopenRequested.emit(this.reason_().trim())
    this.reason_.set('')
  }
}
