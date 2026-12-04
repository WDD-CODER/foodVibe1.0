import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { TranslationService } from '@services/translation.service'
import { forgotRequested_ } from 'src/app/core/components/auth-modal/forgot-request'
import { type AuthMessage, authMessageFor, fillAuthMessage } from 'src/app/core/utils/auth-messages.util'
import { DOCUMENT } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { AuthCardComponent } from 'src/app/shared/auth-card/auth-card.component'
import { AuthModalService } from '@services/auth-modal.service'
import { PasswordResetService } from '@services/password-reset.service'
import { validatePassword } from 'src/app/core/utils/auth-validation.util'

/** Plan 790: the page the emailed reset link opens (`/reset-password#token=...`). A public page inside the auth card. */
@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    FormFieldComponent,
    AuthCardComponent,
    DisabledWhyDirective
  ],
  templateUrl: './reset-password.page.html',
  styleUrl: './reset-password.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ResetPasswordPage {
  private readonly doc = inject(DOCUMENT)
  private readonly resetService = inject(PasswordResetService)
  private readonly authModal = inject(AuthModalService)
  private readonly translation = inject(TranslationService)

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
  /** Plan 870: the failure of the save, from `authMessageFor` (a text with its values). */
  protected formMessage_ = signal<AuthMessage | null>(null)
  protected formErrorText_ = computed(() => {
    const msg = this.formMessage_()
    return msg ? fillAuthMessage(this.translation.translate(msg.key), msg.params) : ''
  })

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
    this.formMessage_.set(null)
    if (passwordErr || this.confirmErrorKey_()) return

    this.isSaving_.set(true)
    try {
      await this.resetService.setNewPassword(this.token_, this.password.trim())
      this.password = ''
      this.confirmPassword = ''
      this.isDone_.set(true)
    } catch (err) {
      const msg = authMessageFor(err, 'reset')
      if (msg.action === 'request-new-link') this.isLinkInvalid_.set(true)
      else this.formMessage_.set(msg)
    } finally {
      this.isSaving_.set(false)
    }
  }

  protected openSignIn(): void {
    this.authModal.open('sign-in')
  }

  /** Plan 870: an old link's next step — the sign-in window opens on its forgot-password view. */
  protected requestNewLink(): void {
    forgotRequested_.set(true)
    this.authModal.open('sign-in')
  }
}
