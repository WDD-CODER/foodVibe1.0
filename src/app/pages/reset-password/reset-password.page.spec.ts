import { TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { ResetPasswordPage } from './reset-password.page'
import { AuthError } from 'src/app/core/utils/auth-messages.util'
import { forgotRequested_ } from 'src/app/core/components/auth-modal/forgot-request'
import { PasswordResetService } from '@services/password-reset.service'
import { AuthModalService } from '@services/auth-modal.service'
import { TranslationService } from '@services/translation.service'

type Internals = {
  password: string
  confirmPassword: string
  onSubmit: () => Promise<void>
  isDone_: () => boolean
  isLinkInvalid_: () => boolean
  formMessage_: () => { key: string; params: Record<string, string | number> } | null
  passwordErrorKey_: () => string | null
  confirmErrorKey_: () => string | null
}

function setup(hash: string, service: Partial<PasswordResetService>) {
  const replaceState = spyOn(window.history, 'replaceState').and.callThrough()
  window.history.replaceState(null, '', window.location.pathname + window.location.search + hash)
  replaceState.calls.reset()
  TestBed.configureTestingModule({
    imports: [ResetPasswordPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
    providers: [
      { provide: PasswordResetService, useValue: service },
      { provide: TranslationService, useValue: { translate: (k: string) => k } }
    ]
  })
  const fixture = TestBed.createComponent(ResetPasswordPage)
  fixture.detectChanges()
  return { fixture, c: fixture.componentInstance as unknown as Internals, replaceState }
}

describe('ResetPasswordPage', () => {
  it('shows the invalid-link message when there is no token', () => {
    const { c } = setup('', {})
    expect(c.isLinkInvalid_()).toBeTrue()
  })

  it('reads the token and removes the fragment from the address bar', async () => {
    const setNewPassword = jasmine.createSpy('setNewPassword').and.resolveTo()
    const { c, replaceState } = setup('#token=abc123', { setNewPassword })
    expect(replaceState).toHaveBeenCalled()
    expect(window.location.hash).toBe('')
    c.password = 'Password1'
    c.confirmPassword = 'Password1'
    await c.onSubmit()
    expect(setNewPassword).toHaveBeenCalledWith('abc123', 'Password1')
    expect(c.isDone_()).toBeTrue()
  })

  it('sends nothing when the password is invalid or the two differ', async () => {
    const setNewPassword = jasmine.createSpy('setNewPassword').and.resolveTo()
    const { c } = setup('#token=abc', { setNewPassword })
    c.password = 'short'
    c.confirmPassword = 'short'
    await c.onSubmit()
    expect(c.passwordErrorKey_()).toBe('password_too_short')
    c.password = 'Password1'
    c.confirmPassword = 'Password2'
    await c.onSubmit()
    expect(c.confirmErrorKey_()).toBe('passwords_do_not_match')
    expect(setNewPassword).not.toHaveBeenCalled()
  })

  it('maps the service errors', async () => {
    const setNewPassword = jasmine.createSpy('setNewPassword')
    const { c } = setup('#token=abc', { setNewPassword })
    c.password = 'Password1'
    c.confirmPassword = 'Password1'
    setNewPassword.and.rejectWith(new AuthError('RATE_LIMITED', 429, undefined, undefined, 9))
    await c.onSubmit()
    expect(c.formMessage_()).toEqual({ key: 'auth_msg_rate_limited', params: { minutes: 9 } })
    expect(c.password).toBe('Password1')
    setNewPassword.and.rejectWith(new AuthError('SERVER_DOWN', 500))
    await c.onSubmit()
    expect(c.formMessage_()?.key).toBe('auth_msg_server_down')
    setNewPassword.and.rejectWith(new AuthError('RESET_LINK_INVALID', 400))
    await c.onSubmit()
    expect(c.isLinkInvalid_()).toBeTrue()
  })

  it('plan 870: an old link offers a new one, which opens the sign-in window on its forgot view', () => {
    const { c, fixture } = setup('', {})
    fixture.detectChanges()
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="reset-new-link"]'
    ) as HTMLButtonElement
    expect(button.textContent?.trim()).toBe('auth_action_new_link')
    const open = spyOn(TestBed.inject(AuthModalService), 'open')
    forgotRequested_.set(false)
    button.click()
    expect(open).toHaveBeenCalledWith('sign-in')
    expect(forgotRequested_()).toBeTrue()
    forgotRequested_.set(false)
    expect(c.isLinkInvalid_()).toBeTrue()
  })

  it('plan 873: every state sits in the auth card; an old link shows the error look with the alert icon', () => {
    const { fixture } = setup('', {})
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="auth-card"]')).not.toBeNull()
    expect(host.querySelector('[data-testid="auth-brand"]')).not.toBeNull()
    const error = host.querySelector('[data-testid="reset-invalid"]')
    expect(error?.textContent).toContain('auth_msg_reset_link_invalid')
    expect(error?.querySelector('lucide-icon')).not.toBeNull()
  })

  it('opens the sign-in modal from the back button', () => {
    const { c } = setup('', {})
    const open = spyOn(TestBed.inject(AuthModalService), 'open')
    ;(c as unknown as { openSignIn: () => void }).openSignIn()
    expect(open).toHaveBeenCalledWith('sign-in')
  })
})
