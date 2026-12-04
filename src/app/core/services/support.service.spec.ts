import { TestBed } from '@angular/core/testing'
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing'
import { SupportService } from './support.service'

describe('SupportService (plan 840)', () => {
  let service: SupportService
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] })
    service = TestBed.inject(SupportService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('posts the page without its query and the message', async () => {
    const done = service.send({ kind: 'problem', message: 'לא עובד', page: '/dashboard?x=1#top' })
    const req = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports'))
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ kind: 'problem', message: 'לא עובד', page: '/dashboard' })
    req.flush({ id: 'r1' })
    expect(await done).toEqual({ ok: true })
  })

  it('maps 429 to rate_limited and another failure to failed', async () => {
    const first = service.send({ kind: 'idea', message: 'רעיון טוב', page: '/' })
    http.expectOne((r) => r.url.endsWith('/reports')).flush({ error: 'x' }, { status: 429, statusText: 'Too Many' })
    expect(await first).toEqual({ ok: false, reason: 'rate_limited' })
    const second = service.send({ kind: 'idea', message: 'רעיון טוב', page: '/' })
    http.expectOne((r) => r.url.endsWith('/reports')).flush({ error: 'x' }, { status: 500, statusText: 'Err' })
    expect(await second).toEqual({ ok: false, reason: 'failed' })
  })

  it('reads the config once', async () => {
    const first = service.config()
    http.expectOne((r) => r.url.endsWith('/api/v1/support/config')).flush({ whatsappUrl: 'https://wa.me/972501234567' })
    await first
    await service.config()
    expect(service.whatsappUrl_()).toBe('https://wa.me/972501234567')
  })

  it('lists with the status, sets a status and deletes at the right URLs', async () => {
    const list = service.list('new')
    http.expectOne((r) => r.url.endsWith('/api/v1/support/reports?status=new')).flush({ rows: [] })
    expect(await list).toEqual([])
    const set = service.setStatus('r1', 'done')
    const patch = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports/r1'))
    expect(patch.request.method).toBe('PATCH')
    expect(patch.request.body).toEqual({ status: 'done' })
    patch.flush({ ok: true })
    await set
    const del = service.remove('r1')
    const delReq = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports/r1'))
    expect(delReq.request.method).toBe('DELETE')
    delReq.flush({ ok: true })
    await del
  })
})
