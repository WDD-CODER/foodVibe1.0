import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { FileText, Inbox, LucideAngularModule, Plus, RotateCcw } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { Product } from '@models/product.model'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { PermissionService } from '@services/permission.service'
import { ImportRow, InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { matchProductName } from '@utils/product-name-match.util'
import { InvoiceBatchComponent } from './invoice-batch.component'
import { InvoiceBatchService } from './invoice-batch.service'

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

const PRODUCTS = [
  { _id: 'p1', nameHebrew: 'עגבנייה', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 5 }] }
] as unknown as Product[]

const SUPPLIERS = [
  { _id: 'sup1', nameHebrew: 'ירקן' },
  { _id: 'sup2', nameHebrew: 'מאפייה' }
]

/** Each file name says which invoice the read answers: a.jpg is the greengrocer's, b.jpg the bakery's, c.jpg has no supplier. */
const READS: Record<string, InvoiceReadResult> = {
  'a.jpg': {
    header: { supplierName: 'ירקן', invoiceNumber: 'A-1', invoiceDate: '2026-12-01' },
    supplier: { supplierId: 'sup1', supplierKey: 'id:sup1' },
    rows: [row('עגבנייה', 6), row('בצל', 3)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: null
  },
  'b.jpg': {
    header: { supplierName: 'מאפייה', invoiceNumber: 'B-2', invoiceDate: '2026-12-02' },
    supplier: { supplierId: 'sup2', supplierKey: 'id:sup2' },
    rows: [row('לחם', 9)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: null
  },
  'c.jpg': {
    header: { invoiceNumber: 'C-3' },
    supplier: { supplierKey: 'name:' },
    rows: [row('שמן', 20)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: null
  }
}

const jpg = (name: string, size = 10) => new File([new Uint8Array(size)], name, { type: 'image/jpeg', lastModified: 1 })

describe('InvoiceBatchComponent (plan 891)', () => {
  let fixture: ComponentFixture<InvoiceBatchComponent>
  let batch: InvoiceBatchService
  let readInvoice: jasmine.Spy
  let apply: jasmine.Spy
  let confirmOpen: jasmine.Spy

  beforeEach(async () => {
    readInvoice = jasmine.createSpy('readInvoice').and.callFake(async (file: File) => {
      const answer = READS[file.name]
      if (!answer) throw new Error('not an invoice')
      return answer
    })
    apply = jasmine
      .createSpy('apply')
      .and.resolveTo({ created: 1, updated: 1, skipped: 0, invoiceId: 'inv', skippedRows: [] })
    confirmOpen = jasmine.createSpy('confirmOpen').and.resolveTo(true)
    TestBed.configureTestingModule({
      imports: [
        InvoiceBatchComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Inbox, Plus, RotateCcw })
      ],
      providers: [
        provideRouter([]),
        InvoiceBatchService,
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: ProductImportService, useValue: { apply, resolve: () => Promise.resolve([]) } },
        {
          provide: ProductNameMatcherService,
          useValue: {
            matchExact: (name: string) => matchProductName(name, PRODUCTS),
            matchNames: () => Promise.resolve(new Map())
          }
        },
        { provide: KitchenStateService, useValue: { products_: signal(PRODUCTS), suppliers_: signal(SUPPLIERS) } },
        {
          provide: MetadataRegistryService,
          useValue: {
            allCategories_: signal<string[]>([]),
            allAllergens_: signal<string[]>([]),
            resolveCategoryKey: () => Promise.resolve(null),
            registerCategory: () => Promise.resolve()
          }
        },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal<string[]>([]) } },
        { provide: BusinessService, useValue: { business_: () => ({ settings: undefined }) } },
        { provide: PermissionService, useValue: { can: () => true } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              ({ import_batch_summary: '{invoices} INVOICES · {lines} LINES · {ready} READY' })[key] ?? key
          }
        },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg', 'onLineRemoved'])
        },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: AddSupplierFlowService, useValue: { open: () => Promise.resolve(null) } },
        { provide: SourceFileService, useValue: { upload: () => Promise.resolve(null), open: () => undefined } },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    })
    batch = TestBed.inject(InvoiceBatchService)
    fixture = TestBed.createComponent(InvoiceBatchComponent)
    fixture.detectChanges()
  })

  const el = () => fixture.nativeElement as HTMLElement
  const sections = () => Array.from(el().querySelectorAll<HTMLElement>('[data-testid="batch-section"]'))
  const inSection = (section: HTMLElement, id: string) =>
    Array.from(section.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))

  async function choose(...names: string[]): Promise<void> {
    batch.add(names.map((name) => jpg(name, name.length)))
    for (let i = 0; i < 4; i++) {
      await fixture.whenStable()
      fixture.detectChanges()
    }
  }

  it('shows one section per invoice with its own header (supplier, date, number) and its own lines', async () => {
    await choose('a.jpg', 'b.jpg')
    const [a, b] = sections()
    expect(sections().length).toBe(2)
    expect(inSection(a, 'invoice-strip').length).toBe(1)
    expect(inSection(b, 'invoice-strip').length).toBe(1)
    expect((inSection(a, 'invoice-number')[0] as HTMLInputElement).value).toBe('A-1')
    expect((inSection(b, 'invoice-number')[0] as HTMLInputElement).value).toBe('B-2')
    expect(inSection(a, 'invoice-supplier')[0].querySelector('input')?.value).toBe('ירקן')
    expect(inSection(b, 'invoice-supplier')[0].querySelector('input')?.value).toBe('מאפייה')
    expect(inSection(a, 'invoice-date')[0].querySelector('input')?.id).not.toBe(
      inSection(b, 'invoice-date')[0].querySelector('input')?.id
    )
    const names = (s: HTMLElement) => inSection(s, 'batch-row-name').map((i) => (i as HTMLInputElement).value)
    expect(names(a)).toEqual(['עגבנייה', 'בצל'])
    expect(names(b)).toEqual(['לחם'])
  })

  it('a failed entry shows its error and a retry button and does not block the others', async () => {
    await choose('a.jpg', 'plate.jpg')
    const [good, bad] = sections()
    expect(inSection(bad, 'batch-error')[0].textContent?.trim()).toBe('import_file_failed')
    expect(inSection(bad, 'batch-retry').length).toBe(1)
    expect(inSection(good, 'batch-error').length).toBe(0)
    inSection(good, 'batch-save')[0].click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(apply).toHaveBeenCalledTimes(1)
    readInvoice.calls.reset()
    inSection(bad, 'batch-retry')[0].click()
    await fixture.whenStable()
    expect(readInvoice).toHaveBeenCalledTimes(1)
    expect((readInvoice.calls.mostRecent().args[0] as File).name).toBe('plate.jpg')
  })

  it('saving one section saves only that invoice', async () => {
    await choose('a.jpg', 'b.jpg')
    inSection(sections()[1], 'batch-save')[0].click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(apply).toHaveBeenCalledTimes(1)
    const [supplierId, rows, invoice] = apply.calls.mostRecent().args
    expect(supplierId).toBe('sup2')
    expect(rows.map((r: { name: string }) => r.name)).toEqual(['לחם'])
    expect(invoice.invoiceNumber).toBe('B-2')
    expect(invoice.supplierKey).toBe('id:sup2')
    expect(sections()[0].getAttribute('data-state')).toBe('ready')
    expect(sections()[1].getAttribute('data-state')).toBe('saved')
  })

  it('«שמירת הכל» saves the ready sections one after another and reports each result', async () => {
    await choose('a.jpg', 'b.jpg', 'c.jpg')
    let running = 0
    let most = 0
    apply.and.callFake(async () => {
      running++
      most = Math.max(most, running)
      await new Promise((resolve) => setTimeout(resolve))
      running--
      return { created: 2, updated: 0, skipped: 1, invoiceId: 'inv', skippedRows: [] }
    })
    el().querySelector<HTMLButtonElement>('[data-testid="batch-save-all"]')!.click()
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve))
      await fixture.whenStable()
    }
    fixture.detectChanges()
    expect(most).toBe(1)
    // c.jpg has no supplier: it is skipped, not failed.
    expect(apply.calls.allArgs().map((args) => args[2].invoiceNumber)).toEqual(['A-1', 'B-2'])
    const [a, b, c] = sections()
    expect(inSection(a, 'batch-result')[0].textContent).toContain('2 import_created')
    expect(inSection(b, 'batch-result')[0].textContent).toContain('1 import_skipped')
    expect(c.getAttribute('data-state')).toBe('ready')
    expect(inSection(c, 'invoice-supplier-required').length).toBe(1)
  })

  it('a saved section is marked saved and read-only', async () => {
    await choose('a.jpg')
    inSection(sections()[0], 'batch-save')[0].click()
    await fixture.whenStable()
    fixture.detectChanges()
    const section = sections()[0]
    expect(inSection(section, 'batch-state')[0].textContent?.trim()).toBe('import_batch_saved')
    expect(inSection(section, 'batch-save').length).toBe(0)
    expect(inSection(section, 'batch-row-delete').length).toBe(0)
    // The lines are shown as text: nothing in a saved invoice can be typed into.
    expect(inSection(section, 'batch-row-name').length).toBe(0)
    expect(inSection(section, 'batch-row-price').length).toBe(0)
    expect(inSection(section, 'batch-row-name-text').map((n) => n.textContent?.trim())).toEqual(['עגבנייה', 'בצל'])
    // An edit sent to a saved invoice is ignored.
    batch.edit(batch.entries_()[0].id, (review) => ({ ...review, invoiceNumber: 'changed' }))
    expect(batch.entries_()[0].review!.invoiceNumber).toBe('A-1')
    expect(inSection(section, 'invoice-number')[0].getAttribute('aria-disabled')).toBe('true')
    expect(inSection(section, 'batch-invoices-link').length).toBe(1)
  })

  it('the sum line shows the invoices count and the lines count', async () => {
    await choose('a.jpg', 'b.jpg')
    expect(el().querySelector('[data-testid="batch-sum"]')?.textContent?.trim()).toBe('2 INVOICES · 3 LINES · 2 READY')
  })

  it('removing an edited section asks first; an untouched one goes without asking', async () => {
    await choose('a.jpg', 'b.jpg')
    const price = inSection(sections()[0], 'batch-row-price')[0] as HTMLInputElement
    price.value = '7'
    price.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    confirmOpen.and.resolveTo(false)
    inSection(sections()[0], 'batch-remove')[0].click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(sections().length).toBe(2)
    inSection(sections()[1], 'batch-remove')[0].click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(sections().length).toBe(1)
  })
})
