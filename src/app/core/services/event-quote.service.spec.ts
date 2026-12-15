import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { environment } from '../../../environments/environment'
import { EventQuoteService } from './event-quote.service'
import type { EventQuoteInput } from '@schemas/entities/event-quote.schema'

describe('EventQuoteService', () => {
  let service: EventQuoteService
  let backend: HttpTestingController
  const base = `${environment.apiUrl}/api/v1/events/e1/quotes`

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(EventQuoteService)
    backend = TestBed.inject(HttpTestingController)
  })
  afterEach(() => backend.verify())

  it('lists the versions of an event', async () => {
    const result = service.list('e1')
    const req = backend.expectOne(base)
    expect(req.request.method).toBe('GET')
    req.flush([])
    expect(await result).toEqual([])
  })

  it('creates a version with the body as given', async () => {
    const input = {
      eventName: 'x',
      guestCount: 1,
      pricePerGuest: 1,
      vatRatePct: 0,
      total: 1,
      vatAmount: 0,
      netTotal: 1,
      sections: [],
      validityDays: 14
    } as EventQuoteInput
    const result = service.create('e1', input)
    const req = backend.expectOne(base)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual(input)
    req.flush({ version: 1 })
    expect(await result).toEqual(jasmine.objectContaining({ version: 1 }))
  })

  it('sends by email, marks sent and withdraws on the version routes', async () => {
    const email = service.sendEmail('e1', 'q1', 'a@b.co')
    const r1 = backend.expectOne(`${base}/q1/email`)
    expect(r1.request.body).toEqual({ to: 'a@b.co' })
    r1.flush({})
    await email
    const sent = service.markSent('e1', 'q1', 'whatsapp')
    const r2 = backend.expectOne(`${base}/q1/sent`)
    expect(r2.request.body).toEqual({ via: 'whatsapp' })
    r2.flush({})
    await sent
    const withdrawn = service.withdraw('e1', 'q1')
    const r3 = backend.expectOne(`${base}/q1/withdraw`)
    expect(r3.request.method).toBe('POST')
    r3.flush({})
    await withdrawn
  })

  it('builds the link from the browser origin', () => {
    expect(service.linkOf('tok')).toBe(`${window.location.origin}/q/tok`)
  })
})
