import { ComponentFixture, TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { provideRouter } from '@angular/router'
import { AuthError } from '../../utils/auth-messages.util'
import { of, throwError } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { AuthModalComponent } from './auth-modal.component'
import { AuthModalService } from '@services/auth-modal.service'
import { UserService } from '@services/user.service'
import { PasswordResetService } from '@services/password-reset.service'
import { CloudinaryService } from '@services/cloudinary.service'
import { TranslationService } from '@services/translation.service'

type Internals = {
  name: string
  email: string
  password: string
  confirmPassword: string
  businessName: string
  errorKey: () => string | null
  termsVersion_: { (): string | null; set: (v: string | null) => void }
  onTermsAccepted: (v: string) => void
  onSubmit: () => void
}

describe('AuthModalComponent (business name and block messages)', () => {
  let fixture: ComponentFixture<AuthModalComponent>
  let c: Internals
  let userService: jasmine.SpyObj<UserService>

  beforeEach(async () => {
    userService = jasmine.createSpyObj<UserService>('UserService', [
      'signup',
      'login',
      'loginAsGuestBackend',
      'consumeSignOutReason'
    ])
    userService.consumeSignOutReason.and.returnValue(null)
    await TestBed.configureTestingModule({
      imports: [AuthModalComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: UserService, useValue: userService },
        { provide: CloudinaryService, useValue: {} },
        { provide: PasswordResetService, useValue: {} },
        {
          provide: TranslationService,
          useValue: {
            translate: (k: string) =>
              k === 'business_name_default'
                ? 'Biz of {{name}}'
                : k === 'auth_msg_wrong_password'
                  ? 'wrong {tries}'
                  : k === 'auth_msg_locked'
                    ? 'locked {time} {minutes}'
                    : k
          }
        }
      ]
    }).compileComponents()
    TestBed.inject(AuthModalService).open('sign-up')
    fixture = TestBed.createComponent(AuthModalComponent)
    fixture.detectChanges()
    c = fixture.componentInstance as unknown as Internals
    c.name = 'neo'
    c.email = 'neo@x.com'
    c.password = 'Password1'
    c.confirmPassword = 'Password1'
    c.termsVersion_.set('v-test')
  })

  it('shows the business name field in sign-up mode only', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('#auth-business-name')).not.toBeNull()
    expect(host.querySelector('#auth-business-name')?.getAttribute('maxlength')).toBe('200')
    TestBed.inject(AuthModalService).mode.set('sign-in')
    fixture.detectChanges()
    expect(host.querySelector('#auth-business-name')).toBeNull()
  })

  it('an empty business name sends the sign-up request with an empty string and shows no error', () => {
    userService.signup.and.returnValue(of({ name: 'neo', email: 'neo@x.com' }))
    c.businessName = '   '
    c.onSubmit()
    expect(c.errorKey()).toBeNull()
    expect(userService.signup).toHaveBeenCalledWith(
      jasmine.objectContaining({ name: 'neo' }),
      'Password1',
      '',
      'v-test'
    )
  })

  it('the business name box is not required and its placeholder follows the typed username', () => {
    const host: HTMLElement = fixture.nativeElement
    const input = host.querySelector('#auth-business-name') as HTMLInputElement
    const typeUsername = (text: string): void => {
      const nameBox = host.querySelector('#auth-name') as HTMLInputElement
      nameBox.value = text
      nameBox.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    expect(input.required).toBeFalse()
    typeUsername('chef472')
    expect(input.placeholder).toBe('Biz of chef472')
    typeUsername('')
    expect(input.placeholder).toBe('Biz of username')
    expect(host.querySelector('[data-testid="business-name-hint"]')).not.toBeNull()
  })

  it('the staff hint shows in sign-up and not in sign-in', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('[data-testid="signup-staff-hint"]')).not.toBeNull()
    TestBed.inject(AuthModalService).mode.set('sign-in')
    fixture.detectChanges()
    expect(host.querySelector('[data-testid="signup-staff-hint"]')).toBeNull()
  })

  it('201 characters -> business_name_too_long and no request', () => {
    c.businessName = 'x'.repeat(201)
    c.onSubmit()
    expect(c.errorKey()).toBe('business_name_too_long')
    expect(userService.signup).not.toHaveBeenCalled()
  })

  it('sends the trimmed business name to signup', () => {
    userService.signup.and.returnValue(of({ name: 'neo', email: 'neo@x.com' }))
    c.businessName = '  מטבח בדיקה '
    c.onSubmit()
    expect(userService.signup).toHaveBeenCalledWith(
      jasmine.objectContaining({ name: 'neo', email: 'neo@x.com' }),
      'Password1',
      'מטבח בדיקה',
      'v-test'
    )
  })

  it('plan 799: four unselected type chips; the choice reaches signup; pressing it again clears it', () => {
    const host: HTMLElement = fixture.nativeElement
    const chip = (kind: string) => host.querySelector(`[data-testid="auth-kind-${kind}"]`) as HTMLInputElement
    for (const kind of ['private_chef', 'catering', 'restaurant', 'combined']) {
      expect(chip(kind).checked).toBeFalse()
    }
    userService.signup.and.returnValue(of({ name: 'neo', email: 'neo@x.com' }))
    chip('restaurant').click()
    fixture.detectChanges()
    expect(chip('restaurant').checked).toBeTrue()
    chip('restaurant').click()
    fixture.detectChanges()
    expect(chip('restaurant').checked).toBeFalse()
    chip('restaurant').click()
    fixture.detectChanges()
    c.onSubmit()
    expect(userService.signup).toHaveBeenCalledWith(
      jasmine.objectContaining({ name: 'neo' }),
      'Password1',
      '',
      'v-test',
      'restaurant'
    )
  })

  it('plan 799: no type chosen sends no type field', () => {
    userService.signup.and.returnValue(of({ name: 'neo', email: 'neo@x.com' }))
    c.onSubmit()
    expect(userService.signup.calls.mostRecent().args.length).toBe(4)
  })

  it('sign-up submit without accepting the terms shows terms_required and calls no signup', () => {
    c.termsVersion_.set(null)
    c.onSubmit()
    expect(c.errorKey()).toBe('terms_required')
    expect(userService.signup).not.toHaveBeenCalled()
  })

  it('after accepting, signup is called with the version; the box shows checked', () => {
    c.termsVersion_.set(null)
    userService.signup.and.returnValue(of({ name: 'neo', email: 'neo@x.com' }))
    c.onTermsAccepted('v-9')
    fixture.detectChanges()
    const box = (fixture.nativeElement as HTMLElement).querySelector('#auth-terms-box') as HTMLInputElement
    expect(box.checked).toBeTrue()
    expect(box.disabled).toBeTrue()
    c.onSubmit()
    expect(userService.signup).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'neo' }), 'Password1', '', 'v-9')
  })

  it('TERMS_NOT_ACCEPTED from the server -> terms_required and the box is unchecked', () => {
    userService.signup.and.returnValue(throwError(() => new Error('TERMS_NOT_ACCEPTED')))
    c.onSubmit()
    expect(c.errorKey()).toBe('terms_required')
    expect(c.termsVersion_()).toBeNull()
  })

  it('maps the server business-name error', () => {
    userService.signup.and.returnValue(throwError(() => new Error('BUSINESS_NAME_REQUIRED')))
    c.businessName = 'x'
    c.onSubmit()
    expect(c.errorKey()).toBe('business_name_required')
  })

  const signInWith = (code: string): string | null => {
    TestBed.inject(AuthModalService).mode.set('sign-in')
    userService.login.and.returnValue(throwError(() => new Error(code)))
    c.name = 'neo'
    c.password = 'Password1'
    c.onSubmit()
    return c.errorKey()
  }

  it('Error NO_BUSINESS -> no_business', () => {
    expect(signInWith('NO_BUSINESS')).toBe('no_business')
  })

  it('Error USER_REMOVED -> user_removed', () => {
    expect(signInWith('USER_REMOVED')).toBe('user_removed')
  })

  describe('plan 870: one message per case, with its button', () => {
    type Msgs = Internals & { runAction: (a: string) => void; isForgot_: () => boolean }
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement
    const message = (): string => host().querySelector('[data-testid="auth-message"]')?.textContent?.trim() ?? ''
    const actionButton = (): HTMLButtonElement | null =>
      host().querySelector('[data-testid="auth-action"]') as HTMLButtonElement | null
    const failSignIn = (error: unknown): void => {
      TestBed.inject(AuthModalService).mode.set('sign-in')
      userService.login.and.returnValue(throwError(() => error))
      c.name = 'neo'
      c.password = 'Password1'
      c.onSubmit()
      fixture.detectChanges()
    }
    const httpError = (status: number, error: object) => new HttpErrorResponse({ status, error })

    it('an unknown name says so and offers sign-up', () => {
      failSignIn(httpError(401, { error: 'UNKNOWN_USER' }))
      expect(message()).toBe('auth_msg_unknown_user')
      expect(actionButton()?.textContent?.trim()).toBe('auth_action_sign_up')
    })

    it('a wrong password says how many tries are left', () => {
      failSignIn(httpError(401, { error: 'WRONG_PASSWORD', triesLeft: 3 }))
      expect(message()).toBe('wrong 3')
      expect(actionButton()).toBeNull()
    })

    it('a locked account says until when and offers forgot password', () => {
      const retryAt = Date.now() + 10 * 60_000
      failSignIn(httpError(423, { error: 'ACCOUNT_LOCKED', retryAt }))
      expect(message()).toMatch(/^locked \d\d:\d\d 10$/)
      expect(actionButton()?.textContent?.trim()).toBe('forgot_password')
      actionButton()!.click()
      fixture.detectChanges()
      expect((fixture.componentInstance as unknown as Msgs).isForgot_()).toBeTrue()
    })

    it('an account with no password says to ask the owner', () => {
      failSignIn(httpError(401, { error: 'NO_PASSWORD_SET' }))
      expect(message()).toBe('auth_msg_no_password')
    })

    it('offline says so and the retry button sends the sign-in again', () => {
      failSignIn(new HttpErrorResponse({ status: 0 }))
      expect(message()).toBe('auth_msg_no_connection')
      expect(actionButton()?.textContent?.trim()).toBe('auth_action_retry')
      userService.login.calls.reset()
      userService.login.and.returnValue(of({ _id: 'u', name: 'neo', email: '' }))
      actionButton()!.click()
      expect(userService.login).toHaveBeenCalledTimes(1)
    })

    it('a taken name offers sign in instead and keeps the name', () => {
      userService.signup.and.returnValue(throwError(() => httpError(409, { error: 'USERNAME_TAKEN' })))
      c.onSubmit()
      fixture.detectChanges()
      expect(actionButton()?.textContent?.trim()).toBe('auth_action_sign_in_instead')
      actionButton()!.click()
      fixture.detectChanges()
      expect(TestBed.inject(AuthModalService).mode()).toBe('sign-in')
      expect(c.name).toBe('neo')
    })

    it('a taken email offers forgot password', () => {
      userService.signup.and.returnValue(throwError(() => httpError(409, { error: 'EMAIL_TAKEN' })))
      c.onSubmit()
      fixture.detectChanges()
      expect(c.errorKey()).toBe('email_taken')
      expect(actionButton()?.textContent?.trim()).toBe('forgot_password')
    })

    it('the signed-out reason shows once when the window opens, then is gone', () => {
      const modal = TestBed.inject(AuthModalService)
      const win = fixture.componentInstance as unknown as { onClose: () => void }
      win.onClose()
      fixture.detectChanges()
      userService.consumeSignOutReason.calls.reset()
      userService.consumeSignOutReason.and.returnValues('SESSION_ENDED', null)
      modal.open('sign-in')
      fixture.detectChanges()
      expect(c.errorKey()).toBe('auth_msg_signed_out_everywhere')
      expect(userService.consumeSignOutReason).toHaveBeenCalledTimes(1)
      win.onClose()
      fixture.detectChanges()
      modal.open('sign-in')
      fixture.detectChanges()
      expect(c.errorKey()).toBeNull()
    })
  })

  it('opens with the mark, the name and the heading for each mode', () => {
    const brand = (): HTMLElement =>
      (fixture.nativeElement as HTMLElement).ownerDocument.querySelector('[data-testid="auth-brand"]') as HTMLElement
    expect(brand().querySelector('img')).not.toBeNull()
    expect(brand().textContent).toContain('foodCo')
    expect(brand().querySelector('h2')?.textContent?.trim()).toBe('welcome_start')
    TestBed.inject(AuthModalService).mode.set('sign-in')
    fixture.detectChanges()
    expect(brand().querySelector('h2')?.textContent?.trim()).toBe('welcome_back')
  })

  it('shows the forgot link in sign-in mode only', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('[data-testid="forgot-link"]')).toBeNull()
    TestBed.inject(AuthModalService).mode.set('sign-in')
    fixture.detectChanges()
    expect(host.querySelector('[data-testid="forgot-link"]')).not.toBeNull()
  })

  describe('forgot form', () => {
    type Forgot = Internals & { openForgot: () => void; backToSignIn: () => void; onForgotSubmit: () => Promise<void> }
    let reset: jasmine.SpyObj<PasswordResetService>
    let f: Forgot
    beforeEach(() => {
      reset = jasmine.createSpyObj<PasswordResetService>('PasswordResetService', ['requestLink'])
      TestBed.inject(AuthModalService).mode.set('sign-in')
      f = fixture.componentInstance as unknown as Forgot
      ;(f as unknown as { passwordReset: unknown }).passwordReset = reset
      f.openForgot()
      fixture.detectChanges()
    })

    it('sends nothing for an invalid email', async () => {
      f.email = 'nope'
      await f.onForgotSubmit()
      expect(reset.requestLink).not.toHaveBeenCalled()
      expect(f.errorKey()).toBe('email_invalid')
    })

    it('shows the fixed message after sending', async () => {
      reset.requestLink.and.resolveTo()
      f.email = 'a@b.co'
      await f.onForgotSubmit()
      fixture.detectChanges()
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="forgot-sent"]')?.textContent
      ).toContain('forgot_password_sent')
    })

    it('maps a 429 to the rate-limit message and a server fault to the server-down message', async () => {
      f.email = 'a@b.co'
      reset.requestLink.and.rejectWith(new AuthError('RATE_LIMITED', 429, undefined, undefined, 7))
      await f.onForgotSubmit()
      expect(f.errorKey()).toBe('auth_msg_rate_limited')
      reset.requestLink.and.rejectWith(new AuthError('SERVER_DOWN', 500))
      await f.onForgotSubmit()
      expect(f.errorKey()).toBe('auth_msg_server_down')
    })

    it('back to sign-in returns to the normal form', () => {
      f.backToSignIn()
      fixture.detectChanges()
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="forgot-form"]')).toBeNull()
    })
  })
})
