import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { firstValueFrom } from 'rxjs'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TermsModalComponent } from 'src/app/core/components/terms-modal/terms-modal.component'
import { UserService } from '@services/user.service'
import { API } from '@services/http-storage.adapter'
import { validatePassword, validateUsername } from 'src/app/core/utils/auth-validation.util'
import { environment } from '../../../environments/environment'

type JoinState = 'loading' | 'ready' | 'invalid' | 'expired' | 'failed'

/** Plan 802: the page the emailed invitation link opens (`/join/:token`). A bare, public page. */
@Component({
  selector: 'app-join-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    FormFieldComponent,
    LoaderComponent,
    TermsModalComponent,
    DisabledWhyDirective
  ],
  templateUrl: './join.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class JoinPage {
  private readonly http = inject(HttpClient)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly userService = inject(UserService)

  private readonly token_ = this.route.snapshot.paramMap.get('token') ?? ''

  protected name = ''
  protected password = ''
  protected confirmPassword = ''
  protected state_ = signal<JoinState>('loading')
  protected businessName_ = signal('')
  protected email_ = signal('')
  protected isSaving_ = signal(false)
  protected isTermsOpen_ = signal(false)
  protected termsVersion_ = signal<string | null>(null)
  protected nameErrorKey_ = signal<string | null>(null)
  protected passwordErrorKey_ = signal<string | null>(null)
  protected confirmErrorKey_ = signal<string | null>(null)
  protected termsErrorKey_ = signal<string | null>(null)
  protected formErrorKey_ = signal<string | null>(null)

  constructor() {
    void this.loadPreview()
  }

  protected async loadPreview(): Promise<void> {
    this.state_.set('loading')
    try {
      const preview = await firstValueFrom(
        this.http.get<{ businessName: string; email: string }>(
          `${environment.authApiUrl}${API.auth('invite/' + encodeURIComponent(this.token_))}`,
          { withCredentials: true }
        )
      )
      this.businessName_.set(preview.businessName)
      this.email_.set(preview.email)
      this.state_.set('ready')
    } catch (err) {
      const code = errorCode(err)
      if (code === 'INVITE_INVALID') this.state_.set('invalid')
      else if (code === 'INVITE_EXPIRED') this.state_.set('expired')
      else this.state_.set('failed')
    }
  }

  protected async onSubmit(): Promise<void> {
    if (this.isSaving_()) return
    const nameErr = validateUsername(this.name)
    const passwordErr = validatePassword(this.password, this.name, this.email_())
    this.nameErrorKey_.set(nameErr)
    this.passwordErrorKey_.set(passwordErr)
    this.confirmErrorKey_.set(!passwordErr && this.password !== this.confirmPassword ? 'passwords_do_not_match' : null)
    this.termsErrorKey_.set(this.termsVersion_() === null ? 'terms_required' : null)
    this.formErrorKey_.set(null)
    if (nameErr || passwordErr || this.confirmErrorKey_() || this.termsErrorKey_()) return

    this.isSaving_.set(true)
    try {
      // acceptInvite hashes the password in the browser, exactly as sign-up does.
      await firstValueFrom(
        this.userService.acceptInvite(
          this.token_,
          this.name.trim(),
          this.password.trim(),
          this.termsVersion_() as string
        )
      )
      this.password = ''
      this.confirmPassword = ''
      await this.router.navigateByUrl('/dashboard')
    } catch (err) {
      const code = errorCode(err)
      if (code === 'USERNAME_TAKEN') this.nameErrorKey_.set('username_taken')
      else if (code === 'TERMS_NOT_ACCEPTED') {
        this.termsVersion_.set(null)
        this.termsErrorKey_.set('terms_required')
      } else if (code === 'INVITE_INVALID') this.state_.set('invalid')
      else if (code === 'INVITE_EXPIRED') this.state_.set('expired')
      else this.formErrorKey_.set('server_error')
    } finally {
      this.isSaving_.set(false)
    }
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

/** The server's error code from an HTTP error or an Error whose message is the code. */
function errorCode(err: unknown): string {
  if (err instanceof HttpErrorResponse) return typeof err.error?.error === 'string' ? err.error.error : ''
  return err instanceof Error ? err.message : ''
}
