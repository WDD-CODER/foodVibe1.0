import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { FileText, Inbox, LucideAngularModule, Plus, RefreshCw, TrendingUp, X } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

import type { Product } from '@models/product.model'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { PermissionService } from '@services/permission.service'
import { ProductDataService } from '@services/product-data.service'
import { ApplyResult, ImportRow, InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { InvoiceBatchComponent } from './invoice-batch.component'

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

/** Each file is its own invoice: a supplier, a number and lines named after the file. */
const INVOICES: Record<string, InvoiceReadResult> = {
  'a.jpg': {
    header: { supplierName: 'ירקן', invoiceNumber: 'A-1', invoiceDate: '2026-12-01' },
    supplier: { supplierId: 'sup1', supplierKey: 'id:sup1' },
    rows: [row('בצל', 3)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: 'f-a'
  },
  'b.jpg': {
    header: { supplierName: 'מאפייה', invoiceNumber: 'B-2', invoiceDate: '2026-12-02' },
    supplier: { supplierId: 'sup2', supplierKey: 'id:sup2' },
    rows: [row('לחם', 10), row('פיתה', 4)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: 'f-b'
  },
  'nosupplier.jpg': {
    header: { invoiceNumber: 'C-3' },
    supplier: { supplierKey: 'name:' },
    rows: [row('גזר', 2)],
    printed: [],
    truncated: false,
    draftId: null,
    fileId: 'f-c'
  }
}

const image = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

describe('InvoiceBatchComponent (plan 891)', () => {
  let fixture: ComponentFixture<InvoiceBatchComponent>
  let readInvoice: jasmine.Spy
  let apply: jasmine.Spy
  let confirmOpen: jasmine.Spy

  beforeEach(async () => {
    readInvoice = jasmine.createSpy('readInvoice').and.callFake(async (file: File) => {
      if (file.name === 'bad.jpg') throw new Error('boom')
      return INVOICES[file.name]
    })
    apply = jasmine.createSpy('apply').and.resolveTo({
      created: 1,
      updated: 0,
      skipped: 0,
      skippedRows: [],
      invoiceId: 'inv'
    } as ApplyResult)
    confirmOpen = jasmine.createSpy('confirmOpen').and.resolveTo(true)
    TestBed.configureTestingModule({
      imports: [
        InvoiceBatchComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Inbox, TrendingUp, Plus, RefreshCw, X })
      ],
      providers: [
        provideRouter([]),
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: ProductImportService, useValue: { apply, resolve: () => Promise.resolve([]) } },
        {
          provide: ProductNameMatcherService,
          useValue: { matchExact: () => null, matchNames: () => Promise.resolve(new Map()) }
        },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal<string[]>([]) } },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal<Product[]>([]),
            recipes_: () => [],
            suppliers_: signal([
              { _id: 'sup1', nameHebrew: 'ירקן' },
              { _id: 'sup2', nameHebrew: 'מאפייה' }
            ])
          }
        },
        {
          provide: MetadataRegistryService,
          useValue: {
            allCategories_: signal<string[]>([]),
            allAllergens_: signal<string[]>([]),
            resolveCategoryKey: () => Promise.resolve(null),
            registerCategory: () => Promise.resolve()
          }
        },
        { provide: PermissionService, useValue: { can: () => true } },
        { provide: BusinessService, useValue: { business_: () => ({ settings: undefined }) } },
        { provide: RecipeCostService, useValue: { computeRecipeCost: () => 0 } },
        {
          provide: MenuDishDataService,
          useValue: { loadState_: () => 'idle', allDishes_: () => [], load: () => Promise.resolve() }
        },
        { provide: MenuDishCostService, useValue: { suggestedPrice: () => null } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              key === 'import_batch_summary' ? '{invoices} חשבוניות · {lines} שורות · {ready} מוכנות' : key
          }
        },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', [
            'onSetSuccessMsg',
            'onSetErrorMsg',
            'onSetWarningMsg',
            'onLineRemoved'
          ])
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) },
        { provide: AddSupplierFlowService, useValue: { open: () => Promise.resolve(null) } },
        {
          provide: SourceFileService,
          useValue: { upload: () => Promise.resolve(null), open: () => undefined, info: () => Promise.resolve({}) }
        },
        {
          provide: ProductDataService,
          useValue: { allProducts_: signal([]), loadState_: () => 'ready', updateProduct: () => Promise.resolve() }
        }
      ]
    })
    fixture = TestBed.createComponent(InvoiceBatchComponent)
  })

  afterEach(() => fixture.destroy())

  const el = () => fixture.nativeElement as HTMLElement
  const sections = () => Array.from(el().querySelectorAll<HTMLElement>('[data-testid="batch-section"]'))
  const inside = (section: HTMLElement, id: string) =>
    Array.from(section.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
  const stable = async () => {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
    fixture.detectChanges()
  }
  const choose = async (...names: string[]) => {
    fixture.componentRef.setInput('files', names.map(image))
    await stable()
  }
  const rowNames = (section: HTMLElement) =>
    inside(section, 'import-name').map((input) => (input as HTMLInputElement).value)

  it('shows one section per invoice, each with its own header and its own lines', async () => {
    await choose('a.jpg', 'b.jpg')
    const [a, b] = sections()
    expect(sections().length).toBe(2)
    expect(readInvoice).toHaveBeenCalledTimes(2)
    expect(inside(a, 'invoice-strip').length).toBe(1)
    expect(inside(b, 'invoice-strip').length).toBe(1)
    expect((inside(a, 'invoice-number')[0] as HTMLInputElement).value).toBe('A-1')
    expect((inside(b, 'invoice-number')[0] as HTMLInputElement).value).toBe('B-2')
    expect(inside(a, 'invoice-supplier').length).toBe(1)
    expect(inside(b, 'invoice-supplier').length).toBe(1)
    // Each strip has its own field ids.
    const ids = Array.from(el().querySelectorAll('[data-testid="invoice-number"]')).map((input) => input.id)
    expect(new Set(ids).size).toBe(2)
    expect(rowNames(a)).toEqual(['בצל'])
    expect(rowNames(b)).toEqual(['לחם', 'פיתה'])
  })

  it('the heading does not grow, so the chip and buttons sit right after the file name', async () => {
    await choose('a.jpg')
    const heading = el().querySelector('[data-testid="batch-section-head"]')!
    expect(getComputedStyle(heading).flexGrow).toBe('0')
  })

  it('the sum line shows the invoices count and the lines count', async () => {
    await choose('a.jpg', 'b.jpg')
    expect(el().querySelector('[data-testid="batch-summary"]')?.textContent?.trim()).toBe(
      '2 חשבוניות · 3 שורות · 2 מוכנות'
    )
  })

  it('a failed read shows its error and a retry, and does not block the others', async () => {
    await choose('bad.jpg', 'a.jpg')
    const [bad, good] = sections()
    expect(bad.getAttribute('data-state')).toBe('failed')
    expect(inside(bad, 'batch-error')[0].textContent).toContain('import_file_failed')
    expect(inside(bad, 'batch-retry').length).toBe(1)
    expect(good.getAttribute('data-state')).toBe('ready')
    expect(inside(good, 'import-save').length).toBe(1)

    readInvoice.calls.reset()
    inside(bad, 'batch-retry')[0].click()
    await stable()
    expect(readInvoice).toHaveBeenCalledOnceWith(jasmine.objectContaining({ name: 'bad.jpg' }), [])
  })

  it('saving one section saves only that invoice and leaves it saved and read-only', async () => {
    await choose('a.jpg', 'b.jpg')
    inside(sections()[1], 'import-save')[0].click()
    await stable()
    expect(apply).toHaveBeenCalledTimes(1)
    const [supplierId, rows, invoice] = apply.calls.mostRecent().args
    expect(supplierId).toBe('sup2')
    expect(rows.map((r: { name: string }) => r.name)).toEqual(['לחם', 'פיתה'])
    expect(invoice.invoiceNumber).toBe('B-2')
    expect(invoice.invoiceDate).toBe('2026-12-02')
    expect(invoice.supplierKey).toBe('id:sup2')
    const [a, b] = sections()
    expect(b.getAttribute('data-state')).toBe('saved')
    expect(inside(b, 'batch-saved').length).toBe(1)
    expect(inside(b, 'import-save').length).toBe(0)
    expect(inside(b, 'import-name').length).toBe(0)
    expect(a.getAttribute('data-state')).toBe('ready')
  })

  it('«שמירת הכל» saves the ready sections one after another and reports each result', async () => {
    let release: (() => void) | null = null
    apply.and.callFake(
      () =>
        new Promise<ApplyResult>((resolve) => {
          release = () => resolve({ created: 1, updated: 0, skipped: 0, skippedRows: [], invoiceId: 'inv' })
        })
    )
    await choose('a.jpg', 'nosupplier.jpg', 'b.jpg')
    el().querySelector<HTMLButtonElement>('[data-testid="batch-save-all"]')!.click()
    await stable()
    // The second invoice waits until the first is saved.
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply.calls.mostRecent().args[2].invoiceNumber).toBe('A-1')
    release!()
    await stable()
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply.calls.mostRecent().args[2].invoiceNumber).toBe('B-2')
    release!()
    await stable()

    const [a, none, b] = sections()
    expect(a.getAttribute('data-state')).toBe('saved')
    expect(b.getAttribute('data-state')).toBe('saved')
    expect(none.getAttribute('data-state')).toBe('ready')
    expect(inside(none, 'batch-note')[0].textContent?.trim()).toBe('invoice_supplier_required')
    expect(inside(a, 'batch-saved')[0].textContent).toContain('1 import_created')
  })

  it('removing an edited section asks first; an untouched one goes without asking', async () => {
    await choose('a.jpg', 'b.jpg')
    inside(sections()[0], 'batch-remove')[0].click()
    await stable()
    expect(confirmOpen).not.toHaveBeenCalled()
    expect(sections().length).toBe(1)

    const name = inside(sections()[0], 'import-name')[0] as HTMLInputElement
    name.value = 'לחם אחיד'
    name.dispatchEvent(new Event('input'))
    await stable()
    confirmOpen.and.resolveTo(false)
    inside(sections()[0], 'batch-remove')[0].click()
    await stable()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(sections().length).toBe(1)
  })
})
