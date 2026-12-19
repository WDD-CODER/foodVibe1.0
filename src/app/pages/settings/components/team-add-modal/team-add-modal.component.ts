import { ChangeDetectionStrategy, Component, computed, inject, output, signal, viewChild } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { TranslationService } from '@services/translation.service'
import { TeamService } from '../../services/team.service'
import { validatePassword, validateUsername } from 'src/app/core/utils/auth-validation.util'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/**
 * Plan 873: «הוסף בלי אימייל» as a real popup on `app-modal-shell`. The owner renders it inside `@if`
 * it adds the staff member itself and emits `closed` when done or cancelled.
 */
@Component({
  selector: 'app-team-add-modal',
  standalone: true,
  imports: [FormsModule, TranslatePipe, FormFieldComponent, ModalShellComponent, DisabledWhyDirective],
  templateUrl: './team-add-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamAddModalComponent {
  private readonly teamService = inject(TeamService)
  private readonly translation = inject(TranslationService)
  private readonly shell_ = viewChild.required(ModalShellComponent)

  readonly closed = output<void>()

  protected readonly name_ = signal('')
  /** Plan 948: the optional real name (up to 60 characters). */
  protected readonly displayName_ = signal('')
  protected readonly password_ = signal('')
  protected readonly isSaving_ = signal(false)
  /** Dictionary key of the last failed check, or null. */
  protected readonly errorKey_ = signal<string | null>(null)
  protected readonly hasChanges_ = computed(
    () => this.name_().trim() !== '' || this.displayName_().trim() !== '' || this.password_() !== ''
  )
  protected readonly saveWhy_ = computed(() => (this.isSaving_() ? this.translation.translate('why_busy') : null))

  async add(): Promise<void> {
    if (this.isSaving_()) return
    const name = this.name_().trim()
    const error = validateUsername(name) ?? validatePassword(this.password_(), name, '')
    if (error) {
      this.errorKey_.set(error)
      return
    }
    this.isSaving_.set(true)
    this.errorKey_.set(null)
    const displayName = this.displayName_().trim()
    const result = displayName
      ? await this.teamService.addStaff(name, this.password_(), displayName)
      : await this.teamService.addStaff(name, this.password_())
    this.isSaving_.set(false)
    if (!result.ok) {
      this.errorKey_.set(result.errorKey)
      return
    }
    this.closed.emit()
  }

  protected cancel(): void {
    void this.shell_().requestClose()
  }
}
