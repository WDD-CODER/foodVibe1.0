import { fakeAsync, TestBed, tick, discardPeriodicTasks } from '@angular/core/testing'
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { serverWakingInterceptor } from './server-waking.interceptor'
import { ServerWakingService } from '@services/server-waking.service'
import { API } from '@services/http-storage.adapter'
import { environment } from '../../../environments/environment'

describe('serverWakingInterceptor + ServerWakingService (plan 795)', () => {
  let http: HttpClient
  let backend: HttpTestingController
  let waking: ServerWakingService
  const healthUrl = () => environment.authApiUrl + API.health

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([serverWakingInterceptor])), provideHttpClientTesting()]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
    waking = TestBed.inject(ServerWakingService)
  })

  it('sets isWaking_ when the request waits 8s and the probe is silent for 3s more', fakeAsync(() => {
    http.get('/api/v1/data/x').subscribe()
    tick(7_999)
    backend.expectNone(healthUrl())
    tick(1)
    backend.expectOne(healthUrl())
    tick(2_999)
    expect(waking.isWaking_()).toBeFalse()
    tick(1)
    expect(waking.isWaking_()).toBeTrue()
    backend.expectOne('/api/v1/data/x').flush({})
    expect(waking.isWaking_()).toBeFalse()
  }))

  it('clears isWaking_ when the probe answers, even with an error status', fakeAsync(() => {
    http.get('/api/v1/data/x').subscribe()
    tick(11_000)
    expect(waking.isWaking_()).toBeTrue()
    backend.expectOne(healthUrl()).flush('x', { status: 503, statusText: 'Unavailable' })
    expect(waking.isWaking_()).toBeFalse()
    backend.expectOne('/api/v1/data/x').flush({})
  }))

  it('never sets isWaking_ when the probe answers quickly', fakeAsync(() => {
    http.get('/api/v1/data/x').subscribe()
    tick(8_000)
    backend.expectOne(healthUrl()).flush({})
    tick(5_000)
    expect(waking.isWaking_()).toBeFalse()
    backend.expectOne('/api/v1/data/x').flush({})
  }))

  it('never sets isWaking_ when the probe fails with status 0', fakeAsync(() => {
    http.get('/api/v1/data/x').subscribe()
    tick(8_000)
    backend.expectOne(healthUrl()).error(new ProgressEvent('error'))
    tick(5_000)
    expect(waking.isWaking_()).toBeFalse()
    backend.expectOne('/api/v1/data/x').flush({})
  }))

  it('never watches the log ingest URL or the probe itself', fakeAsync(() => {
    http.post(API.log, {}).subscribe()
    tick(20_000)
    backend.expectNone(healthUrl())
    backend.expectOne(API.log).flush({})
    expect(waking.isWaking_()).toBeFalse()
  }))

  it('starts only one probe at a time', fakeAsync(() => {
    http.get('/api/v1/data/a').subscribe()
    http.get('/api/v1/data/b').subscribe()
    tick(8_000)
    expect(backend.match(healthUrl()).length).toBe(1)
    backend.match(() => true)
    discardPeriodicTasks()
  }))
})
