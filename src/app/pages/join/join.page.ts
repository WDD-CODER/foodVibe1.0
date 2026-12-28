import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { TranslationService } from '@services/translation.service'
import { AuthError, authMessageFor, fillAuthMessage } from 'src/app/core/utils/auth-messages.util'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { firstValueFrom } from 'rxjs'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { AuthCardComponent } from 'src/app/shared/auth-card/auth-card.component'
import { AuthModalService } from '@services/auth-modal.service'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TermsModalComponent } from 'src/app/core/components/terms-modal/terms-modal.component'
import { UserService } from '@services/user.service'
import { API } from '@services/http-storage.adapter'
import { validateEmail, validatePassword, validateUsername } from 'src/app/core/utils/auth-validation.util'
import { environment } from '../../../environments/environment'

type JoinState = 'loading' | 'ready' | 'invalid' | 'expired' | 'failed'

/**
 * Plan 802: the page the emailed invitation link opens (`/join/:token`). A public page: the welcome card of a new staff
 * member, or (ADR 0041) of the person who becomes the owner of a kitchen prepared for them, who also picks the email.
 */
@Component({
  selector: 'app-join-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    FormFieldComponent,
    LoaderComponent,
    AuthCardComponent,
    TermsModalComponent,
    DisabledWhyDirective
  ],
  templateUrl: './join.page.html',
  styleUrl: './join.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class JoinPage {
  private readonly http = inject(HttpClient)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly userService = inject(UserService)
  private readonly translation = inject(TranslationService)
  private readonly authModal = inject(AuthModalService)

  private readonly token_ = this.route.snapshot.paramMap.get('token') ?? ''

  protected name = ''
  protected password = ''
  protected confirmPassword = ''
  protected state_ = signal<JoinState>('loading')
  protected businessName_ = signal('')
  protected email_ = signal('')
  protected ownerName_ = signal('')
  /** ADR 0041: the link makes its reader the owner of a prepared kitchen. */
  protected isOwnerLink_ = signal(false)
  protected isSaving_ = signal(false)
  protected isTermsOpen_ = signal(false)
  protected termsVersion_ = signal<string | null>(null)
  protected emailErrorKey_ = signal<string | null>(null)
  protected nameErrorKey_ = signal<string | null>(null)
  protected passwordErrorKey_ = signal<string | null>(null)
  protected confirmErrorKey_ = signal<string | null>(null)
  protected termsErrorKey_ = signal<string | null>(null)
  /** Plan 870: the failure of the save as a finished text (from `authMessageFor`, values filled in). */
  protected formErrorText_ = signal('')
  /** Plan 870 (P1): the name of a person already signed in, who must sign out before joining as someone new. */
  protected signedInName_ = computed(() => this.userService.user_?.()?.name ?? null)
  protected signedInText_ = computed(() =>
    fillAuthMessage(this.translation.translate('auth_msg_join_signed_in'), { name: this.signedInName_() ?? '' })
  )

  /** Plan 873: the invalid / expired / failed message of the card (the app's error look). */
  protected errorText_ = computed(() => {
    const key = { invalid: 'join_dead_link', expired: 'join_dead_link', failed: 'server_error' }[
      this.state_() as string
    ]
    return key ? this.translation.translate(key) : ''
  })
  protected errorTestId_ = computed(() => 'join-' + this.state_())
  protected greetingText_ = computed(() =>
    fillAuthMessage(this.translation.translate('join_welcome_title'), { business: this.businessName_() })
  )
  protected invitedByText_ = computed(() =>
    this.isOwnerLink_()
      ? this.translation.translate('join_owner_intro')
      : this.ownerName_()
        ? fillAuthMessage(this.translation.translate('join_welcome_invited_by'), { owner: this.ownerName_() })
        : ''
  )

  /** The three lines under the greeting: what waits inside. */
  protected pointKeys_ = computed(() => {
    const prefix = this.isOwnerLink_() ? 'join_owner_line_' : 'join_welcome_line_'
    return [1, 2, 3].map((n) => prefix + n)
  })

  constructor() {
    void this.loadPreview()
  }

  protected async loadPreview(): Promise<void> {
    this.state_.set('loading')
    try {
      const preview = await firstValueFrom(
        this.http.get<{ businessName: string; email?: string; ownerName?: string | null; role?: 'owner' }>(
          `${environment.authApiUrl}${API.auth('invite/' + encodeURIComponent(this.token_))}`,
          { withCredentials: true }
        )
      )
      this.businessName_.set(preview.businessName)
      this.isOwnerLink_.set(preview.role === 'owner')
      this.email_.set(preview.email ?? '')
      this.ownerName_.set(preview.ownerName ?? '')
      this.state_.set('ready')
    } catch (err) {
      const code = AuthError.from(err).code
      if (code === 'INVITE_INVALID') this.state_.set('invalid')
      else if (code === 'INVITE_EXPIRED') this.state_.set('expired')
      else this.state_.set('failed')
    }
  }

  protected async onSubmit(): Promise<void> {
    if (this.isSaving_()) return
    const emailErr = this.isOwnerLink_() ? validateEmail(this.email_()) : null
    const nameErr = validateUsername(this.name)
    const passwordErr = validatePassword(this.password, this.name, this.email_())
    this.emailErrorKey_.set(emailErr)
    this.nameErrorKey_.set(nameErr)
    this.passwordErrorKey_.set(passwordErr)
    this.confirmErrorKey_.set(!passwordErr && this.password !== this.confirmPassword ? 'passwords_do_not_match' : null)
    this.termsErrorKey_.set(this.termsVersion_() === null ? 'terms_required' : null)
    this.formErrorText_.set('')
    if (emailErr || nameErr || passwordErr || this.confirmErrorKey_() || this.termsErrorKey_()) return

    this.isSaving_.set(true)
    try {
      // acceptInvite hashes the password in the browser, exactly as sign-up does.
      await firstValueFrom(
        this.userService.acceptInvite(
          this.token_,
          this.name.trim(),
          this.password.trim(),
          this.termsVersion_() as string,
          ...(this.isOwnerLink_() ? [this.email_().trim()] : [])
        )
      )
      this.password = ''
      this.confirmPassword = ''
      await this.router.navigateByUrl('/dashboard')
    } catch (err) {
      const code = AuthError.from(err).code
      const msg = authMessageFor(err, 'invite')
      if (code === 'USERNAME_TAKEN' || code === 'INVALID_USERNAME') this.nameErrorKey_.set(msg.key)
      else if (this.isOwnerLink_() && (code === 'EMAIL_TAKEN' || code === 'INVALID_EMAIL'))
        this.emailErrorKey_.set(msg.key)
      else if (code === 'TERMS_NOT_ACCEPTED') {
        this.termsVersion_.set(null)
        this.termsErrorKey_.set('terms_required')
      } else if (code === 'INVITE_INVALID') this.state_.set('invalid')
      else if (code === 'INVITE_EXPIRED') this.state_.set('expired')
      else this.formErrorText_.set(fillAuthMessage(this.translation.translate(msg.key), msg.params))
    } finally {
      this.isSaving_.set(false)
    }
  }

  /** A signed-out person's way on from a dead link: the sign-in window. */
  protected openSignIn(): void {
    this.authModal.open('sign-in')
  }

  protected signOutHere(): void {
    this.userService.logout().subscribe()
  }

  protected openTerms(): void {
    this.isTermsOpen_.set(true)
  }

  protected onTermsAccepted(version: string): void {
    this.termsVersion_.set(version)
    this.termsErrorKey_.set(null)
    this.isTermsOpen_.set(false)
  }

  protected onTermsClosed(): void {
    this.isTermsOpen_.set(false)
  }
}
