import { TestBed } from '@angular/core/testing'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'
import { InvoiceDataService } from './invoice-data.service'

describe('InvoiceDataService', () => {
  let service: InvoiceDataService
  let query: jasmine.Spy
  let logging: jasmine.SpyObj<LoggingService>

  beforeEach(() => {
    query = jasmine.createSpy('query').and.resolveTo([{ _id: 'i1' }])
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['error', 'info'])
    TestBed.configureTestingModule({
      providers: [
        { provide: StorageService, useValue: { query } },
        { provide: LoggingService, useValue: logging }
      ]
    })
    service = TestBed.inject(InvoiceDataService)
  })

  it('does not load by itself and reloads on demand', async () => {
    expect(query).not.toHaveBeenCalled()
    await service.reloadFromStorage()
    expect(query).toHaveBeenCalledWith('invoices')
    expect(service.allInvoices_().length).toBe(1)
  })
})
