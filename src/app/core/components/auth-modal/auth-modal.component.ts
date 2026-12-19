import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { AuthModalService } from '@services/auth-modal.service'
import { UserService } from '@services/user.service'
import { PasswordResetService } from '@services/password-reset.service'
import { TranslationService } from '@services/translation.service'
import { CloudinaryService } from '@services/cloudinary.service'
import { environment } from '../../../../environments/environment'
import { validateUsername, validateEmail, validatePassword } from '../../utils/auth-validation.util'
import { forgotRequested_ } from './forgot-request'
import { type AuthAction, authMessageFor, fillAuthMessage } from '../../utils/auth-messages.util'
import { take } from 'rxjs/operators'
import { NAME_MAX_LENGTH } from '@schemas/base.schema'
import { BUSINESS_KINDS, type BusinessKind } from '@schemas/modules-pure'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { TermsModalComponent } from '../terms-modal/terms-modal.component'

@Component({
  selector: 'app-auth-modal',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, TranslatePipe, ModalShellComponent, TermsModalComponent],
  templateUrl: './auth-modal.component.html',
  styleUrl: './auth-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthModalComponent {
  protected readonly modalService = inject(AuthModalService)
  private readonly userService = inject(UserService)
  private readonly passwordReset = inject(PasswordResetService)
  private readonly router = inject(Router)
  private readonly cloudinary = inject(CloudinaryService)
  private readonly cdr = inject(ChangeDetectorRef)
  private readonly translation = inject(TranslationService)

  protected nameInput = viewChild<ElementRef>('nameInput')
  protected forgotInput = viewChild<ElementRef>('forgotInput')

  constructor() {
    effect(() => {
      const forgotAsked = forgotRequested_()
      if (this.modalService.isOpen()) {
        untracked(() => {
          if (forgotAsked) {
            forgotRequested_.set(false)
            this.openForgot()
          } else this._showSignOutReason()
        })
        setTimeout(() => this.nameInput()?.nativeElement.focus(), 0)
      }
    })
  }

  /** Plan 870: the reason the last session ended shows once, when the window opens for sign-in. */
  private _showSignOutReason(): void {
    const code = this.userService.consumeSignOutReason()
    if (!code || this.isSignUp) return
    this._setMessage(authMessageFor(code, 'signed-out'))
  }

  private _setMessage(msg: { key: string; params: Record<string, string | number>; action?: AuthAction }): void {
    this.errorKey.set(msg.key)
    this.errorParams_.set(msg.params)
    this.messageAction_.set(msg.action ? { key: msg.key, action: msg.action } : null)
  }

  /** The error line's text with its values (`{minutes}`, `{tries}`) filled in. */
  protected errorText(): string {
    const key = this.errorKey()
    return key ? fillAuthMessage(this.translation.translate(key), this.errorParams_()) : ''
  }

  /** True for a message that came from the factory for a sign-in answer (its own `auth_msg_` text). */
  protected isServerMessage_ = computed(() => this.errorKey()?.startsWith('auth_msg_') === true)

  protected actionLabelKey(action: AuthAction): string {
    switch (action) {
      case 'forgot-password':
        return 'forgot_password'
      case 'sign-in-instead':
        return 'auth_action_sign_in_instead'
      case 'sign-up':
        return 'auth_action_sign_up'
      case 'retry':
        return 'auth_action_retry'
      case 'request-new-link':
        return 'auth_action_new_link'
    }
  }

  /** The message's button: forgot-password view, sign-in / sign-up with the typed name kept, or a resubmit. */
  protected runAction(action: AuthAction): void {
    const typedName = this.name
    switch (action) {
      case 'forgot-password':
      case 'request-new-link':
        this.openForgot()
        return
      case 'sign-in-instead':
        this.switchMode('sign-in')
        this.name = typedName
        return
      case 'sign-up':
        this.switchMode('sign-up')
        this.name = typedName
        return
      case 'retry':
        this.errorKey.set(null)
        this.onSubmit()
        return
    }
  }

  protected name = ''
  /** Plan 948: the optional real name typed at sign-up (up to 60 characters). */
  protected displayName = ''
  protected businessName = ''
  protected email = ''
  protected password = ''
  protected confirmPassword = ''
  protected imgPreview = signal<string | null>(null)
  protected isUploadingImage_ = signal(false)
  protected errorKey = signal<string | null>(null)
  /** Plan 870: the values and the button of the message in `errorKey` (from `authMessageFor`). */
  protected errorParams_ = signal<Record<string, string | number>>({})
  private messageAction_ = signal<{ key: string; action: AuthAction } | null>(null)
  /** The button belongs to the message it came with: it vanishes when the error line shows anything else. */
  protected errorAction_ = computed<AuthAction | null>(() => {
    const own = this.messageAction_()
    return own && own.key === this.errorKey() ? own.action : null
  })
  protected isSubmitting = signal(false)
  /** Plan 790: the body shows the forgot-password form / its fixed "link sent" message. */
  protected isForgot_ = signal(false)
  protected isForgotSent_ = signal(false)
  protected shouldShowPassword_ = signal(false)
  protected shouldShowConfirmPassword_ = signal(false)
  protected isNameTouched_ = signal(false)
  protected isEmailTouched_ = signal(false)
  protected isPasswordTouched_ = signal(false)
  protected isConfirmTouched_ = signal(false)
  /** Plan 584: the terms popup is open / the version the user read to the end and confirmed (null = not accepted). */
  protected isTermsOpen_ = signal(false)
  protected termsVersion_ = signal<string | null>(null)
  /** Plan 799: the optional business type chosen at sign-up (null = none; it grants nothing). */
  protected readonly businessKind_ = signal<BusinessKind | null>(null)
  protected readonly businessKinds = BUSINESS_KINDS

  protected readonly isDev = environment.localDev

  private imgCloudinaryUrl: string | null = null

  /** Preview of the name the server gives a business left unnamed: «העסק של <username>». */
  protected get businessNamePlaceholder(): string {
    const typed = this.name.trim() || this.translation.translate('username')
    return this.translation.translate('business_name_default').replace('{{name}}', typed)
  }

  protected get isSignUp(): boolean {
    return this.modalService.mode() === 'sign-up'
  }

  protected openForgot(): void {
    this.errorKey.set(null)
    this.isForgotSent_.set(false)
    this.isForgot_.set(true)
    setTimeout(() => this.forgotInput()?.nativeElement.focus(), 0)
  }

  protected backToSignIn(): void {
    this.isForgot_.set(false)
    this.isForgotSent_.set(false)
    this._reset(true)
  }

  protected async onForgotSubmit(): Promise<void> {
    if (this.isSubmitting()) return
    const emailErr = validateEmail(this.email)
    if (emailErr) {
      this.errorKey.set(emailErr)
      return
    }
    this.errorKey.set(null)
    this.isSubmitting.set(true)
    try {
      await this.passwordReset.requestLink(this.email)
      this.isForgotSent_.set(true)
    } catch (err) {
      this._setMessage(authMessageFor(err, 'sign-in'))
    } finally {
      this.isSubmitting.set(false)
      this.cdr.markForCheck()
    }
  }

  protected switchMode(mode: 'sign-in' | 'sign-up'): void {
    this.isForgot_.set(false)
    this.isForgotSent_.set(false)
    this.modalService.mode.set(mode)
    this._reset(true)
  }

  /** Pressing the chosen chip again clears the choice. */
  protected toggleKind(kind: BusinessKind): void {
    this.businessKind_.update((current) => (current === kind ? null : kind))
  }

  protected openTerms(): void {
    this.isTermsOpen_.set(true)
  }

  protected onTermsAccepted(version: string): void {
    this.termsVersion_.set(version)
    this.isTermsOpen_.set(false)
    if (this.errorKey() === 'terms_required') this.errorKey.set(null)
  }

  protected onTermsClosed(): void {
    this.isTermsOpen_.set(false)
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    this.errorKey.set(null)
    this.isUploadingImage_.set(true)
    this.cdr.markForCheck()
    this.cloudinary
      .upload(file)
      .pipe(take(1))
      .subscribe({
        next: (url) => {
          this.imgCloudinaryUrl = url
          this.imgPreview.set(url)
          this.isUploadingImage_.set(false)
          this.cdr.markForCheck()
        },
        error: () => {
          this.isUploadingImage_.set(false)
          this.errorKey.set('image_upload_failed')
          this.cdr.markForCheck()
        }
      })
  }

  protected onNameBlur(): void {
    if (!this.name.trim()) return
    this.isNameTouched_.set(true)
    const err = validateUsername(this.name)
    if (err) this.errorKey.set(err)
  }

  protected onEmailBlur(): void {
    this.isEmailTouched_.set(true)
    const err = validateEmail(this.email)
    if (err) this.errorKey.set(err)
  }

  protected onPasswordBlur(): void {
    this.isPasswordTouched_.set(true)
    if (!this.isSignUp) {
      if (!this.password.trim()) this.errorKey.set('password_required')
      return
    }
    const err = validatePassword(this.password, this.name, this.email)
    if (err) this.errorKey.set(err)
  }

  protected onConfirmBlur(): void {
    this.isConfirmTouched_.set(true)
    if (this.password !== this.confirmPassword) this.errorKey.set('passwords_do_not_match')
  }

  protected onSubmit(): void {
    if (this.isSubmitting() || this.isUploadingImage_()) return

    const nameErr = validateUsername(this.name)
    if (nameErr) {
      this.errorKey.set(nameErr)
      return
    }

    if (this.isSignUp) {
      const businessName = this.businessName.trim()
      if (businessName.length > NAME_MAX_LENGTH) {
        this.errorKey.set('business_name_too_long')
        return
      }

      const emailErr = validateEmail(this.email)
      if (emailErr) {
        this.errorKey.set(emailErr)
        return
      }

      const passwordErr = validatePassword(this.password, this.name, this.email)
      if (passwordErr) {
        this.errorKey.set(passwordErr)
        return
      }

      if (this.password !== this.confirmPassword) {
        this.errorKey.set('passwords_do_not_match')
        return
      }

      if (!this.termsVersion_()) {
        this.errorKey.set('terms_required')
        return
      }
    } else {
      if (!this.password.trim()) {
        this.errorKey.set('password_required')
        return
      }
    }

    this.errorKey.set(null)
    this.isSubmitting.set(true)

    if (this.isSignUp) {
      const kind = this.businessKind_()
      this.userService
        .signup(
          {
            name: this.name.trim(),
            displayName: this.displayName.trim() || undefined,
            email: this.email.trim(),
            imgUrl: this.imgCloudinaryUrl ?? undefined
          },
          this.password.trim(),
          this.businessName.trim(),
          this.termsVersion_()!,
          ...(kind ? [kind] : [])
        )
        .subscribe({
          next: () => this._onSuccess(),
          error: (err: Error) => this._onError(err)
        })
    } else {
      this.userService.login({ name: this.name.trim(), password: this.password.trim() }).subscribe({
        next: () => this._onSuccess(),
        error: (err: Error) => this._onError(err)
      })
    }
  }

  protected loginAsGuest(): void {
    this.errorKey.set(null)
    this.userService.loginAsGuestBackend().subscribe({
      next: () => this._onSuccess(),
      error: () => {
        this._reset()
        this.modalService.close()
      }
    })
  }

  protected onClose(): void {
    this._reset()
    this.modalService.close()
  }

  private _onSuccess(): void {
    this.isSubmitting.set(false)
    this._reset()
    const returnUrl = this.modalService.returnUrl()
    this.modalService.clearReturnUrl()
    this.modalService.close()
    if (returnUrl) this.router.navigateByUrl(returnUrl)
  }

  /** Plan 870: one factory turns the server's code into the message, its values and its button. */
  private _onError(err: unknown): void {
    this.isSubmitting.set(false)
    const msg = authMessageFor(err, this.isSignUp ? 'sign-up' : 'sign-in')
    if (msg.key === 'terms_required') this.termsVersion_.set(null)
    this._setMessage(msg)
  }

  private _reset(keepTerms = false): void {
    if (!keepTerms) {
      this.isForgot_.set(false)
      this.isForgotSent_.set(false)
    }
    if (!keepTerms) {
      this.termsVersion_.set(null)
      this.isTermsOpen_.set(false)
    }
    this.name = ''
    this.displayName = ''
    this.businessName = ''
    this.email = ''
    this.password = ''
    this.confirmPassword = ''
    this.shouldShowPassword_.set(false)
    this.shouldShowConfirmPassword_.set(false)
    this.imgCloudinaryUrl = null
    this.imgPreview.set(null)
    this.businessKind_.set(null)
    this.errorKey.set(null)
    this.isNameTouched_.set(false)
    this.isEmailTouched_.set(false)
    this.isPasswordTouched_.set(false)
    this.isConfirmTouched_.set(false)
  }
}
