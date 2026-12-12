import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import type { InvoiceReadResult } from '@services/product-import.service'
import { INVOICE_BATCH_MAX, InvoiceBatchService } from './invoice-batch.service'

const answer = (name: string): InvoiceReadResult => ({
  header: {},
  supplier: { supplierKey: 'name:x' },
  rows: [
    {
      name,
      baseUnit: 'kg',
      price: 1,
      purchaseUnit: null,
      purchaseQty: null,
      category: null,
      needsReview: false,
      duplicate: false
    }
  ],
  printed: [],
  truncated: false,
  draftId: null,
  fileId: 'f'
})

const file = (name: string, type = 'image/jpeg') => new File([name], name, { type, lastModified: 1 })
const tick = () => new Promise((resolve) => setTimeout(resolve))

describe('InvoiceBatchService', () => {
  let service: InvoiceBatchService
  let readInvoice: jasmine.Spy
  let pending: { file: File; resolve: (r: InvoiceReadResult) => void; reject: (e: unknown) => void }[]

  beforeEach(() => {
    pending = []
    readInvoice = jasmine
      .createSpy('readInvoice')
      .and.callFake((f: File) => new Promise((resolve, reject) => pending.push({ file: f, resolve, reject })))
    TestBed.configureTestingModule({
      providers: [
        InvoiceBatchService,
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: MetadataRegistryService, useValue: { allCategories_: signal<string[]>([]) } },
        { provide: LoggingService, useValue: { error: () => undefined } }
      ]
    })
    service = TestBed.inject(InvoiceBatchService)
  })

  const statuses = () => service.entries_().map((e) => e.status)

  async function finish(index: number): Promise<void> {
    pending[index].resolve(answer(pending[index].file.name))
    await tick()
  }

  it('reads three files with three calls, one file each, at most two at a time', async () => {
    const files = [file('a'), file('b'), file('c')]
    service.add(files)
    expect(readInvoice.calls.count()).toBe(2)
    expect(statuses()).toEqual(['reading', 'reading', 'queued'])
    await finish(0)
    expect(readInvoice.calls.count()).toBe(3)
    expect(readInvoice.calls.allArgs().map((args) => args[0])).toEqual(files)
    await finish(1)
    await finish(2)
    expect(statuses()).toEqual(['ready', 'ready', 'ready'])
    expect(service.entries_().map((e) => e.read!.result.rows[0].name)).toEqual(['a', 'b', 'c'])
  })

  it('a failed read marks only its own entry', async () => {
    service.add([file('a'), file('b'), file('c')])
    pending[0].reject(new HttpErrorResponse({ status: 502 }))
    await tick()
    await finish(1)
    await finish(2)
    expect(statuses()).toEqual(['failed', 'ready', 'ready'])
    expect(service.entries_()[0].errorKey).toBe('import_file_failed')
  })

  it('an answer with no lines is a failed read', async () => {
    service.add([file('a')])
    pending[0].resolve({ ...answer('a'), rows: [] })
    await tick()
    expect(statuses()).toEqual(['failed'])
    expect(service.entries_()[0].errorKey).toBe('import_nothing_found')
  })

  it('rejects a wrong type, a PDF over the cap and a file past the limit, with no call', () => {
    const big = new File([new Uint8Array(1_500_000)], 'big.pdf', { type: 'application/pdf' })
    service.add([file('a.gif', 'image/gif'), big])
    expect(statuses()).toEqual(['rejected', 'rejected'])
    expect(service.entries_().map((e) => e.errorKey)).toEqual(['import_batch_bad_type', 'import_batch_too_large'])
    expect(readInvoice).not.toHaveBeenCalled()

    service.add(Array.from({ length: INVOICE_BATCH_MAX + 1 }, (_, i) => file(`f${i}`)))
    const last = service.entries_().at(-1)!
    expect(last.status).toBe('rejected')
    expect(last.errorKey).toBe('import_batch_too_many')
    expect(readInvoice.calls.count()).toBe(2)
  })

  it('marks an image the reader cannot shrink enough as rejected', async () => {
    service.add([file('a')])
    pending[0].reject(new Error('FILE_TOO_LARGE'))
    await tick()
    expect(statuses()).toEqual(['rejected'])
    expect(service.entries_()[0].errorKey).toBe('import_batch_too_large')
  })

  it('drops the result of an entry removed before its read ends', async () => {
    service.add([file('a'), file('b')])
    service.remove(service.entries_()[0].id)
    await finish(0)
    expect(service.entries_().map((e) => e.file.name)).toEqual(['b'])
    expect(statuses()).toEqual(['reading'])
  })

  it('a retry reads only that file', async () => {
    service.add([file('a'), file('b')])
    pending[0].reject(new HttpErrorResponse({ status: 502 }))
    await tick()
    await finish(1)
    readInvoice.calls.reset()
    service.retry(service.entries_()[0].id)
    expect(readInvoice.calls.count()).toBe(1)
    expect(readInvoice.calls.mostRecent().args[0].name).toBe('a')
    expect(statuses()).toEqual(['reading', 'ready'])
  })

  it('lists the same file chosen twice once', () => {
    service.add([file('a')])
    service.add([file('a')])
    expect(service.entries_().length).toBe(1)
    expect(readInvoice.calls.count()).toBe(1)
  })
})
