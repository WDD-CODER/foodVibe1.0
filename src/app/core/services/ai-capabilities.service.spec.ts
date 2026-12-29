import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { AiCapabilitiesService } from './ai-capabilities.service'

describe('AiCapabilitiesService', () => {
  let service: AiCapabilitiesService
  let http: HttpTestingController
  const isCapabilities = (r: { url: string }) => r.url.endsWith('/api/v1/ai/capabilities')
  const claude = { provider: 'claude', images: true, pdf: true, tools: true, audio: false, imageOutput: false }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(AiCapabilitiesService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('counts every capability as available until the answer is here, then reads it once', async () => {
    const loading = service.load()
    expect(service.lacks('audio')).toBeFalse()
    http.expectOne(isCapabilities).flush(claude)
    await loading

    expect(service.lacks('audio')).toBeTrue()
    expect(service.lacks('images')).toBeFalse()
    await service.load()
    http.expectNone(isCapabilities)
  })

  it('keeps every capability available after a failed read, and asks again', async () => {
    const failed = service.load()
    http.expectOne(isCapabilities).flush('no', { status: 500, statusText: 'Server error' })
    await failed
    expect(service.lacks('audio')).toBeFalse()

    const again = service.load()
    http.expectOne(isCapabilities).flush(claude)
    await again
    expect(service.lacks('audio')).toBeTrue()
  })

  it('forgets the answer at sign-out, also one still on its way', async () => {
    const loading = service.load()
    const request = http.expectOne(isCapabilities)
    service.reset()
    request.flush(claude)
    await loading
    expect(service.lacks('audio')).toBeFalse()
  })
})
