import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ImportRow, InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { INVOICE_BATCH_MAX, InvoiceBatchService } from './invoice-batch.service'

const row = (name: string, price: number): ImportRow => ({
  name,
  baseUnit: 'kg',
  price,
  purchaseUnit: null,
  purchaseQty: null,
  category: null,
  needsReview: false,
  duplicate: false
})

const read = (supplier: string, rows: ImportRow[]): InvoiceReadResult => ({
  header: { supplierName: supplier, invoiceNumber: `N-${supplier}` },
  supplier: { supplierKey: `name:${supplier}` },
  rows,
  printed: [],
  truncated: false,
  draftId: null,
  fileId: null
})

const jpg = (name: string, size = 10, lastModified = 1) =>
  new File([new Uint8Array(size)], name, { type: 'image/jpeg', lastModified })

/** A promise the test ends by hand. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('InvoiceBatchService (plan 891)', () => {
  let service: InvoiceBatchService
  let readInvoice: jasmine.Spy
  let resolve: jasmine.Spy
  let matchNames: jasmine.Spy

  beforeEach(() => {
    readInvoice = jasmine.createSpy('readInvoice')
    resolve = jasmine.createSpy('resolve').and.resolveTo([])
    matchNames = jasmine.createSpy('matchNames').and.resolveTo(new Map())
    TestBed.configureTestingModule({
      providers: [
        InvoiceBatchService,
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: ProductImportService, useValue: { resolve } },
        { provide: KitchenStateService, useValue: { products_: signal([]), suppliers_: signal([]) } },
        { provide: MetadataRegistryService, useValue: { allCategories_: signal(['veg']) } },
        { provide: ProductNameMatcherService, useValue: { matchExact: () => null, matchNames } },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    })
    service = TestBed.inject(InvoiceBatchService)
  })

  const states = () => service.entries_().map((e) => e.state)

  it('three files make three separate readInvoice calls, one file each', async () => {
    const files = [jpg('a.jpg', 1), jpg('b.jpg', 2), jpg('c.jpg', 3)]
    readInvoice.and.callFake(async (file: File) => read(file.name, [row(`line of ${file.name}`, 1)]))
    service.add(files)
    await settle()
    await settle()
    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(readInvoice.calls.allArgs().map((args) => args[0])).toEqual(files)
    for (const args of readInvoice.calls.allArgs()) expect(args[0]).toBeInstanceOf(File)
    expect(states()).toEqual(['ready', 'ready', 'ready'])
    // Nothing mixes: each entry holds only its own file's lines and header.
    const entries = service.entries_()
    entries.forEach((entry, i) => {
      expect(entry.review!.rows.map((r) => r.name)).toEqual([`line of ${files[i].name}`])
      expect(entry.review!.invoiceNumber).toBe(`N-${files[i].name}`)
    })
  })

  it('runs at most 2 reads at once', async () => {
    const waits = [deferred<InvoiceReadResult>(), deferred<InvoiceReadResult>(), deferred<InvoiceReadResult>()]
    let call = 0
    readInvoice.and.callFake(() => waits[call++].promise)
    service.add([jpg('a.jpg', 1), jpg('b.jpg', 2), jpg('c.jpg', 3)])
    await settle()
    expect(readInvoice).toHaveBeenCalledTimes(2)
    expect(states()).toEqual(['reading', 'reading', 'queued'])
    waits[0].resolve(read('a', []))
    await settle()
    expect(readInvoice).toHaveBeenCalledTimes(3)
    expect(states()).toEqual(['ready', 'reading', 'reading'])
    waits[1].resolve(read('b', []))
    waits[2].resolve(read('c', []))
    await settle()
    expect(states()).toEqual(['ready', 'ready', 'ready'])
  })

  it('a read that fails marks only its own entry failed; the others reach ready', async () => {
    readInvoice.and.callFake(async (file: File) => {
      if (file.name === 'b.jpg') throw new HttpErrorResponse({ status: 422, error: { error: 'NOT_AN_INVOICE' } })
      return read(file.name, [row('x', 1)])
    })
    service.add([jpg('a.jpg', 1), jpg('b.jpg', 2), jpg('c.jpg', 3)])
    await settle()
    await settle()
    expect(states()).toEqual(['ready', 'failed', 'ready'])
    expect(service.entries_()[1].errorKey).toBe('import_file_failed')
  })

  it('a file that is not an image or PDF, or is over the size cap, is rejected with its reason and never read', async () => {
    const gif = new File(['x'], 'a.gif', { type: 'image/gif' })
    const bigPdf = new File([new Uint8Array(1_500_000)], 'big.pdf', { type: 'application/pdf' })
    service.add([gif, bigPdf])
    await settle()
    expect(readInvoice).not.toHaveBeenCalled()
    expect(service.entries_().map((e) => [e.state, e.errorKey])).toEqual([
      ['rejected', 'import_batch_bad_type'],
      ['rejected', 'import_batch_too_large']
    ])
  })

  it(`a file past ${INVOICE_BATCH_MAX} is rejected as too many`, async () => {
    readInvoice.and.returnValue(new Promise(() => undefined))
    service.add(Array.from({ length: INVOICE_BATCH_MAX + 1 }, (_, i) => jpg(`f${i}.jpg`, i + 1)))
    const last = service.entries_()[INVOICE_BATCH_MAX]
    expect(last.state).toBe('rejected')
    expect(last.errorKey).toBe('import_batch_too_many')
  })

  it('removing an entry before its read ends drops its result', async () => {
    const wait = deferred<InvoiceReadResult>()
    readInvoice.and.returnValue(wait.promise)
    service.add([jpg('a.jpg')])
    await settle()
    const id = service.entries_()[0].id
    service.remove(id)
    wait.resolve(read('a', [row('x', 1)]))
    await settle()
    expect(service.entries_()).toEqual([])
    expect(resolve).not.toHaveBeenCalled()
  })

  it('a retry of a failed entry reads only that file', async () => {
    readInvoice.and.callFake(async (file: File) => {
      if (file.name === 'b.jpg') throw new Error('boom')
      return read(file.name, [])
    })
    const files = [jpg('a.jpg', 1), jpg('b.jpg', 2)]
    service.add(files)
    await settle()
    await settle()
    expect(states()).toEqual(['ready', 'failed'])
    readInvoice.calls.reset()
    readInvoice.and.resolveTo(read('b', [row('y', 2)]))
    service.retry(service.entries_()[1].id)
    await settle()
    expect(readInvoice).toHaveBeenCalledTimes(1)
    expect(readInvoice.calls.mostRecent().args[0]).toBe(files[1])
    expect(states()).toEqual(['ready', 'ready'])
  })

  it('the same file chosen twice (same name, size and last-modified) is listed once', () => {
    readInvoice.and.returnValue(new Promise(() => undefined))
    service.add([jpg('a.jpg', 5, 7), jpg('a.jpg', 5, 7)])
    service.add([jpg('a.jpg', 5, 7)])
    expect(service.entries_().length).toBe(1)
    service.add([jpg('a.jpg', 6, 7)])
    expect(service.entries_().length).toBe(2)
  })

  it('asks memory and the matcher per entry, with that entry’s own supplier key', async () => {
    readInvoice.and.callFake(async (file: File) => read(file.name, [row('x', 1)]))
    service.add([jpg('a.jpg', 1), jpg('b.jpg', 2)])
    await settle()
    await settle()
    expect(
      resolve.calls
        .allArgs()
        .map((args) => args[0])
        .sort()
    ).toEqual(['name:a.jpg', 'name:b.jpg'])
    expect(matchNames).toHaveBeenCalledTimes(2)
  })
})
