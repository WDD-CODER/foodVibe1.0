import { fakeAsync, TestBed, tick } from '@angular/core/testing'
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Router } from '@angular/router'
import { EMPTY, Subject } from 'rxjs'
import { authInterceptor } from './auth.interceptor'
import { LoggingService } from '@services/logging.service'
import { UserService } from '@services/user.service'
import { AuthModalService } from '@services/auth-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'

describe('authInterceptor — concurrent 401 refresh gate', () => {
  let http: HttpClient
  let backend: HttpTestingController
  let refresh$: Subject<{ token: string }>
  let refreshCalls: number
  let logoutCalls: number
  let storedToken: string | null
  let reasons: unknown[]

  beforeEach(() => {
    refreshCalls = 0
    logoutCalls = 0
    storedToken = 'old'
    reasons = []
    refresh$ = new Subject<{ token: string }>()
    const userService = {
      setSignOutReason: (e: unknown) => {
        reasons.push(e)
      },
      getToken: () => storedToken,
      storeToken: (t: string) => {
        storedToken = t
      },
      isLoggedIn: () => true,
      tokenBusinessId: () => 'b1',
      refreshToken: () => EMPTY,
      callBackendRefresh: () => {
        refreshCalls++
        return refresh$
      },
      logout: () => {
        logoutCalls++
        return new Subject<void>()
      }
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: UserService, useValue: userService },
        { provide: LoggingService, useValue: { info: () => undefined, error: () => undefined } },
        { provide: AuthModalService, useValue: { open: () => undefined } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => backend.verify())

  const unauthorized = { status: 401, statusText: 'Unauthorized' }

  it('refreshes once for concurrent 401s and retries each with the new token', () => {
    const results: string[] = []
    http.get<string>('/a').subscribe((r) => results.push(r))
    http.get<string>('/b').subscribe((r) => results.push(r))
    backend.expectOne('/a').flush(null, unauthorized)
    backend.expectOne('/b').flush(null, unauthorized)

    expect(refreshCalls).toBe(1)
    refresh$.next({ token: 'new' })
    refresh$.complete()

    const retryA = backend.expectOne('/a')
    const retryB = backend.expectOne('/b')
    expect(retryA.request.headers.get('Authorization')).toBe('Bearer new')
    expect(retryB.request.headers.get('Authorization')).toBe('Bearer new')
    retryA.flush('A')
    retryB.flush('B')
    expect(results).toEqual(['A', 'B'])
    expect(storedToken).toBe('new')
  })

  it('fails every queued request and signs out once when the refresh fails', () => {
    const errors: number[] = []
    const onError = (e: HttpErrorResponse) => errors.push(e.status)
    http.get('/a').subscribe({ error: onError })
    http.get('/b').subscribe({ error: onError })
    backend.expectOne('/a').flush(null, unauthorized)
    backend.expectOne('/b').flush(null, unauthorized)

    refresh$.error(new HttpErrorResponse({ status: 401 }))
    expect(errors).toEqual(jasmine.arrayWithExactContents([401, 401]))
    expect(logoutCalls).toBe(1)
  })

  it('plan 870: the refresh answer that ended the session is kept as the signed-out reason, once', () => {
    http.get('/a').subscribe({ error: () => undefined })
    backend.expectOne('/a').flush(null, unauthorized)
    const ended = new HttpErrorResponse({ status: 401, error: { error: 'SESSION_ENDED' } })
    refresh$.error(ended)
    expect(reasons).toEqual([ended])
  })

  it('plan 870: a 401 from the refresh call itself keeps its answer as the reason', () => {
    http.post('/api/v1/auth/refresh', {}).subscribe({ error: () => undefined })
    backend
      .expectOne((r) => r.url.includes('/auth/refresh'))
      .flush({ error: 'USER_REMOVED' }, { status: 401, statusText: 'Unauthorized' })
    expect(logoutCalls).toBe(1)
    expect((reasons[0] as HttpErrorResponse).error).toEqual({ error: 'USER_REMOVED' })
  })

  it('plan 871: a 401 SESSION_ENDED from any request refreshes once, then the refresh answer signs out with the reason', () => {
    http.get('/api/v1/auth/session').subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/auth/session')
      .flush({ error: 'SESSION_ENDED' }, { status: 401, statusText: 'Unauthorized' })
    expect(refreshCalls).toBe(1)
    const removed = new HttpErrorResponse({ status: 401, error: { error: 'USER_REMOVED' } })
    refresh$.error(removed)
    expect(logoutCalls).toBe(1)
    expect(reasons).toEqual([removed])
  })

  it('does not sign out when the refresh gets no answer (status 0) or answers 503', () => {
    for (const status of [0, 503]) {
      const errors: number[] = []
      http.get('/a').subscribe({ error: (e: HttpErrorResponse) => errors.push(e.status) })
      backend.expectOne('/a').flush(null, unauthorized)
      refresh$.error(new HttpErrorResponse({ status }))
      expect(errors).toEqual([status])
      refresh$ = new Subject<{ token: string }>()
    }
    expect(logoutCalls).toBe(0)
  })

  it('does not sign out when the refresh times out', fakeAsync(() => {
    const errors: unknown[] = []
    http.get('/a').subscribe({ error: (e) => errors.push(e) })
    backend.expectOne('/a').flush(null, unauthorized)
    tick(60_000)
    expect(errors.length).toBe(1)
    expect(logoutCalls).toBe(0)
  }))

  it('keeps the refresh alive for queued requests when the first caller unsubscribes', () => {
    const results: string[] = []
    const first = http.get('/a').subscribe()
    http.get<string>('/b').subscribe((r) => results.push(r))
    backend.expectOne('/a').flush(null, unauthorized)
    backend.expectOne('/b').flush(null, unauthorized)

    first.unsubscribe()
    refresh$.next({ token: 'new' })
    refresh$.complete()

    backend.expectOne('/b').flush('B')
    expect(results).toEqual(['B'])
  })

  it('starts a fresh refresh for a 401 after the previous one settled', () => {
    http.get('/a').subscribe()
    backend.expectOne('/a').flush(null, unauthorized)
    refresh$.next({ token: 'new' })
    refresh$.complete()
    backend.expectOne('/a').flush('A')

    refresh$ = new Subject<{ token: string }>()
    http.get('/c').subscribe()
    backend.expectOne('/c').flush(null, unauthorized)
    expect(refreshCalls).toBe(2)
    refresh$.next({ token: 'newer' })
    refresh$.complete()
    expect(backend.expectOne('/c').request.headers.get('Authorization')).toBe('Bearer newer')
  })
})

describe('authInterceptor — 403 no_permission (plan 428)', () => {
  let http: HttpClient
  let backend: HttpTestingController
  const errorMsg = jasmine.createSpy('onSetErrorMsg')
  const info = jasmine.createSpy('info')
  const error = jasmine.createSpy('error')

  beforeEach(() => {
    errorMsg.calls.reset()
    info.calls.reset()
    error.calls.reset()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: UserService, useValue: { getToken: () => 't', isLoggedIn: () => true } },
        { provide: LoggingService, useValue: { info, error } },
        { provide: AuthModalService, useValue: { open: () => undefined } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        { provide: UserMsgService, useValue: { onSetErrorMsg: errorMsg } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              ['ai_budget_exhausted', 'ai_scan_allowance_exhausted', 'ai_busy_today', 'ai_busy_today_scan'].includes(
                key
              )
                ? `T:${key} {{email}}`
                : `T:${key}`
          }
        }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => backend.verify())

  it('shows the Hebrew toast and logs at info, not as an http error', () => {
    http.put('/api/v1/data/recipes/r1', {}).subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/data/recipes/r1')
      .flush({ error: 'FORBIDDEN', messageKey: 'no_permission' }, { status: 403, statusText: 'Forbidden' })
    expect(errorMsg).toHaveBeenCalledWith('T:no_permission')
    expect(info).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'http.forbidden' }))
    expect(error).not.toHaveBeenCalled()
  })

  it('any other 403 still logs the http error and shows no toast', () => {
    http.get('/api/v1/business/team').subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/business/team')
      .flush({ error: 'CANNOT_REMOVE_SELF' }, { status: 403, statusText: 'Forbidden' })
    expect(errorMsg).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'http.error' }))
  })

  it('plan 540: a refused write gets one toast and one save.refused log with the paths, no http.error', () => {
    http.put('/api/v1/data/products/x', {}).subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/data/products/x')
      .flush(
        { error: 'Validation failed', issues: [{ path: 'nameHebrew', code: 'too_big', message: 'Too big' }] },
        { status: 400, statusText: 'Bad Request' }
      )
    expect(errorMsg).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledTimes(1)
    const arg = error.calls.mostRecent().args[0]
    expect(arg.event).toBe('save.refused')
    expect(arg.context.issues).toEqual([{ path: 'nameHebrew', code: 'too_big', message: 'Too big' }])
  })

  it('plan 736: a 402 AI_BUDGET_EXHAUSTED toasts the email on every answer and logs at info only', () => {
    const budget = { error: 'AI_BUDGET_EXHAUSTED', code: 'AI_BUDGET_EXHAUSTED', contactEmail: 'ops@example.test' }
    for (let n = 0; n < 2; n++) {
      http.post('/api/v1/ai/generate', {}).subscribe({ error: () => undefined })
      backend.expectOne('/api/v1/ai/generate').flush(budget, { status: 402, statusText: 'Payment Required' })
    }
    expect(errorMsg.calls.allArgs()).toEqual([
      ['T:ai_budget_exhausted ops@example.test'],
      ['T:ai_budget_exhausted ops@example.test']
    ])
    expect(info).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'ai.budget_exhausted' }))
    expect(error).not.toHaveBeenCalled()
  })

  it('plan 736: without an address in the answer the toast names the default one', () => {
    http.post('/api/v1/ai/parse-text', {}).subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/ai/parse-text')
      .flush({ code: 'AI_BUDGET_EXHAUSTED' }, { status: 402, statusText: 'Payment Required' })
    expect(errorMsg).toHaveBeenCalledOnceWith('T:ai_budget_exhausted dan.weibren@gmail.com')
  })

  it('plan 803: each of the three refusals shows exactly one toast with its own text; another 429 shows none', () => {
    const answers: [string, number, object, string][] = [
      [
        '/api/v1/ai/generate',
        402,
        { code: 'AI_BUDGET_EXHAUSTED', contactEmail: 'o@x.test' },
        'T:ai_budget_exhausted o@x.test'
      ],
      [
        '/api/v1/ai/invoices/read',
        402,
        { code: 'AI_SCAN_ALLOWANCE_EXHAUSTED', contactEmail: 'o@x.test' },
        'T:ai_scan_allowance_exhausted o@x.test'
      ],
      [
        '/api/v1/ai/generate',
        429,
        { code: 'daily_limit_reached', scan: false, contactEmail: 'o@x.test' },
        'T:ai_busy_today o@x.test'
      ],
      [
        '/api/v1/ai/invoices/read',
        429,
        { code: 'daily_limit_reached', scan: true, contactEmail: 'o@x.test' },
        'T:ai_busy_today_scan o@x.test'
      ]
    ]
    for (const [url, status, body, text] of answers) {
      errorMsg.calls.reset()
      http.post(url, {}).subscribe({ error: () => undefined })
      backend.expectOne(url).flush(body, { status, statusText: 'x' })
      expect(errorMsg).toHaveBeenCalledOnceWith(text)
    }
    expect(info).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'ai.scan_allowance_exhausted' }))
    expect(info).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'ai.busy_today' }))
    errorMsg.calls.reset()
    http.post('/api/v1/ai/generate', {}).subscribe({ error: () => undefined })
    backend.expectOne('/api/v1/ai/generate').flush({ code: 'model_exhausted' }, { status: 429, statusText: 'x' })
    expect(errorMsg).not.toHaveBeenCalled()
  })

  it('plan 736: another 402 shows no budget toast and logs the http error', () => {
    http.post('/api/v1/ai/generate', {}).subscribe({ error: () => undefined })
    backend.expectOne('/api/v1/ai/generate').flush({ code: 'OTHER' }, { status: 402, statusText: 'Payment Required' })
    expect(errorMsg).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'http.error' }))
  })

  it('plan 995: a refused DELETE says the delete failed, once, and still logs save.refused', () => {
    http.delete('/api/v1/data/products/x').subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/data/products/x')
      .flush({ error: 'Bad filter' }, { status: 400, statusText: 'Bad Request' })
    expect(errorMsg).toHaveBeenCalledOnceWith('T:delete_error_generic')
    expect(error).toHaveBeenCalledOnceWith(jasmine.objectContaining({ event: 'save.refused' }))
  })

  for (const method of ['POST', 'PUT']) {
    it(`plan 995: a refused ${method} keeps the save-refused text`, () => {
      http.request(method, '/api/v1/data/products', { body: {} }).subscribe({ error: () => undefined })
      backend
        .expectOne('/api/v1/data/products')
        .flush({ error: 'Bad filter' }, { status: 400, statusText: 'Bad Request' })
      expect(errorMsg).toHaveBeenCalledOnceWith(jasmine.stringContaining('save_refused_'))
    })
  }

  it('plan 540: a GET 400 shows no toast', () => {
    http.get('/api/v1/data/products?x=1').subscribe({ error: () => undefined })
    backend
      .expectOne('/api/v1/data/products?x=1')
      .flush({ error: 'Bad filter' }, { status: 400, statusText: 'Bad Request' })
    expect(errorMsg).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(jasmine.objectContaining({ event: 'http.error' }))
  })
})

describe('authInterceptor — never replays into another business (plan 632)', () => {
  let http: HttpClient
  let backend: HttpTestingController
  let refresh$: Subject<{ token: string }>
  let refreshToken: jasmine.Spy
  let refreshing$: Subject<unknown>
  let businessOf: Record<string, string>
  const unauthorized = { status: 401, statusText: 'Unauthorized' }

  beforeEach(() => {
    refresh$ = new Subject<{ token: string }>()
    refreshing$ = new Subject<unknown>()
    refreshToken = jasmine.createSpy('refreshToken').and.callFake(() => refreshing$)
    businessOf = { old: 'b1', same: 'b1', other: 'b2' }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: UserService,
          useValue: {
            getToken: () => 'old',
            storeToken: () => undefined,
            isLoggedIn: () => true,
            tokenBusinessId: (t: string) => businessOf[t] ?? null,
            callBackendRefresh: () => refresh$,
            refreshToken,
            logout: () => new Subject<void>()
          }
        },
        { provide: LoggingService, useValue: { info: () => undefined, error: () => undefined } },
        { provide: AuthModalService, useValue: { open: () => undefined } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    // Ends the pending refresh so the interceptor's one-refresh flag is free for the next case.
    refreshing$.complete()
    backend.verify()
  })

  it('a 401 ACCESS_ENDED is never replayed: one refresh of the user, the error is rethrown', () => {
    const errors: HttpErrorResponse[] = []
    http.get('/a').subscribe({ error: (e) => errors.push(e) })
    http.get('/b').subscribe({ error: (e) => errors.push(e) })
    backend.expectOne('/a').flush({ error: 'ACCESS_ENDED' }, unauthorized)
    backend.expectOne('/b').flush({ error: 'ACCESS_ENDED' }, unauthorized)
    expect(errors.length).toBe(2)
    expect(refreshToken).toHaveBeenCalledTimes(1)
  })

  it('a refresh that returns a token of another business does not replay the request', () => {
    const errors: number[] = []
    http.post('/a', {}).subscribe({ error: (e: HttpErrorResponse) => errors.push(e.status) })
    backend.expectOne('/a').flush(null, unauthorized)
    refresh$.next({ token: 'other' })
    refresh$.complete()
    backend.expectNone('/a')
    expect(errors).toEqual([401])
    expect(refreshToken).toHaveBeenCalledTimes(1)
  })

  it('a refresh that stays in the same business still replays the request', () => {
    const results: string[] = []
    http.get<string>('/a').subscribe((r) => results.push(r))
    backend.expectOne('/a').flush(null, unauthorized)
    refresh$.next({ token: 'same' })
    refresh$.complete()
    backend.expectOne('/a').flush('A')
    expect(results).toEqual(['A'])
    expect(refreshToken).not.toHaveBeenCalled()
  })
})
