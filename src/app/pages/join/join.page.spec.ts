import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ActivatedRoute, Router, provideRouter } from '@angular/router'
import { signal } from '@angular/core'
import { of, throwError } from 'rxjs'
import { AuthError } from 'src/app/core/utils/auth-messages.util'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { JoinPage } from './join.page'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { AuthModalService } from '@services/auth-modal.service'

type Internals = {
  name: string
  password: string
  confirmPassword: string
  onSubmit: () => Promise<void>
  state_: () => string
  businessName_: () => string
  nameErrorKey_: () => string | null
  confirmErrorKey_: () => string | null
  termsErrorKey_: () => string | null
  formErrorText_: () => string
  termsVersion_: { set: (v: string | null) => void }
}

async function setup(preview: { status: number; body: object }, userService: Partial<UserService> = {}) {
  TestBed.configureTestingModule({
    imports: [JoinPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['token', 'tok123']]) } } },
      { provide: UserService, useValue: userService },
      { provide: TranslationService, useValue: { translate: (k: string) => k } }
    ]
  })
  const fixture = TestBed.createComponent(JoinPage)
  const http = TestBed.inject(HttpTestingController)
  const req = http.expectOne((r) => r.url.endsWith('/auth/invite/tok123'))
  if (preview.status === 200) req.flush(preview.body)
  else req.flush(preview.body, { status: preview.status, statusText: 'x' })
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, c: fixture.componentInstance as unknown as Internals }
}

const OK = { status: 200, body: { businessName: 'Cafe', email: 'a@b.co' } }

function fill(c: Internals): void {
  c.name = 'newcook'
  c.password = 'Password1'
  c.confirmPassword = 'Password1'
  c.termsVersion_.set('v1')
}

describe('JoinPage', () => {
  it('shows the form with the business name for a valid link', async () => {
    const { c } = await setup(OK)
    expect(c.state_()).toBe('ready')
    expect(c.businessName_()).toBe('Cafe')
  })

  it('shows the invalid message for an unknown link', async () => {
    const { c, fixture } = await setup({ status: 404, body: { error: 'INVITE_INVALID' } })
    expect(c.state_()).toBe('invalid')
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="join-invalid"]')).not.toBeNull()
  })

  it('plan 870: the invalid link tells to ask whoever sent it for a new one', async () => {
    const { fixture } = await setup({ status: 404, body: { error: 'INVITE_INVALID' } })
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="join-invalid"]')?.textContent).toContain(
      'join_dead_link'
    )
  })

  it('plan 870: a server fault on save shows the server-down text, keeping the form', async () => {
    const acceptInvite = jasmine
      .createSpy('acceptInvite')
      .and.returnValue(throwError(() => new AuthError('SERVER_DOWN', 500)))
    const { c, fixture } = await setup(OK, { acceptInvite })
    fill(c)
    await c.onSubmit()
    fixture.detectChanges()
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="join-form-error"]')?.textContent
    ).toContain('auth_msg_server_down')
    expect(c.state_()).toBe('ready')
  })

  it('plan 870: a signed-in person sees who they are and a sign-out button', async () => {
    const logout = jasmine.createSpy('logout').and.returnValue(of(null))
    const { fixture } = await setup(OK, { user_: signal({ _id: 'u', name: 'dan', email: '' }).asReadonly(), logout })
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="join-signed-in"]')).not.toBeNull()
    ;(host.querySelector('[data-testid="join-sign-out"]') as HTMLButtonElement).click()
    expect(logout).toHaveBeenCalled()
  })

  it('plan 873: signed out, the invalid state shows the sign-in button (not the dashboard) and opens sign-in', async () => {
    const { fixture } = await setup({ status: 404, body: { error: 'INVITE_INVALID' } })
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="auth-card"]')).not.toBeNull()
    expect(host.querySelector('a[href="/"]')).toBeNull()
    const button = host.querySelector('[data-testid="join-sign-in"]') as HTMLButtonElement
    expect(button.textContent?.trim()).toBe('auth_action_sign_in')
    const open = spyOn(TestBed.inject(AuthModalService), 'open')
    button.click()
    expect(open).toHaveBeenCalledWith('sign-in')
  })

  it('plan 873: signed in, the invalid state offers the dashboard instead', async () => {
    const { fixture } = await setup(
      { status: 404, body: { error: 'INVITE_INVALID' } },
      { user_: signal({ _id: 'u', name: 'dan', email: '' }).asReadonly() }
    )
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="join-sign-in"]')).toBeNull()
    expect(host.querySelector('a.c-btn-ghost')?.textContent?.trim()).toBe('back_to_dashboard')
  })

  it('plan 873: a valid link is a welcome page with the business, the inviter and the form', async () => {
    const { fixture } = await setup({ status: 200, body: { businessName: 'Cafe', email: 'a@b.co', ownerName: 'dana' } })
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="join-greeting"]')?.textContent).toContain('join_welcome_title')
    expect(host.querySelector('[data-testid="join-invited-by"]')?.textContent).toContain('join_welcome_invited_by')
    expect(host.querySelectorAll('.join-page__points li').length).toBe(3)
    expect(host.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('join_submit_team')
  })

  it('shows the expired message for an expired link', async () => {
    const { c } = await setup({ status: 410, body: { error: 'INVITE_EXPIRED' } })
    expect(c.state_()).toBe('expired')
  })

  it('shows a retry when the server cannot be reached', async () => {
    const { c, fixture } = await setup({ status: 500, body: {} })
    expect(c.state_()).toBe('failed')
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="join-retry"]')).not.toBeNull()
  })

  it('sends nothing when the two passwords differ', async () => {
    const acceptInvite = jasmine.createSpy('acceptInvite').and.returnValue(of({}))
    const { c } = await setup(OK, { acceptInvite })
    fill(c)
    c.confirmPassword = 'Different1'
    await c.onSubmit()
    expect(c.confirmErrorKey_()).toBe('passwords_do_not_match')
    expect(acceptInvite).not.toHaveBeenCalled()
  })

  it('sends nothing without the terms', async () => {
    const acceptInvite = jasmine.createSpy('acceptInvite').and.returnValue(of({}))
    const { c } = await setup(OK, { acceptInvite })
    fill(c)
    c.termsVersion_.set(null)
    await c.onSubmit()
    expect(c.termsErrorKey_()).toBe('terms_required')
    expect(acceptInvite).not.toHaveBeenCalled()
  })

  it('a taken username keeps the form open', async () => {
    const acceptInvite = jasmine
      .createSpy('acceptInvite')
      .and.returnValue(throwError(() => new Error('USERNAME_TAKEN')))
    const { c } = await setup(OK, { acceptInvite })
    fill(c)
    await c.onSubmit()
    expect(c.nameErrorKey_()).toBe('username_taken')
    expect(c.state_()).toBe('ready')
  })

  it('success calls acceptInvite and goes to the dashboard', async () => {
    const acceptInvite = jasmine.createSpy('acceptInvite').and.returnValue(of({}))
    const { c } = await setup(OK, { acceptInvite })
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
    fill(c)
    await c.onSubmit()
    expect(acceptInvite).toHaveBeenCalledWith('tok123', 'newcook', 'Password1', 'v1')
    expect(navigate).toHaveBeenCalledWith('/dashboard')
  })

  describe('ADR 0041: an owner link', () => {
    const OWNER_LINK = { status: 200, body: { businessName: 'Demo bistro', role: 'owner', ownerName: null } }
    const emailBox = (el: HTMLElement) => el.querySelector('#join-email') as HTMLInputElement

    it('lets the reader choose the email and sends it', async () => {
      const acceptInvite = jasmine.createSpy('acceptInvite').and.returnValue(of({}))
      const { c, fixture } = await setup(OWNER_LINK, { acceptInvite })
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
      const el = fixture.nativeElement as HTMLElement
      expect(el.querySelector('[data-testid="join-invited-by"]')?.textContent).toContain('join_owner_intro')
      expect(el.textContent).toContain('join_submit_owner')
      fill(c)
      await c.onSubmit()
      expect(acceptInvite).not.toHaveBeenCalled()
      emailBox(el).value = ' chef@example.com '
      emailBox(el).dispatchEvent(new Event('input'))
      await c.onSubmit()
      expect(acceptInvite).toHaveBeenCalledOnceWith('tok123', 'newcook', 'Password1', 'v1', 'chef@example.com')
    })

    it('a taken email is told at the email box', async () => {
      const acceptInvite = jasmine
        .createSpy('acceptInvite')
        .and.returnValue(throwError(() => new AuthError('EMAIL_TAKEN', 409)))
      const { c, fixture } = await setup(OWNER_LINK, { acceptInvite })
      const el = fixture.nativeElement as HTMLElement
      fill(c)
      emailBox(el).value = 'chef@example.com'
      emailBox(el).dispatchEvent(new Event('input'))
      await c.onSubmit()
      fixture.detectChanges()
      expect(emailBox(el).getAttribute('aria-invalid')).toBe('true')
    })

    it('a team invite keeps its email fixed and sends none', async () => {
      const acceptInvite = jasmine.createSpy('acceptInvite').and.returnValue(of({}))
      const { c, fixture } = await setup(OK, { acceptInvite })
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
      expect(emailBox(fixture.nativeElement as HTMLElement).readOnly).toBeTrue()
      fill(c)
      await c.onSubmit()
      expect(acceptInvite.calls.mostRecent().args[4]).toBeUndefined()
    })
  })
})
