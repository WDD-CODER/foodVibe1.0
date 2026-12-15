import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { Observable, of, throwError } from 'rxjs'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MustChangePasswordGateComponent } from './must-change-password-gate.component'
import { Terms, TermsService } from '../../services/terms.service'
import { UserService } from '../../services/user.service'
import { TranslationService } from '../../services/translation.service'
import { AuthError } from '../../utils/auth-messages.util'
import { User } from '../../models/user.model'

const TERMS: Terms = { version: 'v2', title: 'T', updated: 'd', sectionsHash: 'x', sections: [] }
const FLAGGED: User = { _id: 'u1', name: 'a', email: 'a@x.com', termsAcceptedVersion: 'v2', mustChangePassword: true }

describe('MustChangePasswordGateComponent (plan 886)', () => {
  let fixture: ComponentFixture<MustChangePasswordGateComponent>
  let el: HTMLElement
  const user_ = signal<User | null>(null)
  let logout: jasmine.Spy
  let setOwnPassword: jasmine.Spy

  beforeEach(() => {
    logout = jasmine.createSpy('logout').and.returnValue(of(null))
    setOwnPassword = jasmine.createSpy('setOwnPassword').and.callFake((): Observable<User> => {
      const next = { ...FLAGGED, mustChangePassword: false }
      user_.set(next)
      return of(next)
    })
  })

  async function show(user: User | null): Promise<boolean> {
    user_.set(user)
    TestBed.configureTestingModule({
      imports: [MustChangePasswordGateComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: UserService, useValue: { user_: user_.asReadonly(), logout, setOwnPassword } },
        { provide: TermsService, useValue: { load: () => of(TERMS) } },
        { provide: TranslationService, useValue: { translate: (k: string | undefined) => k ?? '' } }
      ]
    })
    fixture = TestBed.createComponent(MustChangePasswordGateComponent)
    el = fixture.nativeElement
    await settle()
    return isOpen()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const isOpen = (): boolean => el.querySelector('app-modal-shell') !== null
  const find = <T extends HTMLElement>(id: string): T => el.querySelector<T>(`[data-testid="${id}"]`)!

  async function type(password: string, confirm: string): Promise<void> {
    for (const [id, value] of [
      ['pw-gate-password', password],
      ['pw-gate-confirm', confirm]
    ]) {
      const input = find<HTMLInputElement>(id)
      input.value = value
      input.dispatchEvent(new Event('input'))
    }
    await settle()
  }

  async function pressEnter(): Promise<void> {
    find('pw-gate-confirm').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await settle()
  }

  it('is hidden while the terms are not accepted', async () => {
    expect(await show({ ...FLAGGED, termsAcceptedVersion: 'v1' })).toBeFalse()
  })

  it('is hidden when the flag is off, for the dev guest and when nobody is signed in', async () => {
    expect(await show({ ...FLAGGED, mustChangePassword: false })).toBeFalse()
    TestBed.resetTestingModule()
    expect(await show({ ...FLAGGED, _id: 'dev-guest' })).toBeFalse()
    TestBed.resetTestingModule()
    expect(await show(null)).toBeFalse()
  })

  it('is shown after the terms are accepted when the flag is on, with the first field focused', async () => {
    expect(await show(FLAGGED)).toBeTrue()
    expect(document.activeElement).toBe(find('pw-gate-password'))
  })

  it('shows the mismatch message and sends nothing', async () => {
    await show(FLAGGED)
    await type('mineonly9', 'mineonly8')
    await pressEnter()
    expect(el.textContent).toContain('passwords_do_not_match')
    expect(find('pw-gate-save').getAttribute('aria-disabled')).toBe('true')
    find('pw-gate-save').click()
    expect(setOwnPassword).not.toHaveBeenCalled()
  })

  it('shows the weak password message and sends nothing', async () => {
    await show(FLAGGED)
    await type('abcdefgh', 'abcdefgh')
    await pressEnter()
    expect(el.textContent).toContain('password_needs_letter_and_number')
    expect(setOwnPassword).not.toHaveBeenCalled()
  })

  it('a valid save calls the service once and the popup closes', async () => {
    await show(FLAGGED)
    await type('mineonly9', 'mineonly9')
    find('pw-gate-save').click()
    await settle()
    expect(setOwnPassword).toHaveBeenCalledOnceWith('mineonly9')
    expect(isOpen()).toBeFalse()
    expect(logout).not.toHaveBeenCalled()
  })

  it('a refused save keeps the popup open with a readable message', async () => {
    setOwnPassword.and.returnValue(throwError(() => new AuthError('PASSWORD_SAME_AS_OLD', 400)))
    await show(FLAGGED)
    await type('mineonly9', 'mineonly9')
    await pressEnter()
    expect(isOpen()).toBeTrue()
    expect(find('pw-gate-error').textContent).toContain('auth_msg_password_same_as_old')
  })

  it('closing it signs the person out', async () => {
    await show(FLAGGED)
    find('pw-gate-logout').click()
    expect(logout).toHaveBeenCalledTimes(1)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(logout).toHaveBeenCalledTimes(2)
  })
})
