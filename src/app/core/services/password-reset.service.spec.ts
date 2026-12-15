import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { PasswordResetService } from './password-reset.service'

describe('PasswordResetService', () => {
  let service: PasswordResetService
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(PasswordResetService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  const match = (part: string) => http.expectOne((r) => r.url.endsWith(part))
  // The password is hashed first, so the request appears a moment later.
  const waitFor = async (part: string) => {
    for (let i = 0; i < 200; i++) {
      const found = http.match((r) => r.url.endsWith(part))
      if (found.length) return found[0]
      await new Promise((r) => setTimeout(r, 20))
    }
    throw new Error('no request: ' + part)
  }

  it('requestLink posts the trimmed email and resolves on 200', async () => {
    const p = service.requestLink(' a@b.co ')
    const req = match('forgot-password')
    expect(req.request.body).toEqual({ email: 'a@b.co' })
    req.flush({ ok: true })
    await expectAsync(p).toBeResolved()
  })

  it('requestLink maps 429 and other failures', async () => {
    const p1 = service.requestLink('a@b.co')
    match('forgot-password').flush({}, { status: 429, statusText: 'x' })
    await expectAsync(p1).toBeRejectedWithError('RATE_LIMITED')
    const p2 = service.requestLink('a@b.co')
    match('forgot-password').flush({}, { status: 500, statusText: 'x' })
    await expectAsync(p2).toBeRejectedWithError('SERVER_DOWN')
  })

  it('setNewPassword sends the token and the trimmed plain password', async () => {
    const p = service.setNewPassword('tok', ' Password1 ')
    const req = await waitFor('reset-password')
    expect(req.request.body).toEqual({ token: 'tok', password: 'Password1' })
    req.flush({ ok: true })
    await expectAsync(p).toBeResolved()
  })

  it('setNewPassword maps the error answers', async () => {
    const cases: [number, Record<string, string>, string][] = [
      [400, { error: 'RESET_LINK_INVALID' }, 'RESET_LINK_INVALID'],
      [400, { error: 'INVALID_PASSWORD_FORMAT' }, 'INVALID_PASSWORD_FORMAT'],
      [400, { error: 'PASSWORD_SAME_AS_OLD' }, 'PASSWORD_SAME_AS_OLD'],
      [429, {}, 'RATE_LIMITED'],
      [500, {}, 'SERVER_DOWN']
    ]
    for (const [status, body, msg] of cases) {
      const p = service.setNewPassword('tok', 'Password1')
      const req = await waitFor('reset-password')
      req.flush(body, { status, statusText: 'x' })
      await expectAsync(p).toBeRejectedWithError(msg)
    }
  })
})
