import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { FileText, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { ProductImportService } from '@services/product-import.service'
import { SourceFileService } from '@services/source-file.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { Product } from '@models/product.model'
import { Supplier } from '@models/supplier.model'
import { CustomerImportService } from '../../services/customer-import.service'
import { FileImportComponent } from './file-import.component'

const PRODUCTS = [
  { _id: 'p1', nameHebrew: 'קמח', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 4.5 }] },
  { _id: 'p2', nameHebrew: 'שמן', baseUnit: 'liter', sources: [{ supplierId: 'sup1', price: 10 }] },
  { _id: 'p3', nameHebrew: 'שמן זית', baseUnit: 'gram', sources: [] }
] as unknown as Product[]

const CATEGORY_KEYS: Record<string, string> = { ירקות: 'vegetables', קפואים: 'frozen', יבשים: 'dry' }

const TEXTS: Record<string, string> = {
  file_import_found: 'נמצאו {n} שורות',
  file_import_counts: '{new} חדשים · {changed} שינוי מחיר · {same} ללא שינוי · {problems} דורשות בדיקה',
  file_import_partial_failed: 'נעצרה אחרי {n}',
  file_import_saved_summary: 'נשמרו: {created} חדשים, {updated} עודכנו, {skipped} דולגו',
  file_import_reason_unit_mismatch_named: 'המוצר נשמר ב־{product} והמחיר בקובץ ל־{file}',
  file_import_left_out: 'לא נשמרו: {names}',
  file_import_left_out_more: 'ועוד {n}',
  gram: 'גרם',
  liter: 'ליטר',
  kg: 'ק"ג',
  unit: 'יחידה',
  ml: 'מ"ל'
}

describe('FileImportComponent', () => {
  let fixture: ComponentFixture<FileImportComponent>
  let calls: string[]
  let applyProducts: jasmine.Spy
  let applySuppliers: jasmine.Spy
  let applyClients: jasmine.Spy
  let upload: jasmine.Spy
  let suppliers: ReturnType<typeof signal<Supplier[]>>
  let allowed: boolean
  let dealerType = 'murshe'

  async function setup(can = true): Promise<void> {
    allowed = can
    calls = []
    suppliers = signal<Supplier[]>([{ _id: 'sup1', nameHebrew: 'ירקן' } as Supplier])
    applyProducts = jasmine.createSpy('apply').and.callFake(async (supplierId: string | null, rows: unknown[]) => {
      calls.push(`products:${supplierId}:${rows.length}`)
      return { created: rows.length, updated: 0, skipped: 0, skippedRows: [] }
    })
    applySuppliers = jasmine.createSpy('applySuppliers').and.callFake(async (rows: { name: string }[]) => {
      calls.push(`suppliers:${rows.map((r) => r.name).join('|')}`)
      suppliers.update((list) => [
        ...list,
        ...rows.map((r, i) => ({ _id: `new${list.length + i}`, nameHebrew: r.name }) as Supplier)
      ])
      return { created: rows.length, skipped: 0, skippedRows: [] }
    })
    applyClients = jasmine.createSpy('applyClients').and.resolveTo({ created: 1, skipped: 0, skippedRows: [] })
    upload = jasmine.createSpy('upload').and.callFake(async () => {
      calls.push('upload')
      return 'file1'
    })
    TestBed.configureTestingModule({
      imports: [FileImportComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText })],
      providers: [
        provideRouter([]),
        {
          provide: BusinessService,
          useValue: { business_: () => ({ settings: { vatRatePct: 18, dealerType } }) }
        },
        { provide: PermissionService, useValue: { can: () => allowed } },
        { provide: SourceFileService, useValue: { upload, info: () => Promise.resolve({ openable: true }) } },
        { provide: UserMsgService, useValue: {} },
        { provide: KitchenStateService, useValue: { products_: signal(PRODUCTS), suppliers_: suppliers } },
        { provide: ProductImportService, useValue: { apply: applyProducts } },
        { provide: CustomerImportService, useValue: { applySuppliers, applyClients } },
        { provide: ConfirmModalService, useValue: { open: jasmine.createSpy('open').and.resolveTo(true) } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) => TEXTS[key] ?? key,
            resolveCategory: (word: string) => CATEGORY_KEYS[word] ?? null
          }
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    })
    fixture = TestBed.createComponent(FileImportComponent)
    fixture.detectChanges()
    await fixture.whenStable()
  }

  async function choose(text: string, name = 'a.csv'): Promise<void> {
    const input = fixture.nativeElement.querySelector('[data-testid="file-import-input"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File([text], name, { type: 'text/csv' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  /** The file read and the saves are promises the zone cannot see: wait a few ticks, then render. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  const text = (id: string): string =>
    (fixture.nativeElement.querySelector(`[data-testid="${id}"]`)?.textContent ?? '').trim()
  const saveButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('[data-testid="file-import-save"]')

  it('shows the empty state before a file is chosen and the save button explains itself', async () => {
    await setup()
    expect(fixture.nativeElement.querySelector('[data-testid="file-import-empty"]')).not.toBeNull()
    expect(text('file-import-found')).toBe('')
  })

  it('plan 994: a phone stacks the three actions at one width, a wide screen keeps one row', async () => {
    await setup()
    // The stack rule is a media query, so the component is drawn in a frame: the frame's width is its viewport.
    const frame = document.createElement('iframe')
    frame.style.border = '0'
    document.body.appendChild(frame)
    const inner = frame.contentDocument!
    const style = inner.createElement('style')
    style.textContent = Array.from(document.styleSheets)
      .flatMap((sheet) => {
        // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
        try {
          return Array.from(sheet.cssRules).map((rule) => rule.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    inner.head.appendChild(style)
    inner.body.style.margin = '0'
    inner.body.appendChild(fixture.nativeElement)
    const boxes = (): DOMRect[] =>
      ['choose', 'template', 'export-prices'].map((id) =>
        inner.querySelector(`[data-testid="file-import-${id}"]`)!.getBoundingClientRect()
      )

    frame.style.inlineSize = '20rem'
    const narrow = boxes()
    expect(Math.abs(narrow[1].width - narrow[0].width)).toBeLessThanOrEqual(1)
    expect(Math.abs(narrow[2].width - narrow[0].width)).toBeLessThanOrEqual(1)
    expect(new Set(narrow.map((box) => Math.round(box.top))).size).toBe(3)

    frame.style.inlineSize = '60rem'
    expect(new Set(boxes().map((box) => Math.round(box.top))).size).toBe(1)
    frame.remove()
  })

  it('plan 994: the empty state has no button, so the template download shows once', async () => {
    await setup()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[data-testid="file-import-empty"] button')).toBeNull()
    expect(host.querySelectorAll('[data-testid="file-import-template"]').length).toBe(1)
    expect(host.textContent!.split('file_import_template').length - 1).toBe(1)
  })

  it('guesses the columns, counts new, changed and same rows and enables save', async () => {
    await setup()
    await choose('שם,יחידה,מחיר\nקמח,kg,5\nשמן,liter,10\nעגבניה,kg,3\n,kg,2\n')
    expect(text('file-import-found')).toBe('נמצאו 4 שורות')
    expect(text('file-import-counts')).toBe('1 חדשים · 2 שינוי מחיר · 0 ללא שינוי · 1 דורשות בדיקה')
    expect(saveButton().disabled).toBeFalse()
  })

  it('compares against the chosen supplier: a different price is a change, the same price is unchanged', async () => {
    await setup()
    await choose('שם,יחידה,מחיר\nקמח,kg,5\nשמן,liter,10\n')
    ;(fixture.componentInstance as unknown as { supplierId_: { set(v: string): void } }).supplierId_.set('sup1')
    fixture.detectChanges()
    expect(text('file-import-counts')).toBe('0 חדשים · 1 שינוי מחיר · 1 ללא שינוי · 0 דורשות בדיקה')
  })

  describe('a price column that includes VAT', () => {
    const FILE = 'שם,יחידה,"מחיר כולל מע""מ",קטגוריה\nסוכר,kg,11.8,יבשים\nפלפל,kg,10,ירקות\n'
    const box = () => fixture.nativeElement.querySelector('[data-testid="file-import-with-vat"]') as HTMLInputElement
    const sentPrices = () => (applyProducts.calls.mostRecent().args[1] as { price: number }[]).map((r) => r.price)
    afterEach(() => (dealerType = 'murshe'))

    it('saves the price without VAT, and fresh produce at the price of the file', async () => {
      await setup()
      await choose(FILE)
      expect(box().checked).toBeTrue()
      expect(text('file-import-vat-note')).not.toBe('')
      saveButton().click()
      await settle()
      expect(sentPrices()).toEqual([10, 10])
    })

    it('the owner can untick it', async () => {
      await setup()
      await choose(FILE)
      box().click()
      await settle()
      saveButton().click()
      await settle()
      expect(sentPrices()).toEqual([11.8, 10])
    })

    it('an exempt dealer keeps the prices and is not asked', async () => {
      dealerType = 'patur'
      await setup()
      await choose(FILE)
      expect(box()).toBeNull()
      saveButton().click()
      await settle()
      expect(sentPrices()).toEqual([11.8, 10])
    })
  })

  it('creates the suppliers the file names before it saves the products, one batch per supplier', async () => {
    await setup()
    await choose('שם,יחידה,מחיר,ספק\nחלב,liter,6,מחלבה\nגבינה,kg,40,מחלבה\nקמח,kg,5,ירקן\n')
    saveButton().click()
    await settle()
    expect(calls).toEqual(['upload', 'suppliers:מחלבה', 'products:new1:2', 'products:sup1:1'])
    expect(text('file-import-summary')).toContain('נשמרו: 3 חדשים')
  })

  it('applying a price list posts the file first and sends its id', async () => {
    await setup()
    await choose('שם,יחידה,מחיר\nעגבניה,kg,3\n', 'prices.csv')
    expect(upload).not.toHaveBeenCalled()
    saveButton().click()
    await settle()
    expect(calls).toEqual(['upload', 'products:null:1'])
    expect(upload.calls.mostRecent().args[0].name).toBe('prices.csv')
    expect(upload.calls.mostRecent().args[1]).toBe('prices')
    expect(applyProducts.calls.mostRecent().args[3]).toBe('file1')
    expect(fixture.nativeElement.querySelector('[data-testid="source-file-button"]')).not.toBeNull()
  })

  it('a failing batch stops the save, says how many rows were saved and keeps the preview', async () => {
    await setup()
    let answered = 0
    applyProducts.and.callFake(async (_s: string | null, rows: unknown[]) => {
      if (answered >= 1) throw new Error('boom')
      answered += 1
      return { created: rows.length, updated: 0, skipped: 0, skippedRows: [] }
    })
    await choose('שם,יחידה,מחיר,ספק\nחלב,liter,6,ירקן\nקמח,kg,5,אחר\n')
    saveButton().click()
    await settle()
    expect(text('file-import-failed')).toContain('נעצרה אחרי 1')
    expect(fixture.nativeElement.querySelector('[data-testid="file-import-preview"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="file-import-summary"]')).toBeNull()
  })

  it('saves suppliers and clients through their own routes', async () => {
    await setup()
    ;(fixture.componentInstance as unknown as { kind_: { set(v: string): void } }).kind_.set('suppliers')
    await choose('שם ספק,טלפון\nספק א,03-1234567\n')
    saveButton().click()
    await settle()
    expect(applySuppliers).toHaveBeenCalledTimes(1)
    ;(fixture.componentInstance as unknown as { kind_: { set(v: string): void } }).kind_.set('clients')
    await choose('שם,טלפון\nדנה,052-1234567\n')
    saveButton().click()
    await settle()
    expect(applyClients).toHaveBeenCalledTimes(1)
  })

  it('refuses a file of another type with a readable message', async () => {
    await setup()
    await choose('x', 'a.pdf')
    expect(text('file-import-read-error')).toContain('file_import_bad_type')
  })

  it('shows staff the no-permission state and nothing else', async () => {
    await setup(false)
    expect(fixture.nativeElement.querySelector('[data-testid="file-import-forbidden"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="file-import-input"]')).toBeNull()
  })

  describe('plan 944: rows that pick a unit, say why, keep the supplier and the category', () => {
    type Internals = {
      supplierId_: { set(v: string): void }
      setRowUnit(index: number, unit: string): void
    }
    const internals = (): Internals => fixture.componentInstance as unknown as Internals
    const rowCells = (i = 0): string[] =>
      Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="file-import-row"]')[i].querySelectorAll('td')
      ).map((td) => ((td as HTMLElement).textContent ?? '').trim())

    it('a row with an unknown unit shows a picker, and picking kg makes it saveable', async () => {
      await setup()
      await choose('שם,מחיר\nגבינת פרמזן,120\n')
      expect(fixture.nativeElement.querySelector('[data-testid="file-import-row-unit"]')).not.toBeNull()
      expect(text('file-import-counts')).toBe('0 חדשים · 0 שינוי מחיר · 0 ללא שינוי · 1 דורשות בדיקה')
      internals().setRowUnit(0, 'kg')
      fixture.detectChanges()
      expect(text('file-import-counts')).toBe('1 חדשים · 0 שינוי מחיר · 0 ללא שינוי · 0 דורשות בדיקה')
      expect(saveButton().disabled).toBeFalse()
      expect(rowCells()[1]).not.toBe('kg')
    })

    it('the held-back oil row names the unit the product is kept in', async () => {
      await setup()
      await choose('שם,יחידה,מחיר\nשמן זית,ליטר,12\n')
      expect(fixture.nativeElement.querySelector('.file-import__reason').textContent).toContain(
        'המוצר נשמר ב־גרם והמחיר בקובץ ל־ליטר'
      )
    })

    it('the unit column shows Hebrew names, never kg or unit', async () => {
      await setup()
      await choose('שם,יחידה,מחיר\nעגבניה,kg,3\nביצים,unit,1\n')
      expect(rowCells(0)[1]).toBe('ק"ג')
      expect(rowCells(1)[1]).toBe('יחידה')
    })

    it('a file with a pack quantity column starts with the pack box ticked, and the owner can untick it', async () => {
      await setup()
      await choose('שם,מחיר,כמות במארז\nאורז בסמטי,262.5,25\n')
      const box = (): HTMLInputElement => fixture.nativeElement.querySelector('[data-testid="file-import-per-pack"]')
      expect(box().checked).toBeTrue()
      internals().setRowUnit(0, 'kg')
      fixture.detectChanges()
      expect(rowCells()[2]).toBe('10.5')
      box().click()
      fixture.detectChanges()
      expect(box().checked).toBeFalse()
      expect(rowCells()[2]).toBe('262.5')
    })

    it('sends the category keys for typed category words', async () => {
      await setup()
      await choose('שם,יחידה,מחיר,קטגוריה\nגזר,kg,3,ירקות\nאפונה,kg,5,קפואים\nאורז,kg,4,יבשים\nחומוס,kg,4,מיוחד\n')
      saveButton().click()
      await settle()
      const sent = applyProducts.calls.mostRecent().args[1] as { category: string }[]
      expect(sent.map((r) => r.category)).toEqual(['vegetables', 'frozen', 'dry', 'מיוחד'])
    })

    it('a clients file with 2 blocked rows ends with 2 skipped and names them', async () => {
      await setup()
      ;(fixture.componentInstance as unknown as { kind_: { set(v: string): void } }).kind_.set('clients')
      applyClients.and.callFake(async (rows: unknown[]) => ({ created: rows.length, skipped: 0, skippedRows: [] }))
      await choose('שם,טלפון\nדנה,052-1234567\nרון,052-1234567\nמיכל,\nגיל,053-7654321\n')
      saveButton().click()
      await settle()
      expect(text('file-import-summary')).toContain('נשמרו: 2 חדשים, 0 עודכנו, 2 דולגו')
      expect(text('file-import-left-out')).toContain('רון')
      expect(text('file-import-left-out')).toContain('מיכל')
    })

    it('a supplier named only on a held-back row is not created', async () => {
      await setup()
      await choose('שם,יחידה,מחיר,ספק\nחלב,liter,6,ירקן\nגבינה,,5,מחלבה\n')
      saveButton().click()
      await settle()
      expect(calls.some((c) => c.startsWith('suppliers:'))).toBeFalse()
    })

    it('the supplier chosen in the file-wide box shows in the preview supplier cell', async () => {
      await setup()
      await choose('שם,יחידה,מחיר\nחלב,liter,6\n')
      internals().supplierId_.set('sup1')
      fixture.detectChanges()
      expect(rowCells()[3]).toBe('ירקן')
    })
  })
})
