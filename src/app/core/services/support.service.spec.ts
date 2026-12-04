import { TestBed } from '@angular/core/testing'
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing'
import { LoggingService } from './logging.service'
import { SupportService, supportPage } from './support.service'

describe('SupportService (plan 840)', () => {
  let service: SupportService
  let http: HttpTestingController
  let warn: jasmine.Spy

  beforeEach(() => {
    warn = jasmine.createSpy('warn')
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: LoggingService, useValue: { warn } }]
    })
    service = TestBed.inject(SupportService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('cuts the page at the query and the hash', () => {
    expect(supportPage('/recipes/1?token=abc#top')).toBe('/recipes/1')
  })

  it('send posts the cut page and the message', async () => {
    const done = service.send({ kind: 'problem', message: 'הכפתור לא עובד', page: '/dashboard?x=1' })
    const req = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports'))
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ kind: 'problem', message: 'הכפתור לא עובד', page: '/dashboard' })
    req.flush({ id: 'r1' }, { status: 201, statusText: 'Created' })
    expect(await done).toEqual({ ok: true })
  })

  it('maps 429 to rate_limited and another failure to failed', async () => {
    const limited = service.send({ kind: 'idea', message: 'a good idea', page: '/' })
    http
      .expectOne((r) => r.url.endsWith('/api/v1/support/reports'))
      .flush({ error: 'Too many reports' }, { status: 429, statusText: 'Too Many' })
    expect(await limited).toEqual({ ok: false, reason: 'rate_limited' })
    const failed = service.send({ kind: 'idea', message: 'a good idea', page: '/' })
    http.expectOne((r) => r.url.endsWith('/api/v1/support/reports')).flush({}, { status: 500, statusText: 'Error' })
    expect(await failed).toEqual({ ok: false, reason: 'failed' })
  })

  it('reads the config once and keeps the WhatsApp link', async () => {
    const first = service.config()
    const second = service.config()
    http.expectOne((r) => r.url.endsWith('/api/v1/support/config')).flush({ whatsappUrl: 'https://wa.me/972501234567' })
    await Promise.all([first, second])
    await service.config()
    http.expectNone((r) => r.url.endsWith('/api/v1/support/config'))
    expect(service.whatsappUrl_()).toBe('https://wa.me/972501234567')
  })

  it('a failed config read leaves the link null and logs a warning', async () => {
    const done = service.config()
    http.expectOne((r) => r.url.endsWith('/api/v1/support/config')).flush({}, { status: 500, statusText: 'Error' })
    await done
    expect(service.whatsappUrl_()).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  it('list passes the status, setStatus and remove call the right URLs', async () => {
    const listed = service.list('new')
    const listReq = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports?status=new'))
    expect(listReq.request.method).toBe('GET')
    listReq.flush({ rows: [] })
    expect(await listed).toEqual([])

    const all = service.list()
    http.expectOne((r) => r.url.endsWith('/api/v1/support/reports')).flush({ rows: [] })
    await all

    const patched = service.setStatus('r1', 'done')
    const patchReq = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports/r1'))
    expect(patchReq.request.method).toBe('PATCH')
    expect(patchReq.request.body).toEqual({ status: 'done' })
    patchReq.flush({ ok: true })
    await patched

    const removed = service.remove('r1')
    const delReq = http.expectOne((r) => r.url.endsWith('/api/v1/support/reports/r1'))
    expect(delReq.request.method).toBe('DELETE')
    delReq.flush({ ok: true })
    await removed
  })
})
