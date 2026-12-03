import { TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { ResetPasswordPage } from './reset-password.page'
import { PasswordResetService } from '@services/password-reset.service'
import { AuthModalService } from '@services/auth-modal.service'
import { TranslationService } from '@services/translation.service'

type Internals = {
  password: string
  confirmPassword: string
  onSubmit: () => Promise<void>
  isDone_: () => boolean
  isLinkInvalid_: () => boolean
  formErrorKey_: () => string | null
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
    setNewPassword.and.rejectWith(new Error('RATE_LIMITED'))
    await c.onSubmit()
    expect(c.formErrorKey_()).toBe('rate_limited')
    expect(c.password).toBe('Password1')
    setNewPassword.and.rejectWith(new Error('SERVER_ERROR'))
    await c.onSubmit()
    expect(c.formErrorKey_()).toBe('server_error')
    setNewPassword.and.rejectWith(new Error('RESET_LINK_INVALID'))
    await c.onSubmit()
    expect(c.isLinkInvalid_()).toBeTrue()
  })

  it('opens the sign-in modal from the back button', () => {
    const { c } = setup('', {})
    const open = spyOn(TestBed.inject(AuthModalService), 'open')
    ;(c as unknown as { openSignIn: () => void }).openSignIn()
    expect(open).toHaveBeenCalledWith('sign-in')
  })
})
