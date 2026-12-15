import { ChangeDetectionStrategy, Component, computed, inject, output, signal, viewChild } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { TranslationService } from '@services/translation.service'
import { TeamService } from '../../services/team.service'
import { validateEmail } from 'src/app/core/utils/auth-validation.util'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/**
 * Plan 873: «הזמן באימייל» as a real popup on `app-modal-shell` (centred, size steps, Escape, focus back to the opener).
 * The owner renders it inside `@if`; it sends the invite itself and emits `closed` when done or cancelled.
 */
@Component({
  selector: 'app-team-invite-modal',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    FormFieldComponent,
    ModalShellComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './team-invite-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamInviteModalComponent {
  private readonly teamService = inject(TeamService)
  private readonly translation = inject(TranslationService)
  private readonly shell_ = viewChild.required(ModalShellComponent)

  readonly closed = output<void>()

  protected readonly email_ = signal('')
  protected readonly isSending_ = signal(false)
  protected readonly errorKey_ = signal<string | null>(null)
  protected readonly hasChanges_ = computed(() => this.email_().trim() !== '')
  protected readonly sendWhy_ = computed(() => (this.isSending_() ? this.translation.translate('why_busy') : null))

  async send(): Promise<void> {
    if (this.isSending_()) return
    const error = validateEmail(this.email_())
    if (error) {
      this.errorKey_.set(error)
      return
    }
    this.isSending_.set(true)
    this.errorKey_.set(null)
    const result = await this.teamService.inviteStaff(this.email_())
    this.isSending_.set(false)
    if (!result.ok) {
      this.errorKey_.set(result.errorKey)
      return
    }
    this.closed.emit()
  }

  /** The popup's cancel button: the shell's discard question when an email was typed, then close. */
  protected cancel(): void {
    void this.shell_().requestClose()
  }
}
