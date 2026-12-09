import { signal } from '@angular/core'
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
import { ProductImportService, InvoiceReadResult } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { InvoiceBatchComponent } from './invoice-batch.component'
import { InvoiceBatchService } from './invoice-batch.service'

const read = (supplierId: string, number: string, names: string[]): InvoiceReadResult => ({
  header: { invoiceNumber: number, invoiceDate: '2026-12-01', supplierName: supplierId },
  supplier: { supplierId, supplierKey: `name:${supplierId}` },
  rows: names.map((name) => ({
    name,
    baseUnit: 'kg',
    price: 5,
    purchaseUnit: null,
    purchaseQty: null,
    category: null,
    needsReview: false,
    duplicate: false
  })),
  printed: [],
  truncated: false,
  draftId: null,
  fileId: null
})

const image = (name: string) => new File([name], name, { type: 'image/jpeg', lastModified: 1 })

describe('InvoiceBatchComponent', () => {
  let fixture: ComponentFixture<InvoiceBatchComponent>
  let service: InvoiceBatchService
  let apply: jasmine.Spy
  let confirmOpen: jasmine.Spy
  let answers: Record<string, InvoiceReadResult | Error>

  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await new Promise((resolve) => setTimeout(resolve))
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  async function setup(files: Record<string, InvoiceReadResult | Error>): Promise<void> {
    answers = files
    apply = jasmine.createSpy('apply').and.resolveTo({ created: 1, updated: 0, skipped: 0, skippedRows: [] })
    confirmOpen = jasmine.createSpy('confirmOpen').and.resolveTo(false)
    const readInvoice = jasmine.createSpy('readInvoice').and.callFake(async (file: File) => {
      const answer = answers[file.name]
      if (answer instanceof Error) throw answer
      return answer
    })
    TestBed.configureTestingModule({
      imports: [InvoiceBatchComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Inbox, TrendingUp })],
      providers: [
        provideRouter([]),
        InvoiceBatchService,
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
            products_: signal([]),
            recipes_: () => [],
            suppliers_: signal([
              { _id: 'sup1', nameHebrew: 'ירקן' },
              { _id: 'sup2', nameHebrew: 'מאפייה' }
            ])
          }
        },
        {
          provide: MetadataRegistryService,
          useValue: { allCategories_: signal<string[]>([]), allAllergens_: signal<string[]>([]) }
        },
        { provide: PermissionService, useValue: { can: () => true } },
        { provide: BusinessService, useValue: { business_: () => ({ settings: undefined }) } },
        { provide: RecipeCostService, useValue: { computeRecipeCost: () => 0 } },
        { provide: MenuDishDataService, useValue: { loadState_: () => 'idle', allDishes_: () => [] } },
        { provide: MenuDishCostService, useValue: {} },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              key === 'import_batch_summary' ? '{invoices} invoices {lines} lines {ready} ready' : key
          }
        },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg', 'onLineRemoved'])
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) },
        { provide: AddSupplierFlowService, useValue: { open: () => Promise.resolve(null) } },
        {
          provide: SourceFileService,
          useValue: { upload: () => Promise.resolve(null), info: () => Promise.resolve({}) }
        }
      ]
    })
    fixture = TestBed.createComponent(InvoiceBatchComponent)
    service = TestBed.inject(InvoiceBatchService)
    service.add(Object.keys(files).map(image))
    fixture.detectChanges()
    await settle()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const sections = () => Array.from(el().querySelectorAll<HTMLElement>('[data-testid="batch-section"]'))
  const inside = <T extends HTMLElement>(section: number, id: string) =>
    sections()[section].querySelector<T>(`[data-testid="${id}"]`)
  const names = (section: number) =>
    Array.from(sections()[section].querySelectorAll<HTMLInputElement>('[data-testid="import-name"]')).map(
      (input) => input.value
    )
  const summary = () => el().querySelector('[data-testid="batch-summary"]')!.textContent!.trim()
  const saveAll = () => el().querySelector<HTMLButtonElement>('[data-testid="batch-save-all"]')!

  const two = () => ({
    'a.jpg': read('sup1', 'A-1', ['עגבנייה', 'מלפפון']),
    'b.jpg': read('sup2', 'B-2', ['לחם'])
  })

  it('shows one section per invoice with its own header and lines, and a sum line', async () => {
    await setup(two())

    expect(sections().length).toBe(2)
    expect(inside<HTMLInputElement>(0, 'invoice-number')!.value).toBe('A-1')
    expect(inside<HTMLInputElement>(1, 'invoice-number')!.value).toBe('B-2')
    expect(inside(0, 'invoice-number')!.id).not.toBe(inside(1, 'invoice-number')!.id)
    expect(names(0)).toEqual(['עגבנייה', 'מלפפון'])
    expect(names(1)).toEqual(['לחם'])
    expect(summary()).toBe('2 invoices 3 lines 2 ready')
  })

  it('a failed entry shows its error and a retry and does not block the others', async () => {
    await setup({ ...two(), 'plate.jpg': new Error('boom') })

    expect(inside(2, 'batch-error')).not.toBeNull()
    expect(inside(2, 'batch-retry')).not.toBeNull()
    expect(saveAll().getAttribute('aria-disabled')).toBeNull()

    answers['plate.jpg'] = read('sup1', 'C-3', ['בצל'])
    inside<HTMLButtonElement>(2, 'batch-retry')!.click()
    await settle()
    expect(names(2)).toEqual(['בצל'])
  })

  it('saving one section saves only that invoice and leaves it saved and read-only', async () => {
    await setup(two())

    inside<HTMLButtonElement>(1, 'import-save')!.click()
    await settle()

    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply.calls.mostRecent().args[0]).toBe('sup2')
    expect(apply.calls.mostRecent().args[2].invoiceNumber).toBe('B-2')
    expect(inside(1, 'batch-state')!.textContent!.trim()).toBe('import_batch_saved')
    expect(inside(1, 'import-summary')).not.toBeNull()
    expect(inside(1, 'import-name')).toBeNull()
    expect(names(0).length).toBe(2)
  })

  it('save all saves the ready sections one after another and reports each result', async () => {
    await setup(two())
    let release!: () => void
    apply.and.callFake(
      () =>
        new Promise((resolve, reject) => {
          release = () =>
            apply.calls.count() === 1
              ? reject(new Error('down'))
              : resolve({ created: 1, updated: 0, skipped: 0, skippedRows: [] })
        })
    )

    saveAll().click()
    await settle()
    expect(apply).toHaveBeenCalledTimes(1)
    release()
    await settle()
    expect(apply).toHaveBeenCalledTimes(2)
    release()
    await settle()

    expect(inside(0, 'import-save-failed')).not.toBeNull()
    expect(inside(0, 'batch-state')!.textContent!.trim()).toBe('import_batch_ready')
    expect(inside(1, 'batch-state')!.textContent!.trim()).toBe('import_batch_saved')
  })

  it('asks before removing a section whose lines were edited, and not otherwise', async () => {
    await setup(two())
    const box = inside<HTMLInputElement>(0, 'import-name')!
    box.value = 'אחר'
    box.dispatchEvent(new Event('input'))
    await settle()

    inside<HTMLButtonElement>(0, 'batch-remove')!.click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(sections().length).toBe(2)

    inside<HTMLButtonElement>(1, 'batch-remove')!.click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(sections().length).toBe(1)
  })
})
