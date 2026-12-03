import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { AuthModalService } from '@services/auth-modal.service'
import { PasswordResetService } from '@services/password-reset.service'
import { validatePassword } from 'src/app/core/utils/auth-validation.util'

/** Plan 790: the page the emailed reset link opens (`/reset-password#token=...`). A bare, public page. */
@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, TranslatePipe, FormFieldComponent],
  templateUrl: './reset-password.page.html',
  styleUrl: './reset-password.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ResetPasswordPage {
  private readonly doc = inject(DOCUMENT)
  private readonly resetService = inject(PasswordResetService)
  private readonly authModal = inject(AuthModalService)

  private readonly token_: string

  protected password = ''
  protected confirmPassword = ''
  protected shouldShowPassword_ = signal(false)
  protected shouldShowConfirm_ = signal(false)
  protected isSaving_ = signal(false)
  protected isDone_ = signal(false)
  protected isLinkInvalid_ = signal(false)
  protected passwordErrorKey_ = signal<string | null>(null)
  protected confirmErrorKey_ = signal<string | null>(null)
  protected formErrorKey_ = signal<string | null>(null)

  constructor() {
    const win = this.doc.defaultView
    const hash = win?.location.hash ?? ''
    this.token_ = new URLSearchParams(hash.replace(/^#/, '')).get('token') ?? ''
    // The token never stays in the address bar.
    if (hash) win?.history.replaceState(null, '', win.location.pathname + win.location.search)
    if (!this.token_) this.isLinkInvalid_.set(true)
  }

  protected async onSubmit(): Promise<void> {
    if (this.isSaving_()) return
    const passwordErr = validatePassword(this.password, '', '')
    this.passwordErrorKey_.set(passwordErr)
    this.confirmErrorKey_.set(!passwordErr && this.password !== this.confirmPassword ? 'passwords_do_not_match' : null)
    this.formErrorKey_.set(null)
    if (passwordErr || this.confirmErrorKey_()) return

    this.isSaving_.set(true)
    try {
      await this.resetService.setNewPassword(this.token_, this.password.trim())
      this.password = ''
      this.confirmPassword = ''
      this.isDone_.set(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message === 'RESET_LINK_INVALID') this.isLinkInvalid_.set(true)
      else if (message === 'RATE_LIMITED') this.formErrorKey_.set('rate_limited')
      else this.formErrorKey_.set('server_error')
    } finally {
      this.isSaving_.set(false)
    }
  }

  protected openSignIn(): void {
    this.authModal.open('sign-in')
  }
}
