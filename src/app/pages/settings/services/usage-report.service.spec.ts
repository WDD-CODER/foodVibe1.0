import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { LoggingService } from '@services/logging.service'
import { UsageReport, UsageReportService } from './usage-report.service'

const kind = { calls: 0, failedCalls: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 }
const REPORT: UsageReport = {
  from: '2026-11-01',
  to: '2026-11-30',
  days: 30,
  actions: { writes: 4, activeDays: 2, activePeople: 1 },
  ai: { regular: kind, scans: kind, totalTokens: 0 },
  months: []
}

describe('UsageReportService (plan 842)', () => {
  let service: UsageReportService
  let http: HttpTestingController
  let logging: jasmine.SpyObj<LoggingService>
  const match = () => http.match((r) => r.url.endsWith('/business/usage-report'))

  beforeEach(() => {
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['error', 'warn'])
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: LoggingService, useValue: logging }]
    })
    service = TestBed.inject(UsageReportService)
    http = TestBed.inject(HttpTestingController)
  })

  it('reads the period with from and to and keeps loading until the answer arrives', async () => {
    const done = service.load('2026-11-01', '2026-11-30')
    expect(service.isLoading_()).toBeTrue()
    const [req] = match()
    expect(req.request.method).toBe('GET')
    expect(req.request.params.get('from')).toBe('2026-11-01')
    expect(req.request.params.get('to')).toBe('2026-11-30')
    req.flush(REPORT)
    await done
    expect(service.isLoading_()).toBeFalse()
    expect(service.report_()).toEqual(REPORT)
    expect(service.hasError_()).toBeFalse()
  })

  it('a failed read sets the error, clears the numbers and logs', async () => {
    const done = service.load('2026-11-01', '2026-11-30')
    match()[0].flush({ error: 'Server error' }, { status: 500, statusText: 'Server Error' })
    await done
    expect(service.hasError_()).toBeTrue()
    expect(service.report_()).toBeNull()
    expect(service.isLoading_()).toBeFalse()
    expect(logging.error).toHaveBeenCalled()
  })

  it('a retry after a failure clears the error and shows the answer', async () => {
    const first = service.load('2026-11-01', '2026-11-30')
    match()[0].flush(null, { status: 500, statusText: 'Server Error' })
    await first
    const second = service.load('2026-11-01', '2026-11-30')
    expect(service.hasError_()).toBeFalse()
    match()[0].flush(REPORT)
    await second
    expect(service.report_()).toEqual(REPORT)
  })

  it('the older answer is dropped when the period changed while it was running', async () => {
    const older = service.load('2026-10-01', '2026-10-31')
    const newer = service.load('2026-11-01', '2026-11-30')
    const [first, second] = match()
    second.flush(REPORT)
    await newer
    first.flush({ ...REPORT, from: '2026-10-01', to: '2026-10-31' })
    await older
    expect(service.report_()?.from).toBe('2026-11-01')
    expect(service.isLoading_()).toBeFalse()
  })
})
