import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { InvoiceReadResult } from '@services/product-import.service'
import { INVOICE_BATCH_MAX, InvoiceBatchService } from './invoice-batch.service'

interface Pending {
  file: File
  resolve: (result: InvoiceReadResult) => void
  reject: (err: unknown) => void
}

const result = (name = 'חלב'): InvoiceReadResult => ({
  header: {},
  supplier: { supplierKey: 'name:x' },
  rows: [
    {
      name,
      baseUnit: 'liter',
      price: 5,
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

const image = (name: string) => new File([name], name, { type: 'image/jpeg', lastModified: 1 })
const flush = () => new Promise((resolve) => setTimeout(resolve))

describe('InvoiceBatchService', () => {
  let service: InvoiceBatchService
  let pending: Pending[]
  let readInvoice: jasmine.Spy

  const states = () => service.entries().map((e) => e.state)

  beforeEach(() => {
    pending = []
    readInvoice = jasmine
      .createSpy('readInvoice')
      .and.callFake(
        (file: File) => new Promise<InvoiceReadResult>((resolve, reject) => pending.push({ file, resolve, reject }))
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

  it('reads three files with three calls of one file each, at most two at a time', async () => {
    const files = [image('a.jpg'), image('b.jpg'), image('c.jpg')]
    service.add(files)

    expect(readInvoice).toHaveBeenCalledTimes(2)
    expect(states()).toEqual(['reading', 'reading', 'queued'])
    pending[0].resolve(result('a'))
    await flush()

    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(readInvoice.calls.allArgs().map((args) => args[0])).toEqual(files)
    pending[1].resolve(result('b'))
    pending[2].resolve(result('c'))
    await flush()
    expect(states()).toEqual(['ready', 'ready', 'ready'])
    expect(service.entries().map((e) => e.read?.result.rows[0].name)).toEqual(['a', 'b', 'c'])
  })

  it('a failed read marks only its own entry, and a retry reads only that file', async () => {
    const files = [image('a.jpg'), image('b.jpg')]
    service.add(files)
    pending[0].reject(new HttpErrorResponse({ status: 500 }))
    pending[1].resolve(result())
    await flush()

    expect(states()).toEqual(['failed', 'ready'])
    expect(service.entries()[0].reasonKey).toBe('import_file_failed')

    service.retry(service.entries()[0].id)
    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(readInvoice.calls.mostRecent().args[0]).toBe(files[0])
    pending[2].resolve(result())
    await flush()
    expect(states()).toEqual(['ready', 'ready'])
  })

  it('a read that finds no line fails its entry', async () => {
    service.add([image('plate.jpg')])
    pending[0].resolve({ ...result(), rows: [] })
    await flush()

    expect(states()).toEqual(['failed'])
    expect(service.entries()[0].reasonKey).toBe('import_nothing_found')
  })

  it('rejects another type and an oversized PDF with a reason and no call', () => {
    service.add([
      new File(['x'], 'a.txt', { type: 'text/plain' }),
      new File([new Uint8Array(1_400_000)], 'big.pdf', { type: 'application/pdf' })
    ])

    expect(states()).toEqual(['rejected', 'rejected'])
    expect(service.entries().map((e) => e.reasonKey)).toEqual(['import_batch_bad_type', 'import_batch_too_large'])
    expect(readInvoice).not.toHaveBeenCalled()
  })

  it('rejects an image the read finds too large', async () => {
    service.add([image('huge.jpg')])
    pending[0].reject(new Error('FILE_TOO_LARGE'))
    await flush()

    expect(states()).toEqual(['rejected'])
    expect(service.entries()[0].reasonKey).toBe('import_batch_too_large')
  })

  it('lists a file past the limit as rejected', () => {
    service.add(Array.from({ length: INVOICE_BATCH_MAX + 1 }, (_, i) => image(`${i}.jpg`)))

    expect(service.entries().length).toBe(INVOICE_BATCH_MAX + 1)
    expect(service.entries()[INVOICE_BATCH_MAX].reasonKey).toBe('import_batch_too_many')
  })

  it('drops the result of an entry removed before its read ends', async () => {
    service.add([image('a.jpg'), image('b.jpg')])
    service.remove(service.entries()[0].id)
    pending[0].resolve(result('a'))
    await flush()

    expect(service.entries().map((e) => e.file.name)).toEqual(['b.jpg'])
  })

  it('lists the same file chosen twice once', () => {
    service.add([image('a.jpg'), image('a.jpg')])
    service.add([image('a.jpg')])

    expect(service.entries().length).toBe(1)
    expect(readInvoice).toHaveBeenCalledTimes(1)
  })

  it('reports unsaved work until every read entry is saved', async () => {
    service.add([image('a.jpg')])
    expect(service.hasUnsaved()).toBeTrue()
    pending[0].resolve(result())
    await flush()
    const id = service.entries()[0].id
    service.setSaving(id, true)
    service.markSaved(id)
    service.setSaving(id, false)

    expect(states()).toEqual(['saved'])
    expect(service.hasUnsaved()).toBeFalse()
  })
})
