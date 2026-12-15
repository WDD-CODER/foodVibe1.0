import { ActivatedRouteSnapshot, convertToParamMap, RouterStateSnapshot } from '@angular/router'
import { createQuoteLinkGuard } from './quote-link.guard'

describe('quoteLinkGuard', () => {
  const route = { paramMap: convertToParamMap({ token: 'abc' }) } as unknown as ActivatedRouteSnapshot
  const state = {} as RouterStateSnapshot

  it('sends the browser to the server quote page and blocks the route', () => {
    const go = jasmine.createSpy('go')
    expect(createQuoteLinkGuard('http://localhost:3003', go)(route, state)).toBeFalse()
    expect(go).toHaveBeenCalledOnceWith('http://localhost:3003/q/abc')
  })

  it('does not navigate when apiUrl is empty', () => {
    const go = jasmine.createSpy('go')
    expect(createQuoteLinkGuard('', go)(route, state)).toBeFalse()
    expect(go).not.toHaveBeenCalled()
  })
})
