import { discardPeriodicTasks, fakeAsync, TestBed, tick } from '@angular/core/testing'
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http'
import { AuthError } from '../utils/auth-messages.util'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter, Router } from '@angular/router'
import { UserService } from './user.service'
import { LiveService } from './live.service'
import { environment } from '../../../environments/environment'
import type { User } from '../models/user.model'
import { APP_RELOAD } from '../utils/app-reload.util'

const LOGIN_URL = `${environment.authApiUrl}/api/v1/auth/login`
const SIGNUP_URL = `${environment.authApiUrl}/api/v1/auth/signup`
const SWITCH_URL = `${environment.authApiUrl}/api/v1/auth/switch-business`
const REFRESH_URL = `${environment.authApiUrl}/api/v1/auth/refresh`

const fakeToken = (claims: Record<string, unknown>): string => {
  const payload = btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_')
  return `h.${payload}.s`
}

describe('UserService (business model)', () => {
  let service: UserService
  let http: HttpTestingController
  let reload: jasmine.Spy
  let live: jasmine.SpyObj<LiveService>

  beforeEach(() => {
    sessionStorage.clear()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: APP_RELOAD, useFactory: () => (reload = jasmine.createSpy('reload')) },
        {
          provide: LiveService,
          useFactory: () => (live = jasmine.createSpyObj<LiveService>('LiveService', ['start', 'stop']))
        }
      ]
    })
    service = TestBed.inject(UserService)
    http = TestBed.inject(HttpTestingController)
    service._saveUserLocal(null)
    // Login / signup reload every data service through dynamic imports; not under test here.
    spyOn(service as unknown as { _reloadDataServices: () => Promise<void> }, '_reloadDataServices').and.resolveTo()
  })

  afterEach(() => {
    sessionStorage.clear()
  })

  const loginAs = (user: User) => {
    service.login({ name: user.name, password: 'pw' }).subscribe()
    http.expectOne(LOGIN_URL).flush({ token: 'tok', user })
  }

  it('starts the live channel on sign-in and stops it on sign-out (plan 872)', async () => {
    loginAs({ _id: 'o', name: 'o', email: 'o@x', businessId: 'b1', businessRole: 'owner' })
    await import('./live.service')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(live.start).toHaveBeenCalled()
    service.logout().subscribe()
    http.match((r) => r.url.includes('/auth/logout')).forEach((r) => r.flush(null))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(live.stop).toHaveBeenCalled()
  })

  it('a platform-admin login sets isPlatformAdmin_ and the deprecated isAdmin_ alias', () => {
    loginAs({ _id: 'a', name: 'a', email: 'a@x', isPlatformAdmin: true })
    expect(service.isPlatformAdmin_()).toBeTrue()
    expect(service.isAdmin_()).toBeTrue()
  })

  it('an owner login sets isOwner_ and businessRole_ and is not a platform admin', () => {
    loginAs({ _id: 'o', name: 'o', email: 'o@x', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false })
    expect(service.isOwner_()).toBeTrue()
    expect(service.businessRole_()).toBe('owner')
    expect(service.isPlatformAdmin_()).toBeFalse()
    expect(service.isAdmin_()).toBeFalse()
  })

  it('a refreshed token for another user puts its business claims into user_()', () => {
    service._saveUserLocal({ _id: 'old', name: 'old', email: 'o@x' })
    service.refreshToken().subscribe()
    http.expectOne(REFRESH_URL).flush({
      token: fakeToken({ userId: 'new', name: 'neo', businessId: 'b9', businessRole: 'staff', isPlatformAdmin: false })
    })
    expect(service.user_()).toEqual(
      jasmine.objectContaining({
        _id: 'new',
        name: 'neo',
        businessId: 'b9',
        businessRole: 'staff',
        isPlatformAdmin: false
      })
    )
  })

  it('setOwnPassword posts the plain password and stores the returned user (plan 886)', () => {
    const owned: User = { _id: 's', name: 's', email: 's@x', businessId: 'b1', mustChangePassword: true }
    service._saveUserLocal(owned)
    service.setOwnPassword(' mineonly9 ').subscribe()
    const req = http.expectOne(`${environment.authApiUrl}/api/v1/auth/change-own-password`)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ password: 'mineonly9' })
    expect(req.request.withCredentials).toBeTrue()
    req.flush({ user: { ...owned, mustChangePassword: false } })
    expect(service.user_()?.mustChangePassword).toBeFalse()
    expect(JSON.parse(sessionStorage.getItem('loggedInUser') ?? '{}').mustChangePassword).toBeFalse()
  })

  describe('session check (plan 871)', () => {
    const SESSION_URL = `${environment.authApiUrl}/api/v1/auth/session`
    const user: User = { _id: 'u', name: 'u', email: 'u@x', businessId: 'b1', businessRole: 'staff' }

    it('asks every 30 seconds while signed in and the tab is visible, and stops on sign-out', fakeAsync(() => {
      spyOnProperty(document, 'visibilityState').and.returnValue('visible')
      loginAs(user)
      http.expectNone(SESSION_URL)
      tick(30_000)
      http.expectOne(SESSION_URL).flush({ ok: true })
      tick(30_000)
      http.expectOne(SESSION_URL).flush({ ok: true })
      service.logout().subscribe()
      http.match((r) => r.url.includes('/auth/logout')).forEach((r) => r.flush(null))
      tick(60_000)
      http.expectNone(SESSION_URL)
      discardPeriodicTasks()
    }))

    it('does not ask while the tab is hidden, and asks at once when it becomes visible', fakeAsync(() => {
      const visibility = spyOnProperty(document, 'visibilityState').and.returnValue('hidden')
      loginAs(user)
      tick(60_000)
      http.expectNone(SESSION_URL)
      visibility.and.returnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      http.expectOne(SESSION_URL).flush({ ok: true })
      service.logout().subscribe()
      http.match((r) => r.url.includes('/auth/logout')).forEach((r) => r.flush(null))
      discardPeriodicTasks()
    }))

    it('ignores a network error on the check', fakeAsync(() => {
      spyOnProperty(document, 'visibilityState').and.returnValue('visible')
      loginAs(user)
      tick(30_000)
      http.expectOne(SESSION_URL).error(new ProgressEvent('error'))
      expect(service.isLoggedIn()).toBeTrue()
      service.logout().subscribe()
      http.match((r) => r.url.includes('/auth/logout')).forEach((r) => r.flush(null))
      discardPeriodicTasks()
    }))
  })

  describe('invite and sign out everywhere (plan 791)', () => {
    const ACCEPT_URL = `${environment.authApiUrl}/api/v1/auth/accept-invite`
    const LOGOUT_ALL_URL = `${environment.authApiUrl}/api/v1/auth/logout-all`
    const STAFF: User = { _id: 's1', name: 'cook1', email: 'c@x.com', businessId: 'b1', businessRole: 'staff' }
    const nextRequest = async (url: string) => {
      for (let i = 0; i < 100; i++) {
        const [req] = http.match(url)
        if (req) return req
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      throw new Error('no request to ' + url)
    }

    it('acceptInvite posts the hashed password with the token, then stores the session', async () => {
      const done = new Promise<User>((resolve) =>
        service.acceptInvite('t'.repeat(32), 'cook1', 'abcdefg1', 'v1').subscribe(resolve)
      )
      const req = await nextRequest(ACCEPT_URL)
      expect(req.request.method).toBe('POST')
      expect(req.request.withCredentials).toBeTrue()
      expect(req.request.body.token).toBe('t'.repeat(32))
      expect(req.request.body.name).toBe('cook1')
      expect(req.request.body.termsVersion).toBe('v1')
      expect(req.request.body.password).toMatch(/^[0-9a-f]+:[0-9a-f]+$/)
      expect(req.request.body.password).not.toContain('abcdefg1')
      req.flush({ token: 'tok', user: STAFF })
      expect(await done).toEqual(STAFF)
      expect(service.user_()?._id).toBe('s1')
      expect(service.businessRole_()).toBe('staff')
      expect('email' in req.request.body).toBeFalse()
    })

    it('ADR 0041: an owner link sends the chosen email too', async () => {
      service.acceptInvite('t'.repeat(32), 'chef1', 'abcdefg1', 'v1', 'chef@example.com').subscribe()
      const req = await nextRequest(ACCEPT_URL)
      expect(req.request.body.email).toBe('chef@example.com')
      req.flush({ token: 'tok', user: { ...STAFF, businessRole: 'owner' } })
      expect(service.businessRole_()).toBe('owner')
    })

    it('signOutEverywhere calls logout-all and clears the local user', () => {
      service._saveUserLocal(STAFF)
      service.signOutEverywhere().subscribe()
      const req = http.expectOne(LOGOUT_ALL_URL)
      expect(req.request.method).toBe('POST')
      req.flush({ ok: true })
      expect(service.user_()).toBeNull()
    })

    it('signOutEverywhere keeps the person signed in and passes the error on when the server fails', () => {
      service._saveUserLocal(STAFF)
      let failed = false
      service.signOutEverywhere().subscribe({ error: () => (failed = true) })
      http.expectOne(LOGOUT_ALL_URL).flush({ error: 'Server error' }, { status: 500, statusText: 'Server Error' })
      expect(failed).toBeTrue()
      expect(service.user_()?._id).toBe('s1')
    })
  })

  describe('acting and switching (plan 632)', () => {
    const HOME: User = {
      _id: 'u1',
      name: 'u',
      email: 'u@x',
      businessId: 'b1',
      homeBusinessId: 'b1',
      businessRole: 'owner'
    }
    const ACTING: User = {
      _id: 'u1',
      name: 'u',
      email: 'u@x',
      businessId: 'b2',
      homeBusinessId: 'b1',
      businessRole: 'consultant',
      acting: 'consultant',
      homeModules: ['m1']
    }

    it('exposes homeBusinessId_, acting_ and homeModules_', () => {
      service._saveUserLocal(ACTING)
      expect(service.homeBusinessId_()).toBe('b1')
      expect(service.acting_()).toBe('consultant')
      expect(service.homeModules_()).toEqual(['m1'])
      service._saveUserLocal({ _id: 'x', name: 'x', email: '', businessId: 'b7' })
      expect(service.homeBusinessId_()).toBe('b7')
      expect(service.acting_()).toBeNull()
      expect(service.homeModules_()).toEqual([])
    })

    it('tokenBusinessId reads the business of a token', () => {
      expect(service.tokenBusinessId(fakeToken({ userId: 'u1', businessId: 'b2' }))).toBe('b2')
      expect(service.tokenBusinessId('garbage')).toBeNull()
    })

    it('switchBusiness stores the new token and user, then reloads once at /dashboard', async () => {
      service._saveUserLocal(HOME)
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
      const done = service.switchBusiness('b2')
      await new Promise((r) => setTimeout(r))
      expect(navigate).toHaveBeenCalledWith(['/dashboard'])
      const req = http.expectOne(SWITCH_URL)
      expect(req.request.body).toEqual({ businessId: 'b2' })
      req.flush({ token: 'newtok', user: ACTING })
      expect(await done).toBeTrue()
      expect(service.getToken()).toBe('newtok')
      expect(service.user_()?.businessId).toBe('b2')
      expect(reload).toHaveBeenCalledOnceWith('/dashboard')
    })

    it('a failed switch changes nothing and returns false', async () => {
      service._saveUserLocal(HOME)
      service.storeToken('oldtok')
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
      const done = service.switchBusiness(null)
      await new Promise((r) => setTimeout(r))
      http.expectOne(SWITCH_URL).flush({ error: 'NO_ACCESS' }, { status: 403, statusText: 'Forbidden' })
      expect(await done).toBeFalse()
      expect(service.getToken()).toBe('oldtok')
      expect(service.user_()?.businessId).toBe('b1')
      expect(reload).not.toHaveBeenCalled()
    })

    it('a page that refuses to be left (unsaved changes) stops the switch', async () => {
      service._saveUserLocal(HOME)
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(false)
      expect(await service.switchBusiness('b2')).toBeFalse()
      http.expectNone(SWITCH_URL)
      expect(reload).not.toHaveBeenCalled()
    })

    for (const url of ['/dashboard', '/dashboard?tab=metadata']) {
      it(`switches from ${url} without navigating (plan 943)`, async () => {
        service._saveUserLocal(HOME)
        const router = TestBed.inject(Router)
        spyOnProperty(router, 'url').and.returnValue(url)
        // A navigation to the open URL resolves false.
        const navigate = spyOn(router, 'navigate').and.resolveTo(false)
        const done = service.switchBusiness('b2')
        await new Promise((r) => setTimeout(r))
        const req = http.expectOne(SWITCH_URL)
        expect(req.request.body).toEqual({ businessId: 'b2' })
        req.flush({ token: 'newtok', user: ACTING })
        expect(await done).toBeTrue()
        expect(navigate).not.toHaveBeenCalled()
        expect(service.getToken()).toBe('newtok')
        expect(reload).toHaveBeenCalledOnceWith('/dashboard')
      })
    }

    it('a refresh that answers another business for the same user reloads', () => {
      service._saveUserLocal(HOME)
      service.refreshToken().subscribe()
      http.expectOne(REFRESH_URL).flush({ token: fakeToken({ userId: 'u1', businessId: 'b2' }), user: ACTING })
      expect(reload).toHaveBeenCalledOnceWith('/dashboard')
      expect(service.consumeAccessEndedNotice()).toBeFalse()
    })

    it('a refresh that ends an acting session sets the notice once', () => {
      service._saveUserLocal(ACTING)
      service.refreshToken().subscribe()
      http.expectOne(REFRESH_URL).flush({ token: fakeToken({ userId: 'u1', businessId: 'b1' }), user: HOME })
      expect(reload).toHaveBeenCalledOnceWith('/dashboard')
      expect(service.consumeAccessEndedNotice()).toBeTrue()
      expect(service.consumeAccessEndedNotice()).toBeFalse()
    })

    it('a refresh in the same business does not reload', () => {
      service._saveUserLocal(HOME)
      service.refreshToken().subscribe()
      http.expectOne(REFRESH_URL).flush({ token: fakeToken({ userId: 'u1', businessId: 'b1' }), user: HOME })
      expect(reload).not.toHaveBeenCalled()
    })
  })

  it('a refresh with no stored user and a response user sets user_() from it, terms version included', () => {
    service.refreshToken().subscribe()
    http.expectOne(REFRESH_URL).flush({
      token: fakeToken({ userId: 'u7', name: 'seven', isPlatformAdmin: false }),
      user: { _id: 'u7', name: 'seven', email: 's@x', termsAcceptedVersion: '2026-11-v2' }
    })
    expect(service.user_()?._id).toBe('u7')
    expect(service.user_()?.termsAcceptedVersion).toBe('2026-11-v2')
  })

  it('login 403 NO_BUSINESS -> Error NO_BUSINESS', () => {
    let message = ''
    service.login({ name: 'x', password: 'pw' }).subscribe({ error: (e: Error) => (message = e.message) })
    http.expectOne(LOGIN_URL).flush({ error: 'NO_BUSINESS' }, { status: 403, statusText: 'Forbidden' })
    expect(message).toBe('NO_BUSINESS')
  })

  it('login 403 USER_REMOVED -> Error USER_REMOVED', () => {
    let message = ''
    service.login({ name: 'x', password: 'pw' }).subscribe({ error: (e: Error) => (message = e.message) })
    http.expectOne(LOGIN_URL).flush({ error: 'USER_REMOVED' }, { status: 403, statusText: 'Forbidden' })
    expect(message).toBe('USER_REMOVED')
  })

  it('plan 870: login passes the code and its details on (tries left, lock end)', () => {
    const run = (status: number, body: object): AuthError => {
      let caught: unknown
      service.login({ name: 'x', password: 'pw' }).subscribe({ error: (e: unknown) => (caught = e) })
      http.expectOne(LOGIN_URL).flush(body, { status, statusText: 'x' })
      return caught as AuthError
    }
    const wrong = run(401, { error: 'INVALID_CREDENTIALS' })
    expect(wrong).toBeInstanceOf(AuthError)
    expect([wrong.code, wrong.triesLeft]).toEqual(['INVALID_CREDENTIALS', undefined])
    const locked = run(423, { error: 'ACCOUNT_LOCKED', retryAt: 1234 })
    expect([locked.code, locked.retryAt]).toEqual(['ACCOUNT_LOCKED', 1234])
  })

  it('plan 870: login with no connection or a server fault passes NO_CONNECTION / SERVER_DOWN on', () => {
    let caught: unknown
    service.login({ name: 'x', password: 'pw' }).subscribe({ error: (e: unknown) => (caught = e) })
    http.expectOne(LOGIN_URL).error(new ProgressEvent('error'))
    expect((caught as AuthError).code).toBe('NO_CONNECTION')
    service.login({ name: 'x', password: 'pw' }).subscribe({ error: (e: unknown) => (caught = e) })
    http.expectOne(LOGIN_URL).flush({ error: 'Server error' }, { status: 500, statusText: 'x' })
    expect((caught as AuthError).code).toBe('SERVER_DOWN')
  })

  it('plan 870: the signed-out reason is kept as a code, read once, and absent after a pressed sign-out', () => {
    service.setSignOutReason(new HttpErrorResponse({ status: 401, error: { error: 'SESSION_ENDED' } }))
    expect(sessionStorage.getItem('fv_signout_reason')).toBe('SESSION_ENDED')
    expect(service.consumeSignOutReason()).toBe('SESSION_ENDED')
    expect(service.consumeSignOutReason()).toBeNull()
    // A code that does not mean "ended" is not kept.
    service.setSignOutReason(new HttpErrorResponse({ status: 401, error: { error: 'INVALID_CREDENTIALS' } }))
    expect(service.consumeSignOutReason()).toBeNull()
    service._saveUserLocal({ _id: 'u', name: 'u', email: 'u@x' })
    service.logout().subscribe()
    http.match((r) => r.url.endsWith('/auth/logout')).forEach((r) => r.flush(null))
    expect(service.consumeSignOutReason()).toBeNull()
  })

  it('plan 948: signup posts displayName only when it is given', async () => {
    service
      .signup({ name: 'neo', email: 'n@x.com', displayName: 'נועם ברלב' }, 'Password1', 'x', 'v-test')
      .subscribe({ error: () => undefined })
    await new Promise((r) => setTimeout(r, 500))
    const withName = http.expectOne(SIGNUP_URL)
    expect(withName.request.body.displayName).toBe('נועם ברלב')
    withName.flush({ error: 'X' }, { status: 400, statusText: 'Bad Request' })

    service.signup({ name: 'neo', email: 'n@x.com' }, 'Password1', 'x', 'v-test').subscribe({ error: () => undefined })
    await new Promise((r) => setTimeout(r, 500))
    const without = http.expectOne(SIGNUP_URL)
    expect('displayName' in without.request.body).toBeFalse()
    without.flush({ error: 'X' }, { status: 400, statusText: 'Bad Request' })

    service
      .signup({ name: 'neo', email: 'n@x.com', displayName: '   ' }, 'Password1', 'x', 'v-test')
      .subscribe({ error: () => undefined })
    await new Promise((r) => setTimeout(r, 500))
    const blank = http.expectOne(SIGNUP_URL)
    expect('displayName' in blank.request.body).toBeFalse()
    blank.flush({ error: 'X' }, { status: 400, statusText: 'Bad Request' })
  })

  it('signup posts businessName', async () => {
    service.signup({ name: 'neo', email: 'n@x.com' }, 'Password1', 'מטבח בדיקה', 'v-test').subscribe()
    await new Promise((r) => setTimeout(r, 500))
    const req = http.expectOne(SIGNUP_URL)
    expect(req.request.body.businessName).toBe('מטבח בדיקה')
    expect(req.request.body.termsVersion).toBe('v-test')
    req.flush({
      token: 'tok',
      user: { _id: 'n', name: 'neo', email: 'n@x.com', businessId: 'b', businessRole: 'owner' }
    })
  })

  it('plan 799: signup posts businessKind only when chosen', async () => {
    service
      .signup({ name: 'neo', email: 'n@x.com' }, 'Password1', 'x', 'v-test', 'restaurant')
      .subscribe({ error: () => undefined })
    await new Promise((r) => setTimeout(r, 500))
    const withKind = http.expectOne(SIGNUP_URL)
    expect(withKind.request.body.businessKind).toBe('restaurant')
    withKind.flush({ error: 'x' }, { status: 400, statusText: 'Bad Request' })
    service.signup({ name: 'neo', email: 'n@x.com' }, 'Password1', 'x', 'v-test').subscribe({ error: () => undefined })
    await new Promise((r) => setTimeout(r, 500))
    const without = http.expectOne(SIGNUP_URL)
    expect('businessKind' in without.request.body).toBeFalse()
    without.flush({ error: 'INVALID_BUSINESS_KIND' }, { status: 400, statusText: 'Bad Request' })
  })

  it('signup maps BUSINESS_NAME_REQUIRED and BUSINESS_NAME_TOO_LONG', async () => {
    const run = async (code: string): Promise<string> => {
      let message = ''
      service
        .signup({ name: 'neo', email: 'n@x.com' }, 'Password1', 'x', 'v-test')
        .subscribe({ error: (e: Error) => (message = e.message) })
      await new Promise((r) => setTimeout(r, 500))
      http.expectOne(SIGNUP_URL).flush({ error: code }, { status: 400, statusText: 'Bad Request' })
      return message
    }
    expect(await run('BUSINESS_NAME_REQUIRED')).toBe('BUSINESS_NAME_REQUIRED')
    expect(await run('BUSINESS_NAME_TOO_LONG')).toBe('BUSINESS_NAME_TOO_LONG')
    expect(await run('TERMS_NOT_ACCEPTED')).toBe('TERMS_NOT_ACCEPTED')
  })

  describe('returning-visitor mark', () => {
    beforeEach(() => localStorage.removeItem('fv_returning'))

    it('is set after _saveUserLocal(user)', () => {
      service._saveUserLocal({ _id: 'r', name: 'r', email: 'r@x' } as User)
      expect(localStorage.getItem('fv_returning')).toBe('1')
    })

    it('stays set after _saveUserLocal(null)', () => {
      service._saveUserLocal({ _id: 'r', name: 'r', email: 'r@x' } as User)
      service._saveUserLocal(null)
      expect(localStorage.getItem('fv_returning')).toBe('1')
    })

    it('is cleared by logout()', () => {
      service._saveUserLocal({ _id: 'r', name: 'r', email: 'r@x' } as User)
      service.logout().subscribe()
      expect(localStorage.getItem('fv_returning')).toBeNull()
      http.match(() => true).forEach((r) => r.flush(null))
    })
  })
})

describe('UserService — page-load session restore (plan 784)', () => {
  let http: HttpTestingController
  let service: UserService
  const mutableEnv = environment as { autoLoginGuest: boolean }
  const savedGuest = mutableEnv.autoLoginGuest
  const SAVED: User = { _id: 'u1', name: 'u1', email: 'u@x' }

  beforeEach(async () => {
    sessionStorage.clear()
    mutableEnv.autoLoginGuest = false
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    })
    http = TestBed.inject(HttpTestingController)
    service = TestBed.inject(UserService)
    service._saveUserLocal(SAVED)
    service.storeToken('tok')
    await Promise.resolve()
  })

  afterEach(() => {
    mutableEnv.autoLoginGuest = savedGuest
    sessionStorage.clear()
  })

  it('keeps the saved user and token when the refresh gets no answer (status 0)', () => {
    http.expectOne(REFRESH_URL).error(new ProgressEvent('error'))
    expect(service.user_()?._id).toBe('u1')
    expect(service.getToken()).toBe('tok')
  })

  it('keeps the saved user and token when the refresh answers 503', () => {
    http.expectOne(REFRESH_URL).flush(null, { status: 503, statusText: 'Service Unavailable' })
    expect(service.user_()?._id).toBe('u1')
    expect(service.getToken()).toBe('tok')
  })

  it('clears the saved user and token when the refresh answers 401', () => {
    http.expectOne(REFRESH_URL).flush(null, { status: 401, statusText: 'Unauthorized' })
    expect(service.user_()).toBeNull()
    expect(service.getToken()).toBeNull()
  })

  it('plan 870: a 401 for a person who was signed in keeps the reason for the sign-in window', () => {
    http.expectOne(REFRESH_URL).flush({ error: 'USER_REMOVED' }, { status: 401, statusText: 'Unauthorized' })
    expect(service.consumeSignOutReason()).toBe('USER_REMOVED')
  })
})
