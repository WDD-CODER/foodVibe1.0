import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { FileText, Inbox, LucideAngularModule, TrendingUp } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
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
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { ProductImportComponent } from '../product-import.component'

const answer = (supplierName: string, number: string, names: string[]): InvoiceReadResult => ({
  header: { supplierName, invoiceNumber: number, invoiceDate: '2026-12-01' },
  supplier: { supplierKey: `name:${supplierName}` },
  rows: names.map((name) => ({
    name,
    baseUnit: 'kg',
    price: 3,
    purchaseUnit: null,
    purchaseQty: null,
    category: null,
    needsReview: false,
    duplicate: false
  })),
  printed: [],
  truncated: false,
  draftId: null,
  fileId: 'f'
})

const file = (name: string) => new File([name], name, { type: 'image/jpeg', lastModified: 1 })

describe('InvoiceBatchComponent', () => {
  let fixture: ComponentFixture<ProductImportComponent>
  let apply: jasmine.Spy
  let readInvoice: jasmine.Spy
  const answers: Record<string, InvoiceReadResult> = {
    'a.jpg': answer('ספק א', '11', ['בצל', 'גזר']),
    'b.jpg': answer('ספק ב', '22', ['שום'])
  }

  const el = () => fixture.nativeElement as HTMLElement
  const all = (id: string, root: Element = el()) => [...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)]
  const sections = () => all('batch-section')

  async function settle(): Promise<void> {
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve))
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  async function setup(names: string[]): Promise<void> {
    readInvoice = jasmine
      .createSpy('readInvoice')
      .and.callFake(async (f: File) =>
        answers[f.name] ? answers[f.name] : Promise.reject(new HttpErrorResponse({ status: 502 }))
      )
    let saved = 0
    apply = jasmine
      .createSpy('apply')
      .and.callFake(async () => ({ created: ++saved, updated: 0, skipped: 0, invoiceId: 'i', skippedRows: [] }))
    TestBed.configureTestingModule({
      imports: [
        ProductImportComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Inbox, TrendingUp })
      ],
      providers: [
        provideRouter([]),
        { provide: GeminiService, useValue: { readInvoice } },
        { provide: ProductImportService, useValue: { apply, resolve: () => Promise.resolve([]) } },
        {
          provide: ProductNameMatcherService,
          useValue: { matchExact: () => null, matchNames: () => Promise.resolve(new Map()) }
        },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal([]) } },
        {
          provide: KitchenStateService,
          useValue: { products_: signal([]), recipes_: () => [], suppliers_: signal([]) }
        },
        {
          provide: MetadataRegistryService,
          useValue: {
            allCategories_: signal<string[]>([]),
            allAllergens_: signal<string[]>([]),
            registerCategory: () => Promise.resolve()
          }
        },
        { provide: PermissionService, useValue: { can: () => true } },
        { provide: BusinessService, useValue: { business_: () => ({ settings: undefined }) } },
        { provide: RecipeCostService, useValue: {} },
        { provide: MenuDishDataService, useValue: { loadState_: () => 'idle' } },
        { provide: MenuDishCostService, useValue: {} },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(true) } },
        { provide: AddSupplierFlowService, useValue: {} },
        { provide: SourceFileService, useValue: { info: () => Promise.resolve(null) } },
        { provide: TranslationService, useValue: { translate: (key: string) => SUMMARY[key] ?? key } },
        {
          provide: UserMsgService,
          useValue: { onSetSuccessMsg: () => 0, onSetErrorMsg: () => 0, onSetWarningMsg: () => 0 }
        },
        { provide: LoggingService, useValue: { error: () => undefined } }
      ]
    })
    fixture = TestBed.createComponent(ProductImportComponent)
    fixture.detectChanges()
    const input = el().querySelector<HTMLInputElement>('[data-testid="import-photo-upload-input"]')!
    const transfer = new DataTransfer()
    for (const name of names) transfer.items.add(file(name))
    input.files = transfer.files
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  const SUMMARY: Record<string, string> = { import_batch_summary: '{invoices}|{lines}|{ready}' }
  const summary = () => all('batch-summary')[0].textContent!.trim()
  const names = (section: Element) => all('import-name', section).map((input) => (input as HTMLInputElement).value)

  it('shows one section per invoice with its own header and lines, and the sum line', async () => {
    await setup(['a.jpg', 'b.jpg'])
    expect(sections().length).toBe(2)
    expect(all('invoice-strip').length).toBe(2)
    const [a, b] = sections()
    expect((all('invoice-number', a)[0] as HTMLInputElement).value).toBe('11')
    expect((all('invoice-number', b)[0] as HTMLInputElement).value).toBe('22')
    expect(names(a)).toEqual(['בצל', 'גזר'])
    expect(names(b)).toEqual(['שום'])
    expect(all('invoice-number', a)[0].id).not.toBe(all('invoice-number', b)[0].id)
    expect(summary()).toBe('2|3|2')
  })

  it('a failed entry shows its error and a retry and does not block the others', async () => {
    await setup(['a.jpg', 'broken.jpg'])
    const [a, broken] = sections()
    expect(all('batch-error', broken)[0].textContent).toContain('import_file_failed')
    expect(all('batch-retry', broken).length).toBe(1)
    expect(all('import-row', a).length).toBe(2)
    expect(summary()).toBe('2|2|1')
    readInvoice.calls.reset()
    all('batch-retry', broken)[0].click()
    await settle()
    expect(readInvoice.calls.count()).toBe(1)
  })

  it('saving one section saves only that invoice and leaves it saved and read-only', async () => {
    await setup(['a.jpg', 'b.jpg'])
    all('import-save', sections()[1])[0].click()
    await settle()
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply.calls.mostRecent().args[2].invoiceNumber).toBe('22')
    const [a, b] = sections()
    expect(all('batch-state', b)[0].textContent).toContain('import_batch_saved')
    expect(all('import-name', b).length).toBe(0)
    expect(all('invoice-strip', b).length).toBe(0)
    expect(all('import-summary', b).length).toBe(1)
    expect(all('batch-invoices-link', b).length).toBe(1)
    expect(all('import-row', a).length).toBe(2)
    expect(summary()).toBe('2|3|1')
  })

  it('save all saves the ready sections one after another and reports each result', async () => {
    await setup(['a.jpg', 'b.jpg'])
    let running = 0
    let most = 0
    apply.and.callFake(async () => {
      most = Math.max(most, ++running)
      await new Promise((resolve) => setTimeout(resolve))
      running--
      return { created: 1, updated: 0, skipped: 0, invoiceId: 'i', skippedRows: [] }
    })
    all('batch-save-all')[0].click()
    await settle()
    expect(apply.calls.allArgs().map((args) => args[2].invoiceNumber)).toEqual(['11', '22'])
    expect(most).toBe(1)
    expect(all('import-summary').length).toBe(2)
  })

  it('a failed save says so in its section and the next one still saves', async () => {
    await setup(['a.jpg', 'b.jpg'])
    apply.and.callFake(async (_s: unknown, _r: unknown, invoice: { invoiceNumber: string }) => {
      if (invoice.invoiceNumber === '11') throw new HttpErrorResponse({ status: 500 })
      return { created: 1, updated: 0, skipped: 0, invoiceId: 'i', skippedRows: [] }
    })
    all('batch-save-all')[0].click()
    await settle()
    const [a, b] = sections()
    expect(all('batch-save-failed', a).length).toBe(1)
    expect(all('import-row', a).length).toBe(2)
    expect(all('import-summary', b).length).toBe(1)
  })

  it('removing an untouched section drops it', async () => {
    await setup(['a.jpg', 'b.jpg'])
    all('batch-remove', sections()[0])[0].click()
    await settle()
    expect(sections().length).toBe(1)
    expect(summary()).toBe('1|1|1')
  })
})
