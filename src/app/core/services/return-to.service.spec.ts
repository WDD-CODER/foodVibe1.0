import { TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter, Router, UrlTree } from '@angular/router'
import { ReturnToService } from './return-to.service'

describe('ReturnToService (plan 651)', () => {
  const service = new ReturnToService()

  it('accepts only an in-app path', () => {
    expect(service.safeUrl('/inventory/count')).toBe('/inventory/count')
    expect(service.safeUrl('//evil.example')).toBeNull()
    expect(service.safeUrl('https://evil.example')).toBeNull()
    expect(service.safeUrl('inventory/count')).toBeNull()
    expect(service.safeUrl(null)).toBeNull()
  })

  it('gives the kept line back once', () => {
    service.setPending({ spoken: 'אבוקדו', quantity: 2, unit: 'kg' })
    expect(service.takePending()).toEqual({ spoken: 'אבוקדו', quantity: 2, unit: 'kg' })
    expect(service.takePending()).toBeNull()
  })
})

describe('ReturnToService (plan 782)', () => {
  let service: ReturnToService
  let router: Router

  const routeWith = (query: Record<string, string>): ActivatedRoute =>
    ({ snapshot: { queryParamMap: convertToParamMap(query) } }) as unknown as ActivatedRoute

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] })
    service = TestBed.inject(ReturnToService)
    router = TestBed.inject(Router)
  })

  /** The URL a spy on `navigateByUrl` was given, as text. */
  const sentUrl = (spy: jasmine.Spy): string => {
    const target = spy.calls.mostRecent().args[0] as string | UrlTree
    return typeof target === 'string' ? target : router.serializeUrl(target)
  }

  it('backUrl gives the safe returnUrl, else the fallback', () => {
    expect(service.backUrl(routeWith({ returnUrl: '/x' }), '/list')).toBe('/x')
    expect(service.backUrl(routeWith({ returnUrl: '//evil.com' }), '/list')).toBe('/list')
    expect(service.backUrl(routeWith({ returnUrl: 'https://x' }), '/list')).toBe('/list')
    expect(service.backUrl(routeWith({}), '/list')).toBe('/list')
  })

  it('goBack keeps the query string of the back URL', async () => {
    const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true)
    await service.goBack(routeWith({ returnUrl: '/inventory/count?tab=a' }), '/inventory/list')
    expect(sentUrl(spy)).toBe('/inventory/count?tab=a')
  })

  it('goBack adds extra query params to the ones the back URL has', async () => {
    const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true)
    await service.goBack(routeWith({ returnUrl: '/inventory/count?tab=a' }), '/inventory/list', {
      queryParams: { addedProduct: 'p1' }
    })
    expect(sentUrl(spy)).toBe('/inventory/count?tab=a&addedProduct=p1')
  })

  it('goBack goes to the fallback without a returnUrl', async () => {
    const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true)
    await service.goBack(routeWith({}), '/inventory/list')
    expect(sentUrl(spy)).toBe('/inventory/list')
  })

  it('takeDraft gives the value once, then null', () => {
    service.keepDraft('page', { amount: 3 })
    expect(service.takeDraft<{ amount: number }>('page')).toEqual({ amount: 3 })
    expect(service.takeDraft('page')).toBeNull()
  })

  it('plan 905: peekDraft reads the value without taking it', () => {
    service.keepDraft('page', 5)
    expect(service.peekDraft<number>('page')).toBe(5)
    expect(service.peekDraft<number>('page')).toBe(5)
    expect(service.takeDraft<number>('page')).toBe(5)
    expect(service.peekDraft('page')).toBeNull()
  })

  it('leaveFor with commands adds returnUrl and the query params, and keeps the draft', async () => {
    spyOnProperty(router, 'url').and.returnValue('/menu-intelligence/m1')
    const spy = spyOn(router, 'navigate').and.resolveTo(true)
    await service.leaveFor(['/menu-design', 'd1'], { queryParams: { a: 'b' }, draft: { key: 'k', value: 7 } })
    expect(spy).toHaveBeenCalledWith(['/menu-design', 'd1'], {
      queryParams: { a: 'b', returnUrl: '/menu-intelligence/m1' }
    })
    expect(service.takeDraft<number>('k')).toBe(7)
  })

  it('leaveFor with a URL adds returnUrl to its query', async () => {
    spyOnProperty(router, 'url').and.returnValue('/inventory/invoices')
    const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true)
    await service.leaveFor('/inventory/import', {})
    expect(sentUrl(spy)).toBe('/inventory/import?returnUrl=%2Finventory%2Finvoices')
  })

  it('leaveFor keeps a returnUrl the page passes itself', async () => {
    const spy = spyOn(router, 'navigate').and.resolveTo(true)
    await service.leaveFor(['/menu-design'], { queryParams: { returnUrl: '/menu-intelligence/m9' } })
    expect(spy).toHaveBeenCalledWith(['/menu-design'], { queryParams: { returnUrl: '/menu-intelligence/m9' } })
  })

  it('leaveFor skips the leave question only while its navigation runs (resolved)', async () => {
    let duringNavigation = false
    spyOn(router, 'navigate').and.callFake(async () => {
      duringNavigation = service.consumeSkipLeaveQuestion()
      return true
    })
    await service.leaveFor(['/x'], {})
    expect(duringNavigation).toBeTrue()
    expect(service.consumeSkipLeaveQuestion()).toBeFalse()
  })

  it('leaveFor clears the flag when no guard read it (resolved and rejected)', async () => {
    const spy = spyOn(router, 'navigate').and.resolveTo(false)
    await service.leaveFor(['/x'], {})
    expect(service.consumeSkipLeaveQuestion()).toBeFalse()
    spy.and.rejectWith(new Error('no route'))
    await expectAsync(service.leaveFor(['/x'], {})).toBeRejected()
    expect(service.consumeSkipLeaveQuestion()).toBeFalse()
  })
})
