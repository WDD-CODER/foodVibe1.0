import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'

import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import type { InvoiceReadResult } from '@services/product-import.service'
import { InvoiceBatchService } from './invoice-batch.service'

const readResult = (name: string): InvoiceReadResult => ({
  header: { supplierName: name },
  supplier: { supplierKey: `name:${name}` },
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
  fileId: null
})

const image = (name: string, size = 1, lastModified = 1) =>
  new File([new Uint8Array(size)], name, { type: 'image/jpeg', lastModified })

/** A read the test ends by hand. */
interface Pending {
  file: File
  resolve: (value: InvoiceReadResult) => void
  reject: (err: unknown) => void
}

describe('InvoiceBatchService (plan 891)', () => {
  let service: InvoiceBatchService
  let readInvoice: jasmine.Spy
  let pending: Pending[]

  beforeEach(() => {
    pending = []
    readInvoice = jasmine.createSpy('readInvoice').and.callFake(
      (file: File) =>
        new Promise<InvoiceReadResult>((resolve, reject) => {
          pending.push({ file, resolve, reject })
        })
    )
    TestBed.configureTestingModule({
      providers: [
        InvoiceBatchService,
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: MetadataRegistryService, useValue: { allCategories_: signal<string[]>([]) } },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    })
    service = TestBed.inject(InvoiceBatchService)
  })

  /** Lets the awaited reads settle. */
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }
  const states = () => service.entries_().map((e) => e.state)
  const finish = async (file: File, value: InvoiceReadResult | Error) => {
    const read = pending.find((p) => p.file === file)!
    pending = pending.filter((p) => p !== read)
    if (value instanceof Error || value instanceof HttpErrorResponse) read.reject(value)
    else read.resolve(value)
    await settle()
  }

  it('three files make three separate calls, one file each', async () => {
    const files = [image('a.jpg'), image('b.jpg'), image('c.jpg')]
    service.add(files)
    await finish(files[0], readResult('a'))
    await finish(files[1], readResult('b'))
    await finish(files[2], readResult('c'))
    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(readInvoice.calls.allArgs().map((args) => args[0])).toEqual(files)
    expect(states()).toEqual(['ready', 'ready', 'ready'])
    expect(service.entries_().map((e) => e.result?.header.supplierName)).toEqual(['a', 'b', 'c'])
  })

  it('runs at most two reads at once', async () => {
    const files = [image('a.jpg'), image('b.jpg'), image('c.jpg'), image('d.jpg')]
    service.add(files)
    expect(readInvoice).toHaveBeenCalledTimes(2)
    expect(states()).toEqual(['reading', 'reading', 'queued', 'queued'])
    await finish(files[0], readResult('a'))
    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(states().filter((s) => s === 'reading').length).toBe(2)
    await finish(files[1], readResult('b'))
    await finish(files[2], readResult('c'))
    await finish(files[3], readResult('d'))
    expect(readInvoice).toHaveBeenCalledTimes(4)
  })

  it('a failed read marks only its own entry failed; the others reach ready', async () => {
    const files = [image('a.jpg'), image('b.jpg'), image('c.jpg')]
    service.add(files)
    await finish(files[0], new HttpErrorResponse({ status: 502 }))
    await finish(files[1], readResult('b'))
    await finish(files[2], readResult('c'))
    expect(states()).toEqual(['failed', 'ready', 'ready'])
    expect(service.entries_()[0].errorKey).toBe('import_file_failed')
  })

  it('refuses a file that is not an image or PDF, or is too large, with no call', () => {
    const text = new File(['x'], 'notes.txt', { type: 'text/plain' })
    const bigPdf = new File([new Uint8Array(1_400_000)], 'big.pdf', { type: 'application/pdf' })
    service.add([text, bigPdf])
    expect(readInvoice).not.toHaveBeenCalled()
    expect(states()).toEqual(['rejected', 'rejected'])
    expect(service.entries_().map((e) => e.errorKey)).toEqual(['import_batch_bad_type', 'import_batch_too_large'])
  })

  it('a file past ten is refused as too many', () => {
    const files = Array.from({ length: 11 }, (_, i) => image(`f${i}.jpg`))
    service.add(files)
    expect(states().filter((s) => s === 'rejected').length).toBe(1)
    expect(service.entries_()[10].errorKey).toBe('import_batch_too_many')
  })

  it('removing an entry before its read ends drops its result', async () => {
    const files = [image('a.jpg'), image('b.jpg')]
    service.add(files)
    const id = service.entries_()[0].id
    service.remove(id)
    await finish(files[0], readResult('a'))
    await finish(files[1], readResult('b'))
    expect(service.entries_().map((e) => e.file)).toEqual([files[1]])
    expect(states()).toEqual(['ready'])
  })

  it('a retry of a failed entry reads only that file', async () => {
    const files = [image('a.jpg'), image('b.jpg')]
    service.add(files)
    await finish(files[0], new Error('boom'))
    await finish(files[1], readResult('b'))
    readInvoice.calls.reset()
    service.retry(service.entries_()[0].id)
    expect(readInvoice).toHaveBeenCalledOnceWith(files[0], [])
    await finish(files[0], readResult('a'))
    expect(states()).toEqual(['ready', 'ready'])
  })

  it('the same file chosen twice (name, size, last-modified) is listed once', async () => {
    service.add([image('a.jpg', 3, 7)])
    service.add([image('a.jpg', 3, 7), image('a.jpg', 3, 8)])
    expect(service.entries_().length).toBe(2)
    expect(readInvoice).toHaveBeenCalledTimes(2)
    for (const read of [...pending]) await finish(read.file, readResult('x'))
  })

  it('ignores a read that ends after the batch is gone', async () => {
    const file = image('a.jpg')
    service.add([file])
    service.ngOnDestroy()
    await finish(file, readResult('a'))
    expect(states()).toEqual(['reading'])
  })
})
