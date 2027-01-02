import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { AlertTriangle, Check, FileText, Info, LucideAngularModule, Lock, Upload } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { DishSalesMonthDataService } from '@services/dish-sales-month-data.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import type { MenuDish } from '@models/menu-dish.model'
import { DishSalesDayService } from '../dish-sales-day.service'
import { SalesImportComponent } from './sales-import.component'

const TEXTS: Record<string, string> = {
  sales_import_found: 'נמצאו {n} שורות',
  sales_import_counts: '{n} שורות · {days} ימים · {units} יחידות · {unlinked} לא מקושרים · {problems} דורשות בדיקה',
  sales_import_partial_failed: 'נעצרה אחרי {n} ימים',
  sales_import_saved: 'נשמרו {days} ימים',
  sales_import_field_none: 'ללא',
  sales_import_vat_taken_off: '{rate}% {gross} {net}'
}

const DISHES = [
  { _id: 'd1', name: 'Burger', active: true },
  { _id: 'd2', name: 'Pizza', active: true }
] as unknown as MenuDish[]

describe('SalesImportComponent', () => {
  let fixture: ComponentFixture<SalesImportComponent>
  let allowed: boolean
  let importDays: jasmine.Spy
  let saveAlias: jasmine.Spy
  let upload: jasmine.Spy
  let calls: string[]
  let dealerType = 'murshe'

  async function setup(can = true, dishes: MenuDish[] = DISHES): Promise<void> {
    allowed = can
    calls = []
    importDays = jasmine.createSpy('importDays').and.callFake(async (days: unknown[]) => {
      calls.push(`import:${days.length}`)
      return { saved: days.length, unchanged: 0 }
    })
    saveAlias = jasmine.createSpy('saveAlias').and.callFake(async (name: string) => {
      calls.push(`alias:${name}`)
      return { name, nameKey: name.toLowerCase(), action: 'dish', portionFactor: 1 }
    })
    upload = jasmine.createSpy('upload').and.resolveTo('file1')
    TestBed.configureTestingModule({
      imports: [
        SalesImportComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Upload, Info, Check, Lock, AlertTriangle })
      ],
      providers: [
        provideRouter([]),
        {
          provide: BusinessService,
          useValue: { business_: () => ({ settings: { vatRatePct: 18, dealerType } }) }
        },
        { provide: PermissionService, useValue: { can: () => allowed } },
        {
          provide: MenuDishDataService,
          useValue: { allDishes_: signal(dishes), loadFailed_: signal(false), load: () => Promise.resolve() }
        },
        {
          provide: DishSalesMonthDataService,
          useValue: { loadFailed_: signal(false), load: () => Promise.resolve(), monthOf: () => undefined }
        },
        {
          provide: DishSalesDayService,
          useValue: {
            importDays,
            saveAlias,
            loadAliases: () => Promise.resolve([]),
            loadMonth: () => Promise.resolve([])
          }
        },
        { provide: TranslationService, useValue: { translate: (key: string) => TEXTS[key] ?? key } },
        { provide: SourceFileService, useValue: { upload, info: () => Promise.resolve({ openable: true }) } },
        { provide: UserMsgService, useValue: {} }
      ]
    })
    fixture = TestBed.createComponent(SalesImportComponent)
    fixture.detectChanges()
    await fixture.whenStable()
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  async function choose(text: string): Promise<void> {
    const input = fixture.nativeElement.querySelector('[data-testid="sales-import-input"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File([text], 'sales.csv', { type: 'text/csv' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  const text = (id: string): string =>
    (fixture.nativeElement.querySelector(`[data-testid="${id}"]`)?.textContent ?? '').trim()
  const saveButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('[data-testid="sales-import-save"]')
  const click = async (id: string): Promise<void> => {
    ;(fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
    await settle()
  }

  it('shows the empty state before a file is chosen, and the save button is blocked', async () => {
    await setup()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-empty"]')).not.toBeNull()
    expect(text('sales-import-found')).toBe('')
    expect(
      saveButton().getAttribute('data-disabled-why') ?? saveButton().getAttribute('aria-disabled') ?? 'x'
    ).toBeTruthy()
  })

  it('plan 1042: the dish list and buttons stay beside the item name', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n2024-01-01,Mystery,2\n2024-01-02,Burger,1\n')
    const el = fixture.nativeElement as HTMLElement
    for (const selector of ['.sales-import__name', '.sales-import__dish']) {
      expect(getComputedStyle(el.querySelector(selector)!).flexGrow)
        .withContext(selector)
        .toBe('0')
    }
  })

  it('guesses the columns, lists the unlinked name, and a confirmed link is stored before the save', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n2024-01-01,Mystery,2\n2024-01-02,Burger,1\n')
    expect(text('sales-import-found')).toBe('נמצאו 3 שורות')
    // the name that equals a dish counts at once; the alias is stored only on the tap
    expect(text('sales-import-counts')).toBe('3 שורות · 2 ימים · 4 יחידות · 1 לא מקושרים · 0 דורשות בדיקה')
    expect(saveAlias).not.toHaveBeenCalled()
    expect(fixture.nativeElement.querySelectorAll('[data-testid="sales-import-link-row"]').length).toBe(2)

    await click('sales-import-confirm-0')
    expect(calls).toEqual(['alias:Burger'])
    expect(text('sales-import-counts')).toBe('3 שורות · 2 ימים · 4 יחידות · 1 לא מקושרים · 0 דורשות בדיקה')

    await click('sales-import-save')
    expect(calls).toEqual(['alias:Burger', 'import:2'])
    expect(importDays.calls.mostRecent().args[0]).toEqual([
      jasmine.objectContaining({ date: '2024-01-01', rows: [{ menuDishId: 'd1', sold: 3 }] }),
      jasmine.objectContaining({ date: '2024-01-02', rows: [{ menuDishId: 'd1', sold: 1 }] })
    ])
    expect(text('sales-import-summary')).toContain('נשמרו 2 ימים')
  })

  it('saving keeps the file first and sends its id with the days', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    ;(fixture.componentInstance as unknown as { confirm(key: string): void }).confirm('burger')
    await settle()
    expect(upload).not.toHaveBeenCalled()
    ;(fixture.nativeElement.querySelector('[data-testid="sales-import-save"]') as HTMLButtonElement).click()
    await settle()
    expect(upload.calls.mostRecent().args[1]).toBe('sales')
    expect(importDays.calls.mostRecent().args[1]).toBe('file1')
    expect(fixture.nativeElement.querySelector('[data-testid="source-file-button"]')).not.toBeNull()
  })

  it('a failing batch stops the save, says how many days were saved and keeps the preview', async () => {
    await setup()
    let answered = 0
    importDays.and.callFake(async (days: unknown[]) => {
      if (answered >= 1) throw new Error('boom')
      answered += 1
      return { saved: days.length, unchanged: 0 }
    })
    const rows = Array.from({ length: 40 }, (_, i) => {
      const date = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)
      return `${date},Burger,1`
    })
    await choose(`תאריך,פריט,כמות\n${rows.join('\n')}\n`)
    await click('sales-import-confirm-0')
    await click('sales-import-save')
    expect(text('sales-import-failed')).toContain('נעצרה אחרי 31 ימים')
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-preview"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-summary"]')).toBeNull()
    expect(fixture.nativeElement.querySelectorAll('[data-testid="sales-import-day"]').length).toBe(31)
  })

  it('a failed alias save is shown on the row and does not block the day save', async () => {
    await setup()
    saveAlias.and.rejectWith(new Error('nope'))
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    await click('sales-import-confirm-0')
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-alias-failed"]')).not.toBeNull()
    await click('sales-import-save')
    expect(importDays).toHaveBeenCalledTimes(1)
  })

  describe('an amount column that includes VAT', () => {
    const FILE = 'תאריך,פריט,כמות,"סה""כ כולל מע""מ"\n2024-01-01,Burger,3,590\n'
    const box = () => fixture.nativeElement.querySelector('[data-testid="sales-import-with-vat"]') as HTMLInputElement
    const sentNet = () =>
      (importDays.calls.mostRecent().args[0] as { rows: { netSales?: number }[] }[])[0].rows[0].netSales
    beforeEach(() => sessionStorage.clear())
    afterEach(() => {
      dealerType = 'murshe'
      sessionStorage.clear()
    })

    it('saves 590 as 500 and says what was done', async () => {
      await setup()
      await choose(FILE)
      expect(box().checked).toBeTrue()
      expect(text('sales-import-vat-note')).toContain('18%')
      expect(text('sales-import-vat-note')).toContain('590')
      expect(text('sales-import-vat-note')).toContain('500')
      await click('sales-import-confirm-0')
      await click('sales-import-save')
      expect(sentNet()).toBe(500)
    })

    it('the owner can untick it, and the amount is saved as in the file', async () => {
      await setup()
      await choose(FILE)
      await click('sales-import-with-vat')
      expect(box().checked).toBeFalse()
      expect(text('sales-import-vat-note')).toBe('')
      await click('sales-import-confirm-0')
      await click('sales-import-save')
      expect(sentNet()).toBe(590)
    })

    it('a plain total includes VAT by default, and the owner can say it does not', async () => {
      await setup()
      await choose('תאריך,פריט,כמות,"סה""כ"\n2024-01-01,Burger,3,590\n')
      expect(box().checked).toBeTrue()
      expect(text('sales-import-vat-note')).toContain('500')
      await click('sales-import-with-vat')
      expect(box().checked).toBeFalse()
      await click('sales-import-confirm-0')
      await click('sales-import-save')
      expect(sentNet()).toBe(590)
    })

    it('an exempt dealer is not asked and keeps the amount', async () => {
      dealerType = 'patur'
      await setup()
      await choose(FILE)
      expect(box()).toBeNull()
      await click('sales-import-confirm-0')
      await click('sales-import-save')
      expect(sentNet()).toBe(590)
    })
  })

  interface Internals {
    columnOptions_(): { value: string; label: string }[]
    setDish(key: string, dishId: string): void
    confirm(key: string): void
    skip(key: string): void
    undoSkip(key: string): void
  }
  const internals = (): Internals => fixture.componentInstance as unknown as Internals

  it('shows the none option of the column boxes in Hebrew and keeps the header names', async () => {
    await setup()
    await choose('תאריך,שם הפריט,כמות\n2024-01-01,Burger,3\n')
    expect(
      internals()
        .columnOptions_()
        .map((o) => o.label)
    ).toEqual(['ללא', 'תאריך', 'שם הפריט', 'כמות'])
    const amountBox = fixture.nativeElement.querySelector('[data-testid="sales-import-col-amount"]') as HTMLElement
    expect(amountBox.textContent).toContain('ללא')
    expect(fixture.nativeElement.textContent).not.toContain('sales_import_field_none')
  })

  it('counts the names that equal a dish at once, and the others once they are linked', async () => {
    const same = ['Burger', 'Pizza', 'Soup', 'Salad', 'Pasta']
    const other = ['Mystery A', 'Mystery B', 'Mystery C']
    const dishes = [...same, 'Fish', 'Cake', 'Rice'].map((name, i) => ({ _id: `d${i + 1}`, name, active: true }))
    await setup(true, dishes as unknown as MenuDish[])
    const rows: string[] = []
    for (let day = 1; day <= 14; day += 1) {
      const date = `2024-01-${String(day).padStart(2, '0')}`
      for (const name of same) rows.push(`${date},${name},${day === 1 && name === 'Burger' ? 14 : 10}`)
      for (const name of other) rows.push(`${date},${name},${day === 1 && name === 'Mystery A' ? 8 : 10}`)
    }
    await choose(`תאריך,שם הפריט,כמות\n${rows.join('\n')}\n`)
    expect(text('sales-import-found')).toBe('נמצאו 112 שורות')
    expect(text('sales-import-counts')).toBe('112 שורות · 14 ימים · 704 יחידות · 3 לא מקושרים · 0 דורשות בדיקה')

    other.forEach((name, i) => {
      internals().setDish(name.toLowerCase(), `d${i + 6}`)
      internals().confirm(name.toLowerCase())
    })
    await settle()
    expect(text('sales-import-counts')).toBe('112 שורות · 14 ימים · 1122 יחידות · 0 לא מקושרים · 0 דורשות בדיקה')
  })

  it('moves the units of a changed pre-selected dish, and stores the alias on confirm', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    internals().setDish('burger', 'd2')
    await settle()
    expect(saveAlias).not.toHaveBeenCalled()
    await click('sales-import-save')
    expect(importDays.calls.mostRecent().args[0]).toEqual([
      jasmine.objectContaining({ rows: [{ menuDishId: 'd2', sold: 3 }] })
    ])

    await click('sales-import-confirm-0')
    expect(saveAlias).toHaveBeenCalledOnceWith('Burger', 'dish', 'd2', 1, undefined)
  })

  it('counts a same-name dish again after a skip is undone', async () => {
    await setup()
    await choose('תאריך,פריט,כמות\n2024-01-01,Burger,3\n')
    internals().skip('burger')
    await settle()
    expect(text('sales-import-counts')).toBe('1 שורות · 0 ימים · 0 יחידות · 0 לא מקושרים · 0 דורשות בדיקה')
    internals().undoSkip('burger')
    await settle()
    expect(text('sales-import-counts')).toBe('1 שורות · 1 ימים · 3 יחידות · 0 לא מקושרים · 0 דורשות בדיקה')
  })

  it('shows the no-permission state to staff', async () => {
    await setup(false)
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-forbidden"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="sales-import-input"]')).toBeNull()
  })
})
