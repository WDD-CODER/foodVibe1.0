import { KITCHEN_PACK } from '@schemas/testing/kitchen-pack-fixture'
import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { PlatformAdminService, type AdminTermRow } from './platform-admin.service'

describe('PlatformAdminService.loadTerms', () => {
  it('GETs the admin taxonomy for the kind and fills termRows_', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const service = TestBed.inject(PlatformAdminService)
    const http = TestBed.inject(HttpTestingController)
    const rows: AdminTermRow[] = [
      {
        id: 't1',
        businessId: 'bA',
        businessName: 'A',
        key: 'k',
        phase: 'site_visit',
        section: 'space',
        answerType: 'status',
        environments: null,
        hint: null,
        createdAt: 1
      }
    ]
    const done = service.loadTerms('logisticsItem')
    const req = http.expectOne((r) => r.url.endsWith('/admin/taxonomy') && r.params.get('kind') === 'logisticsItem')
    req.flush({ rows })
    await done
    expect(service.termRows_()).toEqual(rows)
    http.verify()
  })
})

describe('PlatformAdminService learning reads (plan 630)', () => {
  it('GETs the learning stats with the days', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const service = TestBed.inject(PlatformAdminService)
    const http = TestBed.inject(HttpTestingController)
    const body = {
      days: 90,
      from: 'a',
      to: 'b',
      flows: [],
      brain: { suppliers: 1, names: 2, businesses: 3 },
      privateBusinesses: 0,
      truncated: false
    }
    const done = service.getLearningStats()
    const req = http.expectOne((r) => r.url.endsWith('/admin/learning/stats') && r.params.get('days') === '90')
    req.flush(body)
    expect(await done).toEqual(body)
    http.verify()
  })

  it('GETs the file store status', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const service = TestBed.inject(PlatformAdminService)
    const http = TestBed.inject(HttpTestingController)
    const done = service.getLearningStatus()
    http.expectOne((r) => r.url.endsWith('/admin/learning/status')).flush({ fileStore: false })
    expect(await done).toEqual({ fileStore: false })
    http.verify()
  })
})

describe('PlatformAdminService.getPlatformHistory (plan 638)', () => {
  it('GETs the history of the business and returns the unwrapped rows', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const service = TestBed.inject(PlatformAdminService)
    const http = TestBed.inject(HttpTestingController)
    const rows = [{ at: 1, by: 'u', byName: 'N', reason: 'because', changed: ['modules'] }]
    const done = service.getPlatformHistory('b1')
    http.expectOne((r) => r.url.endsWith('/admin/businesses/b1/platform-history')).flush({ rows })
    expect(await done).toEqual(rows)
    http.verify()
  })
})

describe('PlatformAdminService.eraseLearnedData (plan 639)', () => {
  it('POSTs the reason to the erase route and returns the unwrapped counts', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const service = TestBed.inject(PlatformAdminService)
    const http = TestBed.inject(HttpTestingController)
    const counts = {
      promoted: 1,
      drafts: 2,
      aliasesPulled: 3,
      aliasesDeleted: 0,
      profilesPulled: 1,
      profilesDeleted: 0
    }
    const done = service.eraseLearnedData('b1', 'the business asked')
    const req = http.expectOne((r) => r.url.endsWith('/admin/businesses/b1/erase-learned'))
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ reason: 'the business asked' })
    req.flush({ ok: true, counts })
    expect(await done).toEqual(counts)
    http.verify()
  })
})

describe('PlatformAdminService kitchens (ADR 0041)', () => {
  const setup = () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    return { service: TestBed.inject(PlatformAdminService), http: TestBed.inject(HttpTestingController) }
  }

  it('loadKitchen posts the file and still answers when the table reload fails', async () => {
    const { service, http } = setup()
    const done = service.loadKitchen(KITCHEN_PACK)
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/admin/kitchens'))
    expect(req.request.body).toEqual(KITCHEN_PACK)
    const made = { businessId: 'b9', name: 'x', products: 8, dishes: 4 }
    req.flush(made)
    await Promise.resolve()
    http.expectOne((r) => r.url.endsWith('/admin/businesses')).flush({}, { status: 500, statusText: 'x' })
    expect(await done).toEqual(made)
  })

  it('the owner link is made, read and ended under the kitchen', async () => {
    const { service, http } = setup()
    const open = { createdAt: 1, expiresAt: 2, status: 'pending' as const }
    const at = (method: string) =>
      http.expectOne((r) => r.method === method && r.url.endsWith('/admin/kitchens/b9/owner-link'))
    const read = service.getOwnerLink('b9')
    at('GET').flush({ link: null, open })
    expect(await read).toEqual(open)
    const make = service.makeOwnerLink('b9')
    at('POST').flush({ link: 'https://x.example/join/t', open })
    expect((await make).link).toBe('https://x.example/join/t')
    const end = service.cancelOwnerLink('b9')
    at('DELETE').flush({ ok: true })
    await end
    http.verify()
  })
})
