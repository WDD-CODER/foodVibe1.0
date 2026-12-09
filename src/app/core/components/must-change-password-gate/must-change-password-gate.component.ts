import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TermsService } from '../../services/terms.service'
import { TranslationService } from '../../services/translation.service'
import { UserService } from '../../services/user.service'
import { type AuthMessage, authMessageFor, fillAuthMessage } from '../../utils/auth-messages.util'
import { validatePassword } from '../../utils/auth-validation.util'

/** The id of the local dev guest and of nobody else (server/routes/auth.js POST /guest). */
const DEV_GUEST_ID = 'dev-guest'

/**
 * Plan 886: a person whose password the owner typed (`mustChangePassword`) chooses their own, right after the terms.
 * The popup cannot be skipped: closing it signs the person out.
 */
@Component({
  selector: 'app-must-change-password-gate',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe, ModalShellComponent, FormFieldComponent, DisabledWhyDirective],
  templateUrl: './must-change-password-gate.component.html',
  styleUrl: './must-change-password-gate.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MustChangePasswordGateComponent {
  private readonly userService_ = inject(UserService)
  private readonly termsService_ = inject(TermsService)
  private readonly translation_ = inject(TranslationService)

  private readonly termsVersion_ = signal<string | null>(null)
  protected readonly password_ = signal('')
  protected readonly confirm_ = signal('')
  protected readonly isPasswordShown_ = signal(false)
  protected readonly isConfirmShown_ = signal(false)
  protected readonly isSaving_ = signal(false)
  /** The field errors show only after a try to save. */
  protected readonly hasTried_ = signal(false)
  private readonly formMessage_ = signal<AuthMessage | null>(null)

  private readonly firstField_ = viewChild<ElementRef<HTMLInputElement>>('first')

  /** The id of the signed-in person who still has the owner's password, else null. */
  private readonly flaggedId_ = computed(() => {
    const user = this.userService_.user_()
    return user && user._id !== DEV_GUEST_ID && user.mustChangePassword === true ? (user._id ?? null) : null
  })

  protected readonly isVisible_ = computed(() => {
    const version = this.termsVersion_()
    if (this.flaggedId_() === null || version === null) return false
    return this.userService_.user_()?.termsAcceptedVersion === version
  })

  private readonly passwordRule_ = computed(() => validatePassword(this.password_(), '', ''))
  private readonly confirmRule_ = computed(() =>
    this.password_() === this.confirm_() ? null : 'passwords_do_not_match'
  )
  protected readonly passwordError_ = computed(() => (this.hasTried_() ? this.passwordRule_() : null))
  protected readonly confirmError_ = computed(() =>
    this.hasTried_() && !this.passwordRule_() ? this.confirmRule_() : null
  )
  /** Why the save button cannot be pressed (a dictionary key); null when it can. */
  protected readonly saveWhy_ = computed<string | null>(() =>
    this.isSaving_() ? 'why_busy' : (this.passwordRule_() ?? this.confirmRule_())
  )
  protected readonly formErrorText_ = computed(() => {
    const msg = this.formMessage_()
    return msg ? fillAuthMessage(this.translation_.translate(msg.key), msg.params) : ''
  })

  constructor() {
    effect(() => {
      const id = this.flaggedId_()
      untracked(() => {
        // Another person, or none: nothing typed stays behind.
        this.reset_()
        if (id === null) return
        this.termsService_.load().subscribe({
          next: (terms) => this.termsVersion_.set(terms.version),
          error: () => this.termsVersion_.set(null)
        })
      })
    })
    effect(() => this.firstField_()?.nativeElement.focus())
  }

  /** Close, Escape or a click outside: the person cannot skip the choice, so this signs out. */
  protected onClosed(): void {
    if (this.isSaving_()) return
    this.userService_.logout().subscribe()
  }

  protected onSubmit(event: Event): void {
    event.preventDefault()
    if (this.isSaving_()) return
    this.hasTried_.set(true)
    this.formMessage_.set(null)
    if (this.passwordRule_() || this.confirmRule_()) return

    this.isSaving_.set(true)
    this.userService_.setOwnPassword(this.password_()).subscribe({
      next: () => this.isSaving_.set(false),
      error: (err: unknown) => {
        this.isSaving_.set(false)
        this.formMessage_.set(authMessageFor(err, 'reset'))
      }
    })
  }

  private reset_(): void {
    this.password_.set('')
    this.confirm_.set('')
    this.hasTried_.set(false)
    this.isSaving_.set(false)
    this.formMessage_.set(null)
  }
}
